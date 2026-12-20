import { describe, expect, it, vi } from "vitest";
import { generateGroundedAnswer, LlmError } from "@/lib/llm/chat";
import { runChatPipeline } from "@/lib/rag/pipeline";

const passingChunk = {
  chunk_id: "c1",
  document_id: "d1",
  file_name: "faq.pdf",
  content: "Support is Mon-Sat 9am to 6pm.",
  page_number: 2,
  cosine_similarity: 0.82,
  kw_matched: true,
  rrf_score: 0.032,
};

describe("Gate 4: Quota & 72-Hour Expiry Cutoff", () => {
  it("blocks expired bot without invoking embeddings or chat LLM", async () => {
    const embedQuery = vi.fn();
    const generateAnswer = vi.fn();
    const consumeMessage = vi.fn();

    const { payload } = await runChatPipeline({
      bot: {
        id: "bot-1",
        status: "active",
        expires_at: "2020-01-01T00:00:00.000Z",
        msg_used: 5,
        msg_limit: 100,
      },
      question: "What are your hours?",
      history: [],
      minSimilarityThreshold: 0.35,
      nowMs: Date.parse("2026-01-01T00:00:00.000Z"),
      embedQuery,
      retrieveChunks: vi.fn(),
      logUnanswered: vi.fn(),
      consumeMessage,
      refundMessage: vi.fn(),
      generateAnswer,
    });

    expect(embedQuery).not.toHaveBeenCalled();
    expect(consumeMessage).not.toHaveBeenCalled();
    expect(generateAnswer).not.toHaveBeenCalled();
    expect(payload.expired).toBe(true);
    expect(payload.expiredReason).toBe("time");
    expect(payload.showAccessRequest).toBe(true);
  });

  it("blocks bot at msg_used >= msg_limit without invoking LLM", async () => {
    const embedQuery = vi.fn();
    const generateAnswer = vi.fn();

    const { payload } = await runChatPipeline({
      bot: {
        id: "bot-1",
        status: "active",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        msg_used: 100,
        msg_limit: 100,
      },
      question: "What are your hours?",
      history: [],
      minSimilarityThreshold: 0.35,
      embedQuery,
      retrieveChunks: vi.fn(),
      logUnanswered: vi.fn(),
      consumeMessage: vi.fn(),
      refundMessage: vi.fn(),
      generateAnswer,
    });

    expect(embedQuery).not.toHaveBeenCalled();
    expect(generateAnswer).not.toHaveBeenCalled();
    expect(payload.expired).toBe(true);
    expect(payload.expiredReason).toBe("quota");
    expect(payload.showAccessRequest).toBe(true);
  });

  it("handles atomic consumeMessage race rejection without calling LLM", async () => {
    const generateAnswer = vi.fn();
    const { payload } = await runChatPipeline({
      bot: {
        id: "bot-1",
        status: "active",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        msg_used: 99,
        msg_limit: 100,
      },
      question: "Support hours?",
      history: [],
      minSimilarityThreshold: 0.35,
      embedQuery: async () => new Array(768).fill(0.01),
      retrieveChunks: async () => [passingChunk],
      logUnanswered: vi.fn(),
      consumeMessage: vi.fn().mockResolvedValue(false),
      refundMessage: vi.fn(),
      generateAnswer,
    });

    expect(generateAnswer).not.toHaveBeenCalled();
    expect(payload.expired).toBe(true);
    expect(payload.expiredReason).toBe("quota");
  });

  it("refunds consumed message on transient upstream LLM failure", async () => {
    const consumeMessage = vi.fn().mockResolvedValue(true);
    const refundMessage = vi.fn().mockResolvedValue(undefined);

    await expect(
      runChatPipeline({
        bot: {
          id: "bot-1",
          status: "active",
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          msg_used: 10,
          msg_limit: 100,
        },
        question: "Support hours?",
        history: [],
        minSimilarityThreshold: 0.35,
        embedQuery: async () => new Array(768).fill(0.01),
        retrieveChunks: async () => [passingChunk],
        logUnanswered: vi.fn(),
        consumeMessage,
        refundMessage,
        generateAnswer: vi.fn().mockRejectedValue(new LlmError("Timeout", "timeout")),
      })
    ).rejects.toThrow(LlmError);

    expect(consumeMessage).toHaveBeenCalledOnce();
    expect(refundMessage).toHaveBeenCalledOnce();
    expect(refundMessage).toHaveBeenCalledWith("bot-1");
  });

  it("disables reasoning tokens by default and retries without reasoning field on strict 400", async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      sentBodies.push(parsed);
      if (sentBodies.length === 1) {
        return new Response(
          JSON.stringify({ error: { message: "Unknown field: reasoning" } }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Support is Mon-Sat 9am to 6pm [faq.pdf · Page 2]." } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const answer = await generateGroundedAnswer({
      question: "Support hours?",
      history: [],
      chunks: [passingChunk],
      apiKey: "test-key",
      baseUrl: "https://example.com/v1",
      model: "test-model",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(sentBodies).toHaveLength(2);
    expect(sentBodies[0]?.reasoning).toEqual({ enabled: false });
    expect(sentBodies[1]?.reasoning).toBeUndefined();
    expect(answer).toContain("Support is Mon-Sat");
  });
});
