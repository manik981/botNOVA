/**
 * Pure helpers for BotNova's per-bot Q&A memory cache.
 */

const CONTEXT_DEPENDENT_REGEX =
  /^(?:and\b|also\b|what about\b|how about\b|why\??$|tell me more\b|explain more\b|more details\b)|\b(?:it|its|that|this one|those|these|they|them|he|she|same)\b/i;

/**
 * Normalizes a question so minor casing, whitespace, or punctuation differences
 * hit the exact cache key without spending an embedding or LLM call.
 */
export function normalizeQuestion(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[?!.,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Only cache/reuse standalone questions so context-dependent follow-ups
 * (e.g. "how much does it cost?" after an earlier turn) never match the wrong answer.
 */
export function isCacheEligibleQuestion(
  question: string,
  historyLength: number
): boolean {
  const normalized = normalizeQuestion(question);
  if (normalized.length < 4) return false;
  if (historyLength === 0) return true;
  return !CONTEXT_DEPENDENT_REGEX.test(normalized);
}
