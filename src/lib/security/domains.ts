/**
 * Strict domain/origin normalization and CSP frame-ancestors builder.
 * Rejects wildcards, paths with credentials, malformed URLs, and non-http(s) schemes.
 */

export function normalizeAllowedOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("*")) {
    return null;
  }

  let parsed: URL;
  try {
    // Allow users to paste bare hostnames like "myshop.com" -> default to https://
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
    parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname.includes("*")) {
    return null;
  }

  // Reject bare IPs or malformed hostnames except localhost/127.0.0.1 for local testing
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  if (!isLocal && !hostname.includes(".")) {
    return null;
  }

  // Validate port if provided
  if (parsed.port) {
    const portNum = Number.parseInt(parsed.port, 10);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return null;
    }
  }

  return parsed.origin.toLowerCase();
}

export function normalizeAllowedDomainsList(domains: readonly string[]): string[] {
  const unique = new Set<string>();
  for (const raw of domains) {
    const normalized = normalizeAllowedOrigin(raw);
    if (normalized) {
      unique.add(normalized);
    }
  }
  return Array.from(unique);
}

export function validateAllowedDomainsStrict(domains: readonly string[]): {
  valid: string[];
  invalid: string[];
} {
  const validSet = new Set<string>();
  const invalid: string[] = [];

  for (const raw of domains) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const normalized = normalizeAllowedOrigin(trimmed);
    if (!normalized) {
      invalid.push(trimmed);
    } else {
      validSet.add(normalized);
    }
  }

  return { valid: Array.from(validSet), invalid };
}

/**
 * Builds Content-Security-Policy header value for /embed/[botId].
 * If allowedDomains is empty, only 'self' may frame the embed (dashboard preview works,
 * external sites stay blocked until the owner explicitly allowlists their origin).
 */
export function buildFrameAncestorsCsp(allowedDomains: readonly string[]): string {
  const safeOrigins = normalizeAllowedDomainsList(allowedDomains);
  const sources = ["'self'", ...safeOrigins];
  return `frame-ancestors ${sources.join(" ")};`;
}

export function getRequestOwnOrigin(headers: Headers, configuredAppUrl?: string): string[] {
  const origins = new Set<string>();

  if (configuredAppUrl) {
    const normalized = normalizeAllowedOrigin(configuredAppUrl);
    if (normalized) origins.add(normalized);
  }

  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || headers.get("host")?.trim();
  if (host) {
    const forwardedProto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const isLocalHost =
      host.startsWith("localhost") || host.startsWith("127.0.0.1");
    const proto = forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : isLocalHost
        ? "http"
        : "https";
    const derived = normalizeAllowedOrigin(`${proto}://${host}`);
    if (derived) origins.add(derived);
  }

  return Array.from(origins);
}

export interface OriginCheckResult {
  allowed: boolean;
  matchedOrigin: string | null;
}

/**
 * Checks an Origin header against BotNova's own origins and a bot's allowed_domains.
 * For browser-like requests (Sec-Fetch-Site present or allowMissing=false), missing Origin is rejected.
 */
export function checkRequestOrigin(params: {
  originHeader: string | null;
  ownOrigins: readonly string[];
  allowedDomains: readonly string[];
  secFetchSite?: string | null;
  allowMissingWhenNonBrowser?: boolean;
}): OriginCheckResult {
  const {
    originHeader,
    ownOrigins,
    allowedDomains,
    secFetchSite,
    allowMissingWhenNonBrowser = false,
  } = params;

  if (!originHeader || !originHeader.trim()) {
    // Allow same-origin browser requests or explicitly non-browser checks when requested
    if (secFetchSite === "same-origin" && ownOrigins[0]) {
      return { allowed: true, matchedOrigin: ownOrigins[0] };
    }
    if (allowMissingWhenNonBrowser && !secFetchSite) {
      return { allowed: true, matchedOrigin: null };
    }
    return { allowed: false, matchedOrigin: null };
  }

  const normalizedOrigin = normalizeAllowedOrigin(originHeader);
  if (!normalizedOrigin) {
    return { allowed: false, matchedOrigin: null };
  }

  const allowlist = new Set<string>([
    ...normalizeAllowedDomainsList(ownOrigins),
    ...normalizeAllowedDomainsList(allowedDomains),
  ]);

  if (allowlist.has(normalizedOrigin)) {
    return { allowed: true, matchedOrigin: normalizedOrigin };
  }

  return { allowed: false, matchedOrigin: null };
}
