import { BOTNOVA_LIMITS } from "@/lib/constants";
import type { ExtractedPdfPage } from "./extract";

export interface DocumentChunkInput {
  content: string;
  pageNumber: number;
  chunkIndex: number;
  estimatedTokens: number;
}

export interface ChunkingOptions {
  targetTokens?: number;
  overlapTokens?: number;
}

/**
 * Fast, deterministic token estimate (~4 chars per token).
 * Conservative enough for free-tier token budget enforcement without native tokenizers.
 */
export function estimateTokens(text: string): number {
  const normalized = text.trim();
  if (!normalized) return 0;
  return Math.ceil(normalized.length / 4);
}

/**
 * Splits extracted PDF pages into overlapping chunks while preserving exact page numbers.
 * Default target: 500 tokens (~2,000 chars) with 65-token overlap (~260 chars, ~13%).
 */
export function chunkPages(
  pages: readonly ExtractedPdfPage[],
  options: ChunkingOptions = {}
): { chunks: DocumentChunkInput[]; totalTokens: number } {
  const targetTokens = options.targetTokens ?? 500;
  const overlapTokens = options.overlapTokens ?? 65;

  const targetChars = Math.max(200, targetTokens * 4);
  const overlapChars = Math.max(0, Math.min(overlapTokens * 4, Math.floor(targetChars * 0.3)));

  const chunks: DocumentChunkInput[] = [];
  let chunkIndex = 0;
  let totalTokens = 0;

  for (const page of pages) {
    const cleanText = page.text.replace(/\r\n/g, "\n").trim();
    if (!cleanText) continue;

    // Normalize excessive blank lines while preserving table rows and line breaks
    const text = cleanText.replace(/\n{3,}/g, "\n\n");

    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + targetChars, text.length);

      if (end < text.length) {
        // Prefer breaking at paragraph, line, sentence, or whitespace near the end of window
        const minBreak = start + Math.floor(targetChars * 0.6);
        const paragraphBreak = text.lastIndexOf("\n\n", end);
        const lineBreak = text.lastIndexOf("\n", end);
        const sentenceBreak = text.lastIndexOf(". ", end);
        const spaceBreak = text.lastIndexOf(" ", end);

        if (paragraphBreak >= minBreak) {
          end = paragraphBreak + 2;
        } else if (lineBreak >= minBreak) {
          end = lineBreak + 1;
        } else if (sentenceBreak >= minBreak) {
          end = sentenceBreak + 2;
        } else if (spaceBreak >= minBreak) {
          end = spaceBreak + 1;
        }
      }

      const slice = text.slice(start, end).trim();
      if (slice.length > 0) {
        const estimatedTokens = estimateTokens(slice);
        chunks.push({
          content: slice,
          pageNumber: page.pageNumber,
          chunkIndex,
          estimatedTokens,
        });
        chunkIndex += 1;
        totalTokens += estimatedTokens;
      }

      if (end >= text.length) break;

      const nextStart = Math.max(start + 1, end - overlapChars);
      start = nextStart;
    }
  }

  return { chunks, totalTokens };
}

export function enforceTokenBudget(params: {
  existingTokens: number;
  newTokens: number;
  maxTokens?: number;
}): { allowed: boolean; projectedTotal: number; maxTokens: number } {
  const maxTokens = params.maxTokens ?? BOTNOVA_LIMITS.MAX_TOKENS_INGESTED;
  const projectedTotal = Math.max(0, params.existingTokens) + Math.max(0, params.newTokens);
  return {
    allowed: projectedTotal <= maxTokens,
    projectedTotal,
    maxTokens,
  };
}
