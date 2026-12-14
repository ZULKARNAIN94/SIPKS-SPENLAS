/**
 * SIPKS — Hardened Google Apps Script Bridge (V8 Runtime)
 *
 * Scope terbatas sesuai PRD.md Bagian 7:
 * 1. Generate PDF Surat Peringatan (SP1/SP2/SP3) dari template Google Docs ke Google Drive.
 * 2. Kirim email notifikasi resmi melalui Gmail Workspace.
 *
 * Script Properties wajib (Project Settings -> Script Properties):
 * - GAS_HMAC_SECRET        : Secret acak minimal 32 byte (sama persis dengan server Vercel)
 * - TARGET_DRIVE_FOLDER_ID : ID folder Google Drive tujuan penyimpanan PDF SP
 * - DEFAULT_SP_TEMPLATE_ID : ID Google Docs template SP bawaan (opsional jika sp_rules sudah mengisi template ID)
 */

const MAX_SKEW_SECONDS = 60;
const IDEMPOTENCY_TTL_SECONDS = 600;
const LOCK_TIMEOUT_MS = 15000;

/**
 * Helper sekali pakai (jalankan manual dari Apps Script Editor) untuk membuat
 * folder Drive & template Google Docs starter milik skrip ini sendiri, sehingga
 * scope minimal `drive.file` langsung bekerja tanpa membutuhkan scope penuh `drive`.
 */
function createStarterTemplates() {
  const props = PropertiesService.getScriptProperties();

  const folder = DriveApp.createFolder("SIPKS - Arsip Surat Peringatan");
  const doc = DocumentApp.create("SIPKS - Template Surat Peringatan (SP)");
  const body = doc.getBody();

  body.appendParagraph("PEMERINTAH / YAYASAN PENDIDIKAN SEKOLAH")
    .setHeading(DocumentApp.ParagraphHeading.HEADING3);
  body.appendParagraph("SURAT PERINGATAN KEDISIPLINAN SISWA ({{level_sp}})")
    .setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph("Nomor: {{nomor_surat}}");
  body.appendParagraph("Tanggal: {{tanggal}}");
  body.appendParagraph("");
  body.appendParagraph("Kepada Yth. Bapak/Ibu {{nama_ortu}}, Orang Tua/Wali dari:");
  body.appendParagraph("Nama Siswa : {{nama_siswa}}");
  body.appendParagraph("NIS        : {{nis}}");
  body.appendParagraph("Kelas      : {{kelas}}");
  body.appendParagraph("Total Poin : {{total_poin}} poin (Periode {{periode}})");
  body.appendParagraph("");
  body.appendParagraph("Ringkasan Catatan Pelanggaran:");
  body.appendParagraph("{{daftar_pelanggaran}}");
  body.appendParagraph("");
  body.appendParagraph(
    "Dimohon kehadiran Bapak/Ibu untuk berkonsultasi dengan Guru BK dan Wali Kelas terkait pembinaan kedisiplinan siswa yang bersangkutan."
  );
  doc.saveAndClose();

  DriveApp.getFileById(doc.getId()).moveTo(folder);

  props.setProperty("TARGET_DRIVE_FOLDER_ID", folder.getId());
  props.setProperty("DEFAULT_SP_TEMPLATE_ID", doc.getId());

  console.log("Folder ID:", folder.getId());
  console.log("Template Doc ID:", doc.getId());
  return {
    folderId: folder.getId(),
    templateDocId: doc.getId(),
  };
}

