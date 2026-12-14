import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

function signEnvelope(payloadStr, idemKey, secret, ts) {
  const message = `${ts}.${idemKey}.${payloadStr}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(message, "utf8")
    .digest("hex");
  return { ts, idemKey, payloadStr, sig };
}

function verifyEnvelopeLikeGas(envelope, secret, nowSec, maxSkewSec = 60) {
  if (Math.abs(nowSec - envelope.ts) > maxSkewSec) {
    return { valid: false, code: "REPLAY_EXPIRED" };
  }
  const message = `${envelope.ts}.${envelope.idemKey}.${envelope.payloadStr}`;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(message, "utf8")
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(envelope.sig.toLowerCase(), "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, code: "UNAUTHORIZED" };
  }
  return { valid: true };
}

function sanitizePlainTextLikeGas(value) {
  let str = String(value ?? "").trim();
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str;
}

test("valid signed JSON envelope passes verification", () => {
  const secret = "a".repeat(64);
  const now = 1797250000;
  const payloadStr = JSON.stringify({ action: "ping" });
  const env = signEnvelope(payloadStr, "idem-12345678", secret, now);
  const res = verifyEnvelopeLikeGas(env, secret, now + 10);
  assert.equal(res.valid, true);
});

test("tampered payloadStr is rejected as UNAUTHORIZED", () => {
  const secret = "a".repeat(64);
  const now = 1797250000;
  const env = signEnvelope('{"action":"ping"}', "idem-12345678", secret, now);
  env.payloadStr = '{"action":"issueSpDocumentAndEmail"}';
  const res = verifyEnvelopeLikeGas(env, secret, now);
  assert.deepEqual(res, { valid: false, code: "UNAUTHORIZED" });
});

test("expired timestamp (> 60s) is rejected as REPLAY_EXPIRED", () => {
  const secret = "a".repeat(64);
  const now = 1797250000;
  const env = signEnvelope('{"action":"ping"}', "idem-12345678", secret, now - 61);
  const res = verifyEnvelopeLikeGas(env, secret, now);
  assert.deepEqual(res, { valid: false, code: "REPLAY_EXPIRED" });
});

test("formula injection prefixes are neutralized", () => {
  assert.equal(sanitizePlainTextLikeGas("=1+1"), "'=1+1");
  assert.equal(sanitizePlainTextLikeGas("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(sanitizePlainTextLikeGas("+cmd"), "'+cmd");
  assert.equal(sanitizePlainTextLikeGas("-10"), "'-10");
  assert.equal(sanitizePlainTextLikeGas("Ahmad Pratama"), "Ahmad Pratama");
});
