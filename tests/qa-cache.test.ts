import { describe, expect, it, vi } from "vitest";
import { ABSTENTION_MESSAGE } from "@/lib/constants";
import { runChatPipeline } from "@/lib/rag/pipeline";
import { isCacheEligibleQuestion, normalizeQuestion } from "@/lib/rag/qa-cache";

const activeBot = {
  id: "bot-cache-1",
  status: "active" as const,
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
  msg_used: 0,
  msg_limit: 20,
};

const passingChunk = {
  chunk_id: "c1",
  document_id: "d1",
  file_name: "clinic.pdf",
  content: "Root canal costs Rs. 3,200.",
  page_number: 2,
  cosine_similarity: 0.85,
  kw_matched: true,
  rrf_score: 0.032,
};

describe("Per-Bot Q&A Memory Cache", () => {
  it("normalizes casing, whitespace, and trailing punctuation", () => {
    expect(normalizeQuestion("  How MUCH is a Root Canal?!  ")).toBe(
      "how much is a root canal"
    );
    expect(normalizeQuestion("how much is a root canal.")).toBe(
      "how much is a root canal"
    );
  });

  it("skips cache eligibility for ambiguous follow-up pronouns with history", () => {
    expect(isCacheEligibleQuestion("How much does it cost?", 0)).toBe(true);
    expect(isCacheEligibleQuestion("How much does it cost?", 2)).toBe(false);
    expect(isCacheEligibleQuestion("Why?", 2)).toBe(false);
    expect(isCacheEligibleQuestion("What are the clinic timings on Saturday?", 2)).toBe(true);
  });

  it("exact cache hit skips BOTH embedQuery and generateAnswer while still deducting quota", async () => {
    const embedQuery = vi.fn();
    const generateAnswer = vi.fn();
    const consumeMessage = vi.fn().mockResolvedValue(true);
    const recordCacheHit = vi.fn().mockResolvedValue(undefined);

    const { payload } = await runChatPipeline({
      bot: activeBot,
      question: "How much is a root canal?",
      history: [],
      minSimilarityThreshold: 0.35,
      embedQuery,
      retrieveChunks: vi.fn(),
      logUnanswered: vi.fn(),
      consumeMessage,
      refundMessage: vi.fn(),
      generateAnswer,
      lookupExactCache: vi.fn().mockResolvedValue({
        id: "cache-1",
        answer: "A root canal costs Rs. 3,200.",
      }),
      recordCacheHit,
    });

    expect(embedQuery).not.toHaveBeenCalled();
    expect(generateAnswer).not.toHaveBeenCalled();
    expect(consumeMessage).toHaveBeenCalledOnce();
    expect(recordCacheHit).toHaveBeenCalledWith("cache-1");
    expect(payload.message).toBe("A root canal costs Rs. 3,200.");
    expect(payload.abstained).toBe(false);
  });

  it("semantic cache hit calls embedQuery once and skips generateAnswer", async () => {
    const embedQuery = vi.fn().mockResolvedValue(new Array(768).fill(0.02));
    const generateAnswer = vi.fn();
    const retrieveChunks = vi.fn();
    const consumeMessage = vi.fn().mockResolvedValue(true);
    const recordCacheHit = vi.fn().mockResolvedValue(undefined);

    const { payload } = await runChatPipeline({
      bot: activeBot,
      question: "What is the price of RCT?",
      history: [],
      minSimilarityThreshold: 0.35,
      embedQuery,
      retrieveChunks,
      logUnanswered: vi.fn(),
      consumeMessage,
      refundMessage: vi.fn(),
      generateAnswer,
      lookupExactCache: vi.fn().mockResolvedValue(null),
      lookupSemanticCache: vi.fn().mockResolvedValue({
        id: "cache-2",
        answer: "A root canal costs Rs. 3,200.",
      }),
      recordCacheHit,
    });

    expect(embedQuery).toHaveBeenCalledOnce();
    expect(retrieveChunks).not.toHaveBeenCalled();
    expect(generateAnswer).not.toHaveBeenCalled();
    expect(consumeMessage).toHaveBeenCalledOnce();
    expect(recordCacheHit).toHaveBeenCalledWith("cache-2");
    expect(payload.message).toBe("A root canal costs Rs. 3,200.");
  });

  it("caches grounded answers on miss and does NOT cache abstentions", async () => {
    const storeCache = vi.fn().mockResolvedValue(undefined);

    // 1. Grounded miss -> stored
    await runChatPipeline({
      bot: activeBot,
      question: "Root canal price?",
      history: [],
      minSimilarityThreshold: 0.35,
      embedQuery: vi.fn().mockResolvedValue(new Array(768).fill(0.01)),
      retrieveChunks: vi.fn().mockResolvedValue([passingChunk]),
      logUnanswered: vi.fn(),
      consumeMessage: vi.fn().mockResolvedValue(true),
      refundMessage: vi.fn(),
      generateAnswer: vi.fn().mockResolvedValue("Rs. 3,200."),
      lookupExactCache: vi.fn().mockResolvedValue(null),
      lookupSemanticCache: vi.fn().mockResolvedValue(null),
      storeCache,
    });
    expect(storeCache).toHaveBeenCalledOnce();

    // 2. Abstention -> NOT stored
    storeCache.mockClear();
    await runChatPipeline({
      bot: activeBot,
      question: "Do you sell pizza?",
      history: [],
      minSimilarityThreshold: 0.35,
      embedQuery: vi.fn().mockResolvedValue(new Array(768).fill(0.01)),
      retrieveChunks: vi.fn().mockResolvedValue([passingChunk]),
      logUnanswered: vi.fn().mockResolvedValue(undefined),
      consumeMessage: vi.fn().mockResolvedValue(true),
      refundMessage: vi.fn(),
      generateAnswer: vi.fn().mockResolvedValue(ABSTENTION_MESSAGE),
      lookupExactCache: vi.fn().mockResolvedValue(null),
      lookupSemanticCache: vi.fn().mockResolvedValue(null),
      storeCache,
    });
    expect(storeCache).not.toHaveBeenCalled();
  });
});
