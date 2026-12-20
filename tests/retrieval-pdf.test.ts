import { describe, expect, it } from "vitest";
import { ensureL2Normalized } from "@/lib/embeddings/gemini";
import { chunkPages, enforceTokenBudget, estimateTokens } from "@/lib/pdf/chunker";
import { reconstructPageTextFromItems } from "@/lib/pdf/extract";
import { computeRrfScore } from "@/lib/rag/pipeline";

describe("Gate 2: Hybrid Retrieval, Chunking & Normalization", () => {
  it("preserves page numbers and creates overlapping chunks", () => {
    const longText = Array.from({ length: 120 }, (_, i) => `Sentence number ${i} about solar AMC terms.`).join(" ");
    const { chunks, totalTokens } = chunkPages(
      [
        { pageNumber: 1, text: longText },
        { pageNumber: 2, text: "Page two warranty details: 5 years workmanship coverage." },
      ],
      { targetTokens: 200, overlapTokens: 30 }
    );

    const page1Chunks = chunks.filter((c) => c.pageNumber === 1);
    const page2Chunks = chunks.filter((c) => c.pageNumber === 2);

    expect(page1Chunks.length).toBeGreaterThan(2);
    expect(page2Chunks.length).toBe(1);
    expect(totalTokens).toBeGreaterThan(0);

    // Overlap check: tail of chunk 0 should appear in head of chunk 1
    const tailSnippet = page1Chunks[0]!.content.slice(-30);
    expect(page1Chunks[1]!.content).toContain(tailSnippet.trim());
  });

  it("reconstructs table-like rows from PDF positioned text items", () => {
    const text = reconstructPageTextFromItems([
      { str: "Plan", x: 20, y: 700, width: 25 },
      { str: "Price", x: 180, y: 700, width: 30 },
      { str: "SC-AMC-01", x: 20, y: 680, width: 50 },
      { str: "Rs. 4,999", x: 180, y: 680, width: 45 },
    ]);

    expect(text).toBe("Plan | Price\nSC-AMC-01 | Rs. 4,999");
  });

  it("enforces token budget caps accurately", () => {
    expect(estimateTokens("abcd".repeat(25))).toBe(25);
    expect(
      enforceTokenBudget({ existingTokens: 60_000, newTokens: 35_000, maxTokens: 100_000 })
        .allowed
    ).toBe(true);
    expect(
      enforceTokenBudget({ existingTokens: 60_000, newTokens: 45_000, maxTokens: 100_000 })
        .allowed
    ).toBe(false);
  });

  it("L2-normalizes vectors whose magnitude deviates from 1.0", () => {
    const raw = [3, 4, 0];
    const normalized = ensureL2Normalized(raw);
    const norm = Math.sqrt(normalized.reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1.0, 6);
    expect(normalized[0]).toBeCloseTo(0.6, 6);
    expect(normalized[1]).toBeCloseTo(0.8, 6);
  });

  it("rejects zero vectors", () => {
    expect(() => ensureL2Normalized([0, 0, 0])).toThrow();
  });

  it("ranks dual-matched (vector + FTS) chunks above single-signal chunks via RRF", () => {
    const bothTop = computeRrfScore(1, 1, 60);
    const vecOnly = computeRrfScore(1, null, 60);
    const ftsOnly = computeRrfScore(null, 1, 60);
    expect(bothTop).toBeGreaterThan(vecOnly);
    expect(bothTop).toBeGreaterThan(ftsOnly);
    expect(vecOnly).toBeCloseTo(ftsOnly, 8);
  });
});
