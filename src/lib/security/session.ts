import { createHash, createHmac, timingSafeEqual } from "crypto";
import { BOTNOVA_LIMITS } from "@/lib/constants";

export interface SessionTokenPayload {
  bid: string; // public_bot_id
  iph: string; // keyed SHA-256 hash of client IP
  iat: number; // epoch seconds
  exp: number; // epoch seconds
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padLen = (4 - (input.length % 4)) % 4;
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  return Buffer.from(padded, "base64");
}

export function hashClientIp(clientIp: string, secret: string): string {
  const normalizedIp = (clientIp || "unknown").trim().toLowerCase();
  return createHash("sha256")
    .update(`${normalizedIp}:${secret}`)
    .digest("hex")
    .slice(0, 32);
}

function computeSignature(encodedPayload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(encodedPayload).digest();
}

export function mintSessionToken(params: {
  publicBotId: string;
  clientIp: string;
  secret: string;
  ttlSeconds?: number;
  nowEpochSeconds?: number;
}): { token: string; expiresAt: number } {
  const now = params.nowEpochSeconds ?? Math.floor(Date.now() / 1000);
  const ttl = params.ttlSeconds ?? BOTNOVA_LIMITS.SESSION_TTL_SECONDS;
  const payload: SessionTokenPayload = {
    bid: params.publicBotId,
    iph: hashClientIp(params.clientIp, params.secret),
    iat: now,
    exp: now + ttl,
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(computeSignature(encodedPayload, params.secret));
  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: payload.exp,
  };
}

export type VerifySessionResult =
  | { valid: true; payload: SessionTokenPayload }
  | { valid: false; reason: "malformed" | "bad_signature" | "expired" | "bot_mismatch" | "ip_mismatch" };

export function verifySessionToken(params: {
  token: string | null | undefined;
  expectedBotId: string;
  clientIp: string;
  secret: string;
  nowEpochSeconds?: number;
}): VerifySessionResult {
  if (!params.token || typeof params.token !== "string") {
    return { valid: false, reason: "malformed" };
  }

  const parts = params.token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "malformed" };
  }

  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) {
    return { valid: false, reason: "malformed" };
  }

  const receivedSig = base64UrlDecode(encodedSig);
  if (!receivedSig) {
    return { valid: false, reason: "malformed" };
  }

  const expectedSig = computeSignature(encodedPayload, params.secret);
  if (receivedSig.length !== expectedSig.length) {
    return { valid: false, reason: "bad_signature" };
  }

  if (!timingSafeEqual(receivedSig, expectedSig)) {
    return { valid: false, reason: "bad_signature" };
  }

  const payloadBuf = base64UrlDecode(encodedPayload);
  if (!payloadBuf) {
    return { valid: false, reason: "malformed" };
  }

  let payload: SessionTokenPayload;
  try {
    const parsed = JSON.parse(payloadBuf.toString("utf8")) as Partial<SessionTokenPayload>;
    if (
      typeof parsed.bid !== "string" ||
      typeof parsed.iph !== "string" ||
      typeof parsed.iat !== "number" ||
      typeof parsed.exp !== "number"
    ) {
      return { valid: false, reason: "malformed" };
    }
    payload = parsed as SessionTokenPayload;
  } catch {
    return { valid: false, reason: "malformed" };
  }

  const now = params.nowEpochSeconds ?? Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    return { valid: false, reason: "expired" };
  }

  if (payload.bid !== params.expectedBotId) {
    return { valid: false, reason: "bot_mismatch" };
  }

  const expectedIph = hashClientIp(params.clientIp, params.secret);
  const ipBufA = Buffer.from(payload.iph, "utf8");
  const ipBufB = Buffer.from(expectedIph, "utf8");
  if (ipBufA.length !== ipBufB.length || !timingSafeEqual(ipBufA, ipBufB)) {
    return { valid: false, reason: "ip_mismatch" };
  }

  return { valid: true, payload };
}

export function extractBearerSecretValid(
  authHeader: string | null,
  expectedSecret: string
): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided || !expectedSecret) return false;

  const providedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expectedSecret).digest();
  return timingSafeEqual(providedHash, expectedHash);
}
