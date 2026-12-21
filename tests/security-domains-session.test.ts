import { describe, expect, it } from "vitest";
import {
  buildFrameAncestorsCsp,
  checkRequestOrigin,
  expandSmartDomainInput,
  normalizeAllowedOrigin,
  validateAllowedDomainsStrict,
} from "@/lib/security/domains";
import { mintSessionToken, verifySessionToken } from "@/lib/security/session";
import { chatRequestSchema } from "@/lib/validation/schemas";

const TEST_SECRET = "test-session-secret-0123456789abcdef";
const TEST_BOT = "pub_0123456789abcdef01234567";

describe("Gate 3: Domain Allowlist, CSP & HMAC Session Tokens", () => {
  it("normalizes valid origins and strips paths", () => {
    expect(normalizeAllowedOrigin("https://MyShop.com/checkout")).toBe(
      "https://myshop.com"
    );
    expect(normalizeAllowedOrigin("http://localhost:3000/page")).toBe(
      "http://localhost:3000"
    );
    expect(normalizeAllowedOrigin("example.in")).toBe("https://example.in");
  });

  it("rejects wildcards, credentials, and non-http schemes", () => {
    expect(normalizeAllowedOrigin("https://*.myshop.com")).toBeNull();
    expect(normalizeAllowedOrigin("*")).toBeNull();
    expect(normalizeAllowedOrigin("javascript:alert(1)")).toBeNull();
    expect(normalizeAllowedOrigin("https://user:pass@myshop.com")).toBeNull();

    const checked = validateAllowedDomainsStrict([
      "https://valid.com",
      "https://*.bad.com",
      "ftp://nope.com",
    ]);
    expect(checked.valid).toEqual(["https://valid.com", "https://www.valid.com"]);
    expect(checked.invalid).toEqual(["https://*.bad.com", "ftp://nope.com"]);
  });

  it("auto-expands bare and www apex domains into both origins (including multi-part ccTLDs)", () => {
    expect(expandSmartDomainInput("myclinic.com")).toEqual([
      "https://myclinic.com",
      "https://www.myclinic.com",
    ]);
    expect(expandSmartDomainInput("www.myclinic.com/about")).toEqual([
      "https://myclinic.com",
      "https://www.myclinic.com",
    ]);
    expect(expandSmartDomainInput("myclinic.co.in")).toEqual([
      "https://myclinic.co.in",
      "https://www.myclinic.co.in",
    ]);
    expect(expandSmartDomainInput("shop.myclinic.com")).toEqual([
      "https://shop.myclinic.com",
    ]);
    expect(expandSmartDomainInput("http://localhost:3000")).toEqual([
      "http://localhost:3000",
    ]);
    expect(expandSmartDomainInput("*.myclinic.com")).toEqual([]);
  });

  it("emits frame-ancestors 'self' only when allowed_domains is empty", () => {
    expect(buildFrameAncestorsCsp([])).toBe("frame-ancestors 'self';");
    expect(buildFrameAncestorsCsp(["https://myshop.com", "https://*.evil.com"])).toBe(
      "frame-ancestors 'self' https://myshop.com;"
    );
  });

  it("verifies Origin checks against own origin and allowlist", () => {
    expect(
      checkRequestOrigin({
        originHeader: "https://botnova.example.com",
        ownOrigins: ["https://botnova.example.com"],
        allowedDomains: [],
      }).allowed
    ).toBe(true);

    expect(
      checkRequestOrigin({
        originHeader: "https://myshop.com",
        ownOrigins: ["https://botnova.example.com"],
        allowedDomains: ["https://myshop.com"],
      }).allowed
    ).toBe(true);

    expect(
      checkRequestOrigin({
        originHeader: "https://evil.com",
        ownOrigins: ["https://botnova.example.com"],
        allowedDomains: ["https://myshop.com"],
      }).allowed
    ).toBe(false);

    expect(
      checkRequestOrigin({
        originHeader: null,
        ownOrigins: ["https://botnova.example.com"],
        allowedDomains: [],
        allowMissingWhenNonBrowser: false,
      }).allowed
    ).toBe(false);
  });

  it("mints and verifies HMAC session tokens, rejecting expiry, tampering, bot mismatch, and IP mismatch", () => {
    const minted = mintSessionToken({
      publicBotId: TEST_BOT,
      clientIp: "203.0.113.10",
      secret: TEST_SECRET,
      ttlSeconds: 900,
      nowEpochSeconds: 1_700_000_000,
    });

    expect(
      verifySessionToken({
        token: minted.token,
        expectedBotId: TEST_BOT,
        clientIp: "203.0.113.10",
        secret: TEST_SECRET,
        nowEpochSeconds: 1_700_000_100,
      }).valid
    ).toBe(true);

    // Expired
    expect(
      verifySessionToken({
        token: minted.token,
        expectedBotId: TEST_BOT,
        clientIp: "203.0.113.10",
        secret: TEST_SECRET,
        nowEpochSeconds: 1_700_001_000,
      })
    ).toEqual({ valid: false, reason: "expired" });

    // Tampered signature
    const tampered = `${minted.token.slice(0, -1)}X`;
    expect(
      verifySessionToken({
        token: tampered,
        expectedBotId: TEST_BOT,
        clientIp: "203.0.113.10",
        secret: TEST_SECRET,
        nowEpochSeconds: 1_700_000_100,
      })
    ).toEqual({ valid: false, reason: "bad_signature" });

    // Bot mismatch
    expect(
      verifySessionToken({
        token: minted.token,
        expectedBotId: "pub_ffffffffffffffffffffffff",
        clientIp: "203.0.113.10",
        secret: TEST_SECRET,
        nowEpochSeconds: 1_700_000_100,
      })
    ).toEqual({ valid: false, reason: "bot_mismatch" });

    // IP mismatch
    expect(
      verifySessionToken({
        token: minted.token,
        expectedBotId: TEST_BOT,
        clientIp: "198.51.100.77",
        secret: TEST_SECRET,
        nowEpochSeconds: 1_700_000_100,
      })
    ).toEqual({ valid: false, reason: "ip_mismatch" });
  });

  it("allows long prior assistant history turns (>1000 chars) while capping new user messages at 1000 chars", () => {
    const validFollowUp = chatRequestSchema.safeParse({
      botId: TEST_BOT,
      sessionToken: "valid-token-placeholder",
      message: "Follow-up question?",
      history: [
        { role: "user", content: "Analyze the report." },
        { role: "assistant", content: "a".repeat(1800) },
      ],
    });
    expect(validFollowUp.success).toBe(true);

    const tooLongUserMsg = chatRequestSchema.safeParse({
      botId: TEST_BOT,
      sessionToken: "valid-token-placeholder",
      message: "x".repeat(1001),
      history: [],
    });
    expect(tooLongUserMsg.success).toBe(false);
  });
});
