import crypto from "node:crypto";

export interface GasSignedEnvelope {
  ts: number;
  idemKey: string;
  payloadStr: string;
  sig: string;
}

export interface GasBridgeSuccess<T> {
  ok: true;
  data: T;
  deduplicated?: boolean;
}

export interface GasBridgeFailure {
  ok: false;
  status: number;
  code: string;
  message: string;
}

export function getGasServerEnv():
  | { gasUrl: string; gasSecret: string }
  | null {
  if (typeof window !== "undefined") {
    throw new Error("GAS credentials must never be accessed on client");
  }

  const gasUrl = process.env.GAS_WEBAPP_URL?.trim() ?? "";
  const gasSecret = process.env.GAS_HMAC_SECRET?.trim() ?? "";

  if (
    !gasUrl ||
    !gasSecret ||
    gasUrl.includes("your-deploy-id") ||
    gasSecret.includes("replace-with-")
  ) {
    return null;
  }

  try {
    const parsed = new URL(gasUrl);
    if (parsed.protocol !== "https:") {
      return null;
    }
  } catch {
    return null;
  }

  return { gasUrl, gasSecret };
}

export function signGasEnvelope(
  payloadStr: string,
  idemKey: string,
  secret: string,
  tsSeconds?: number
): GasSignedEnvelope {
  const ts = tsSeconds ?? Math.floor(Date.now() / 1000);
  const message = `${ts}.${idemKey}.${payloadStr}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(message, "utf8")
    .digest("hex");

  return { ts, idemKey, payloadStr, sig };
}

export async function callGasBridge<T = unknown>(
  domainPayload: Record<string, unknown>,
  idemKey: string,
  timeoutMs = 18_000
): Promise<GasBridgeSuccess<T> | GasBridgeFailure> {
  const env = getGasServerEnv();
  if (!env) {
    return {
      ok: false,
      status: 503,
      code: "GAS_NOT_CONFIGURED",
      message:
        "Integrasi Google Apps Script (GAS_WEBAPP_URL / GAS_HMAC_SECRET) belum dikonfigurasi di server.",
    };
  }

  const payloadStr = JSON.stringify(domainPayload);
  const envelope = signGasEnvelope(payloadStr, idemKey, env.gasSecret);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(env.gasUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(envelope),
      redirect: "follow",
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        code: "UPSTREAM_HTTP_ERROR",
        message: `Google Apps Script merespons HTTP ${res.status}`,
      };
    }

    const result = (await res.json()) as {
      ok: boolean;
      data?: T;
      deduplicated?: boolean;
      error?: { code?: string; message?: string };
    };

    if (!result.ok) {
      const code = result.error?.code ?? "GAS_ERROR";
      const statusMap: Record<string, number> = {
        UNAUTHORIZED: 401,
        REPLAY_EXPIRED: 401,
        BAD_REQUEST: 400,
        BUSY: 429,
        MISCONFIGURED: 500,
      };
      return {
        ok: false,
        status: statusMap[code] ?? 502,
        code,
        message: result.error?.message ?? "Permintaan ditolak oleh GAS",
      };
    }

    return {
      ok: true,
      data: result.data as T,
      deduplicated: result.deduplicated,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      code: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
      message: isAbort
        ? "Koneksi ke Google Apps Script melebihi batas waktu"
        : "Gagal menghubungi Google Apps Script",
    };
  } finally {
    clearTimeout(timer);
  }
}