/**
 * Entrypoint POST dari server BFF proxy Next.js.
 * JSON envelope wajib:
 * {
 *   "ts": 1734150000,
 *   "idemKey": "uuid-sync-job",
 *   "payloadStr": "{\"action\":\"...\",...}",
 *   "sig": "<hex-hmac-sha256(ts.idemKey.payloadStr)>"
 * }
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_(false, null, "BAD_REQUEST", "Empty request body");
    }

    let envelope;
    try {
      envelope = JSON.parse(e.postData.contents);
    } catch (_err) {
      return jsonResponse_(false, null, "BAD_REQUEST", "Invalid JSON envelope");
    }

    const authResult = verifyEnvelope_(envelope);
    if (!authResult.valid) {
      return jsonResponse_(false, null, authResult.code, authResult.message);
    }

    const idemKey = String(envelope.idemKey);
    const cache = CacheService.getScriptCache();
    const cacheKey = "sipks:idem:" + idemKey;
    const cached = cache.get(cacheKey);
    if (cached) {
      return ContentService.createTextOutput(cached).setMimeType(
        ContentService.MimeType.JSON
      );
    }

    let payload;
    try {
      payload = JSON.parse(envelope.payloadStr);
    } catch (_err) {
      return jsonResponse_(false, null, "BAD_REQUEST", "Invalid payloadStr JSON");
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
      return jsonResponse_(false, null, "BUSY", "Script lock timeout, retry later");
    }

    let outputText;
    try {
      const cachedAfterLock = cache.get(cacheKey);
      if (cachedAfterLock) {
        return ContentService.createTextOutput(cachedAfterLock).setMimeType(
          ContentService.MimeType.JSON
        );
      }

      const data = dispatchAction_(payload);
      outputText = JSON.stringify({ ok: true, data: data, deduplicated: false });
      cache.put(cacheKey, outputText, IDEMPOTENCY_TTL_SECONDS);
    } finally {
      lock.releaseLock();
    }

    return ContentService.createTextOutput(outputText).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    console.error("SIPKS GAS bridge error:", err && err.message ? err.message : err);
    return jsonResponse_(false, null, "INTERNAL_ERROR", "Execution failed");
  }
}

function dispatchAction_(payload) {
  if (!payload || typeof payload.action !== "string") {
    throw new Error("Missing action");
  }

  switch (payload.action) {
    case "ping":
      return {
        status: "ok",
        service: "sipks-gas-bridge",
        timestamp: Math.floor(Date.now() / 1000),
      };

    case "issueSpDocumentAndEmail":
      return handleIssueSp_(payload);

    default:
      throw new Error("Unsupported action");
  }
}

function handleIssueSp_(payload) {
  const props = PropertiesService.getScriptProperties();
  const folderId = props.getProperty("TARGET_DRIVE_FOLDER_ID");
  const templateId =
    sanitizePlainText_(payload.gdocsTemplateId, 150) ||
    props.getProperty("DEFAULT_SP_TEMPLATE_ID");

  if (!folderId || !templateId) {
    throw new Error(
      "TARGET_DRIVE_FOLDER_ID or DEFAULT_SP_TEMPLATE_ID is not configured in Script Properties"
    );
  }

  const folder = DriveApp.getFolderById(folderId);
  const templateFile = DriveApp.getFileById(templateId);

  const studentName = sanitizePlainText_(payload.studentName, 150);
  const nis = sanitizePlainText_(payload.nis, 40);
  const className = sanitizePlainText_(payload.className, 50);
  const spLevel = Number(payload.spLevel) || 1;
  const spTitle = sanitizePlainText_(payload.spTitle || "SP " + spLevel, 80);
  const letterNumber = sanitizePlainText_(payload.letterNumber || "-", 80);
  const periodName = sanitizePlainText_(payload.periodName || "-", 80);
  const totalPoints = Number(payload.totalPoints) || 0;
  const parentName = sanitizePlainText_(payload.parentName || "Orang Tua/Wali", 150);
  const issuedDate = sanitizePlainText_(
    payload.issuedDate || Utilities.formatDate(new Date(), "Asia/Jakarta", "dd/MM/yyyy"),
    40
  );

  const violationsList = Array.isArray(payload.violations)
    ? payload.violations
        .slice(0, 30)
        .map(function (v, idx) {
          return (
            idx +
            1 +
            ". [" +
            sanitizePlainText_(v.date, 30) +
            "] " +
            sanitizePlainText_(v.name, 140) +
            " (+" +
            (Number(v.points) || 0) +
            " poin)"
          );
        })
        .join("\n")
    : "-";

  const safeFileBase = ("SP" + spLevel + "_" + nis + "_" + studentName)
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .slice(0, 80);

  // 1. Salin template Google Docs & isi placeholder
  const copyFile = templateFile.makeCopy("TMP_" + safeFileBase, folder);
  let pdfFile;
  try {
    const doc = DocumentApp.openById(copyFile.getId());
    const body = doc.getBody();
    body.replaceText("\\{\\{level_sp\\}\\}", spTitle);
    body.replaceText("\\{\\{nomor_surat\\}\\}", letterNumber);
    body.replaceText("\\{\\{tanggal\\}\\}", issuedDate);
    body.replaceText("\\{\\{nama_ortu\\}\\}", parentName);
    body.replaceText("\\{\\{nama_siswa\\}\\}", studentName);
    body.replaceText("\\{\\{nis\\}\\}", nis);
    body.replaceText("\\{\\{kelas\\}\\}", className);
    body.replaceText("\\{\\{periode\\}\\}", periodName);
    body.replaceText("\\{\\{total_poin\\}\\}", String(totalPoints));
    body.replaceText("\\{\\{daftar_pelanggaran\\}\\}", violationsList || "-");
    doc.saveAndClose();

    // 2. Export menjadi PDF di folder target
    const pdfBlob = copyFile.getAs(MimeType.PDF).setName(safeFileBase + ".pdf");
    pdfFile = folder.createFile(pdfBlob);
  } finally {
    // Hapus file Doc sementara agar Drive hanya menyimpan PDF final
    copyFile.setTrashed(true);
  }

  // 3. Kirim email notifikasi resmi via Gmail Workspace jika diminta & email tersedia
  let emailSent = false;
  const parentEmail = sanitizeEmail_(payload.parentEmail);
  const ccList = Array.isArray(payload.ccEmails)
    ? payload.ccEmails.map(sanitizeEmail_).filter(Boolean).slice(0, 5)
    : [];

  if (payload.sendEmail !== false && parentEmail) {
    const subject =
      "[SIPKS] Pemberitahuan " + spTitle + " — " + studentName + " (" + className + ")";
    const htmlBody =
      "<p>Yth. Bapak/Ibu <strong>" +
      escapeHtml_(parentName) +
      "</strong>,</p>" +
      "<p>Dengan ini kami sampaikan pemberitahuan <strong>" +
      escapeHtml_(spTitle) +
      "</strong> (Nomor: <code>" +
      escapeHtml_(letterNumber) +
      "</code>) untuk siswa:</p>" +
      "<ul>" +
      "<li>Nama: <strong>" +
      escapeHtml_(studentName) +
      "</strong></li>" +
      "<li>NIS / Kelas: " +
      escapeHtml_(nis) +
      " / " +
      escapeHtml_(className) +
      "</li>" +
      "<li>Total Poin Periode " +
      escapeHtml_(periodName) +
      ": <strong>" +
      totalPoints +
      " poin</strong></li>" +
      "</ul>" +
      "<p>Dokumen resmi Surat Peringatan terlampir dalam format PDF pada email ini.</p>" +
      "<p>Hormat kami,<br/>Tim Kesiswaan &amp; Bimbingan Konseling (SIPKS)</p>";

    const mailOptions = {
      htmlBody: htmlBody,
      attachments: [pdfFile.getAs(MimeType.PDF)],
    };
    if (ccList.length > 0) {
      mailOptions.cc = ccList.join(",");
    }

    GmailApp.sendEmail(
      parentEmail,
      subject,
      "Pemberitahuan " + spTitle + " untuk " + studentName + " (lihat lampiran PDF).",
      mailOptions
    );
    emailSent = true;
  }

  return {
    gdriveFileId: pdfFile.getId(),
    gdrivePdfUrl: pdfFile.getUrl(),
    emailSent: emailSent,
  };
}

/**
 * Verifikasi replay window (±60s) dan tanda tangan HMAC-SHA256 constant-time.
 */
