import { ABSTENTION_MESSAGE, BOTNOVA_LIMITS } from "@/lib/constants";
import type { ChatTurn } from "@/lib/llm/chat";
import { isCacheEligibleQuestion, normalizeQuestion } from "@/lib/rag/qa-cache";
import type {
  BotRow,
  ChatResponsePayload,
  Citation,
  HybridChunkMatch,
} from "@/lib/supabase/types";

export interface BotAvailability {
  available: boolean;
  expiredReason: "time" | "quota" | "suspended" | null;
}

export function checkBotAvailability(
  bot: Pick<BotRow, "status" | "expires_at" | "msg_used" | "msg_limit">,
  nowMs: number = Date.now()
): BotAvailability {
  if (bot.status === "suspended") {
    return { available: false, expiredReason: "suspended" };
  }
  if (bot.status === "expired") {
    return { available: false, expiredReason: "time" };
  }
  const expiresMs = Date.parse(bot.expires_at);
  if (Number.isFinite(expiresMs) && nowMs > expiresMs) {
    return { available: false, expiredReason: "time" };
  }
  if (bot.msg_used >= bot.msg_limit) {
    return { available: false, expiredReason: "quota" };
  }
  return { available: true, expiredReason: null };
}

export interface AbstentionDecision {
  shouldAbstain: boolean;
  topSimilarity: number;
  hasKeywordMatch: boolean;
}

/**
 * Deterministic abstention gate:
 * Abstain (skip LLM call) if NO chunks are returned, OR
 * (max(cosine_similarity) < threshold AND no chunk matched via FTS keyword search).
 */
export function evaluateAbstention(
  chunks: readonly HybridChunkMatch[],
  minSimilarityThreshold: number
): AbstentionDecision {
  if (chunks.length === 0) {
    return { shouldAbstain: true, topSimilarity: 0, hasKeywordMatch: false };
  }

  let topSimilarity = -Infinity;
  let hasKeywordMatch = false;

  for (const chunk of chunks) {
    if (chunk.cosine_similarity > topSimilarity) {
      topSimilarity = chunk.cosine_similarity;
    }
    if (chunk.kw_matched) {
      hasKeywordMatch = true;
    }
  }

  if (!Number.isFinite(topSimilarity)) {
    topSimilarity = 0;
  }

  const shouldAbstain = topSimilarity < minSimilarityThreshold && !hasKeywordMatch;
  return { shouldAbstain, topSimilarity, hasKeywordMatch };
}

export function extractUniqueCitations(
  chunks: readonly HybridChunkMatch[]
): Citation[] {
  const seen = new Set<string>();
  const citations: Citation[] = [];

  for (const chunk of chunks) {
    const key = `${chunk.document_id}::${chunk.page_number ?? "na"}`;
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push({
      documentId: chunk.document_id,
      fileName: chunk.file_name,
      pageNumber: chunk.page_number,
    });
  }

  return citations;
}

export function capHistoryTurns(
  history: readonly ChatTurn[],
  maxTurns: number = BOTNOVA_LIMITS.CHAT_MAX_HISTORY_TURNS
): ChatTurn[] {
  const maxMessages = Math.max(0, maxTurns * 2);
  if (maxMessages === 0) return [];
  return history.slice(-maxMessages).map((turn) => ({
    role: turn.role,
    content: turn.content.slice(0, BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS),
  }));
}

export interface QaCacheHit {
  id: string;
  answer: string;
}

export interface RunChatPipelineDeps {
  bot: Pick<BotRow, "id" | "status" | "expires_at" | "msg_used" | "msg_limit">;
  question: string;
  history: readonly ChatTurn[];
  minSimilarityThreshold: number;
  nowMs?: number;
  embedQuery: (question: string) => Promise<number[]>;
  retrieveChunks: (params: {
    botId: string;
    queryText: string;
    queryEmbedding: number[];
    matchCount: number;
  }) => Promise<HybridChunkMatch[]>;
  logUnanswered: (params: {
    botId: string;
    question: string;
    topSimilarity: number;
  }) => Promise<void>;
  consumeMessage: (botId: string) => Promise<boolean>;
  refundMessage: (botId: string) => Promise<void>;
  generateAnswer: (params: {
    question: string;
    history: ChatTurn[];
    chunks: HybridChunkMatch[];
  }) => Promise<string>;
  lookupExactCache?: (params: {
    botId: string;
    questionNormalized: string;
  }) => Promise<QaCacheHit | null>;
  lookupSemanticCache?: (params: {
    botId: string;
    queryEmbedding: number[];
    minSimilarity: number;
  }) => Promise<QaCacheHit | null>;
  recordCacheHit?: (cacheId: string) => Promise<void>;
  storeCache?: (params: {
    botId: string;
    questionRaw: string;
    questionNormalized: string;
    questionEmbedding: number[];
    answer: string;
  }) => Promise<void>;
}

export function buildExpiredResponse(
  reason: "time" | "quota" | "suspended"
): ChatResponsePayload {
  const message =
    reason === "quota"
      ? "This trial bot has reached its 20-message limit. Submit a request below to keep this bot live."
      : reason === "suspended"
        ? "This bot is currently unavailable."
        : "This 72-hour trial bot has expired. Submit a request below to keep this bot live.";

  return {
    abstained: true,
    expired: true,
    expiredReason: reason,
    showLeadCapture: false,
    showAccessRequest: reason !== "suspended",
    message,
    citations: [],
  };
}

