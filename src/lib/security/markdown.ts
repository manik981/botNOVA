/**
 * Strict URL sanitization & lightweight response cleanup for XSS-safe Markdown rendering.
 */

const ALLOWED_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);

export function sanitizeLinkUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Reject control characters and leading/embedded whitespace obfuscations
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Strips raw HTML tags (e.g., <script>, <img>, <iframe>) from model responses
 * before rendering with react-markdown (which also disables raw HTML rendering).
 */
export function stripUnsafeHtml(text: string): string {
  return text
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<\/?[a-zA-Z][^>]*>/g, "")
    .trim();
}