function verifyEnvelope_(envelope) {
  if (
    !envelope ||
    typeof envelope.ts !== "number" ||
    typeof envelope.idemKey !== "string" ||
    typeof envelope.payloadStr !== "string" ||
    typeof envelope.sig !== "string"
  ) {
    return { valid: false, code: "BAD_REQUEST", message: "Malformed envelope" };
  }

  if (envelope.idemKey.length < 8 || envelope.idemKey.length > 128) {
    return { valid: false, code: "BAD_REQUEST", message: "Invalid idemKey" };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - envelope.ts) > MAX_SKEW_SECONDS) {
    return { valid: false, code: "REPLAY_EXPIRED", message: "Timestamp out of window" };
  }

  const secret = PropertiesService.getScriptProperties().getProperty("GAS_HMAC_SECRET");
  if (!secret) {
    return { valid: false, code: "MISCONFIGURED", message: "Secret not set" };
  }

  const message = envelope.ts + "." + envelope.idemKey + "." + envelope.payloadStr;
  const expectedBytes = Utilities.computeHmacSha256Signature(
    message,
    secret,
    Utilities.Charset.UTF_8
  );
  const expectedHex = bytesToHex_(expectedBytes);
  const providedHex = envelope.sig.toLowerCase();

  if (!constantTimeEqual_(expectedHex, providedHex)) {
    return { valid: false, code: "UNAUTHORIZED", message: "Invalid signature" };
  }

  return { valid: true };
}

function sanitizePlainText_(value, maxLen) {
  if (value === null || value === undefined) return "";
  let str = String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return maxLen ? str.slice(0, maxLen) : str;
}

function sanitizeEmail_(value) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : "";
}

function escapeHtml_(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function bytesToHex_(bytes) {
  return bytes
    .map(function (b) {
      const unsigned = b < 0 ? b + 256 : b;
      return ("0" + unsigned.toString(16)).slice(-2);
    })
    .join("");
}

function constantTimeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse_(ok, data, errorCode, errorMessage) {
  const body = ok
    ? { ok: true, data: data }
    : { ok: false, error: { code: errorCode, message: errorMessage } };
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON
  );
}