export async function runChatPipeline(
  deps: RunChatPipelineDeps
): Promise<{ status: number; payload: ChatResponsePayload }> {
  const availability = checkBotAvailability(deps.bot, deps.nowMs);
  if (!availability.available && availability.expiredReason) {
    return {
      status: 200,
      payload: buildExpiredResponse(availability.expiredReason),
    };
  }

  const trimmedHistory = capHistoryTurns(deps.history);
  const questionNormalized = normalizeQuestion(deps.question);
  const cacheEligible = isCacheEligibleQuestion(deps.question, trimmedHistory.length);

  // Layer 1: Exact normalized Q&A cache hit (skips BOTH Gemini embedding & Qwen LLM)
  if (cacheEligible && deps.lookupExactCache) {
    const exactHit = await deps.lookupExactCache({
      botId: deps.bot.id,
      questionNormalized,
    });
    if (exactHit) {
      const consumed = await deps.consumeMessage(deps.bot.id);
      if (!consumed) {
        const freshReason =
          deps.bot.status === "suspended"
            ? "suspended"
            : Date.parse(deps.bot.expires_at) < (deps.nowMs ?? Date.now())
              ? "time"
              : "quota";
        return {
          status: 200,
          payload: buildExpiredResponse(freshReason),
        };
      }
      if (deps.recordCacheHit) {
        await deps.recordCacheHit(exactHit.id).catch(() => {});
      }
      return {
        status: 200,
        payload: {
          abstained: false,
          showLeadCapture: false,
          message: exactHit.answer,
          citations: [],
        },
      };
    }
  }

  const queryEmbedding = await deps.embedQuery(deps.question);

  // Layer 2: Semantic paraphrase cache hit (reuses queryEmbedding, skips Qwen LLM)
  if (cacheEligible && deps.lookupSemanticCache) {
    const semHit = await deps.lookupSemanticCache({
      botId: deps.bot.id,
      queryEmbedding,
      minSimilarity: BOTNOVA_LIMITS.QA_CACHE_MIN_SIMILARITY,
    });
    if (semHit) {
      const consumed = await deps.consumeMessage(deps.bot.id);
      if (!consumed) {
        const freshReason =
          deps.bot.status === "suspended"
            ? "suspended"
            : Date.parse(deps.bot.expires_at) < (deps.nowMs ?? Date.now())
              ? "time"
              : "quota";
        return {
          status: 200,
          payload: buildExpiredResponse(freshReason),
        };
      }
      if (deps.recordCacheHit) {
        await deps.recordCacheHit(semHit.id).catch(() => {});
      }
      return {
        status: 200,
        payload: {
          abstained: false,
          showLeadCapture: false,
          message: semHit.answer,
          citations: [],
        },
      };
    }
  }

  const chunks = await deps.retrieveChunks({
    botId: deps.bot.id,
    queryText: deps.question,
    queryEmbedding,
    matchCount: 5,
  });

  const decision = evaluateAbstention(chunks, deps.minSimilarityThreshold);
  if (decision.shouldAbstain) {
    await deps.logUnanswered({
      botId: deps.bot.id,
      question: deps.question,
      topSimilarity: decision.topSimilarity,
    });
    return {
      status: 200,
      payload: {
        abstained: true,
        showLeadCapture: true,
        message: ABSTENTION_MESSAGE,
        citations: [],
      },
    };
  }

  // Atomically reserve 1 message slot BEFORE calling the chat LLM to prevent race conditions
  const consumed = await deps.consumeMessage(deps.bot.id);
  if (!consumed) {
    const freshReason =
      deps.bot.status === "suspended"
        ? "suspended"
        : Date.parse(deps.bot.expires_at) < (deps.nowMs ?? Date.now())
          ? "time"
          : "quota";
    return {
      status: 200,
      payload: buildExpiredResponse(freshReason),
    };
  }

  let answer: string;
  try {
    answer = await deps.generateAnswer({
      question: deps.question,
      history: trimmedHistory,
      chunks,
    });
  } catch (err) {
    // Refund only on transient upstream failure/timeout so outages don't burn trial quota
    await deps.refundMessage(deps.bot.id);
    throw err;
  }

  const modelAbstained = answer.trim() === ABSTENTION_MESSAGE;
  if (modelAbstained) {
    await deps.logUnanswered({
      botId: deps.bot.id,
      question: deps.question,
      topSimilarity: decision.topSimilarity,
    });
    return {
      status: 200,
      payload: {
        abstained: true,
        showLeadCapture: true,
        message: ABSTENTION_MESSAGE,
        citations: [],
      },
    };
  }

  // Store grounded non-abstained answers in per-bot Q&A cache (best-effort)
  if (cacheEligible && deps.storeCache) {
    await deps
      .storeCache({
        botId: deps.bot.id,
        questionRaw: deps.question,
        questionNormalized,
        questionEmbedding: queryEmbedding,
        answer,
      })
      .catch(() => {});
  }

  return {
    status: 200,
    payload: {
      abstained: false,
      showLeadCapture: false,
      message: answer,
      // Do not expose internal PDF filenames or source citations to end-user visitors
      citations: [],
    },
  };
}

/**
 * Pure Reciprocal Rank Fusion helper (mirrors SQL match_chunks_hybrid formula)
 * for deterministic unit testing and offline ranking verification.
 */
export function computeRrfScore(
  vecRank: number | null,
  ftsRank: number | null,
  k = 60
): number {
  const safeK = Math.max(1, k);
  const vecPart = vecRank !== null ? 1 / (safeK + vecRank) : 0;
  const ftsPart = ftsRank !== null ? 1 / (safeK + ftsRank) : 0;
  return vecPart + ftsPart;
}
