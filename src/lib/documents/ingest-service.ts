import { BOTNOVA_LIMITS } from "@/lib/constants";
import {
  chunkPages,
  enforceTokenBudget,
  type DocumentChunkInput,
} from "@/lib/pdf/chunker";
import { extractPdfPages, PdfValidationError } from "@/lib/pdf/extract";

export interface IngestJobInput {
  documentId: string;
  botId: string;
  storagePath: string;
  maxFileBytes: number;
  maxPages: number;
  maxTokensIngested: number;
}

export interface IngestJobDeps {
  getExistingTokensForBot: (botId: string, excludeDocumentId: string) => Promise<number>;
  getExistingBytesForBot?: (botId: string, excludeDocumentId: string) => Promise<number>;
  markProcessing: (documentId: string) => Promise<void>;
  downloadPdfBytes: (storagePath: string) => Promise<Uint8Array>;
  extractPages?: typeof extractPdfPages;
  describePdfImages?: (
    bytes: Uint8Array
  ) => Promise<Array<{ index: number; description: string }>>;
  embedChunks: (contents: string[]) => Promise<{ embeddings: number[][]; model: string }>;
  insertChunks: (
    rows: Array<{
      botId: string;
      documentId: string;
      chunk: DocumentChunkInput;
      embeddingModel: string;
      embedding: number[];
    }>
  ) => Promise<void>;
  deleteChunksForDocument: (documentId: string) => Promise<void>;
  markReady: (documentId: string, pageCount: number, tokenCount: number) => Promise<void>;
  clearBotQaCache?: (botId: string) => Promise<void>;
  markFailed: (documentId: string, errorMessage: string) => Promise<void>;
}

export interface IngestJobResult {
  ok: boolean;
  pageCount?: number;
  tokenCount?: number;
  chunkCount?: number;
  imageCount?: number;
  error?: string;
  statusCode: number;
}

export async function runDocumentIngestion(
  input: IngestJobInput,
  deps: IngestJobDeps
): Promise<IngestJobResult> {
  const extractor = deps.extractPages ?? extractPdfPages;

  await deps.markProcessing(input.documentId);

  try {
    const bytes = await deps.downloadPdfBytes(input.storagePath);

    // Re-check combined 10 MB byte budget against actual downloaded bytes
    if (deps.getExistingBytesForBot) {
      const existingBytes = await deps.getExistingBytesForBot(
        input.botId,
        input.documentId
      );
      const maxTotalBytes = input.maxFileBytes || BOTNOVA_LIMITS.MAX_FILE_BYTES;
      if (existingBytes + bytes.byteLength > maxTotalBytes) {
        const remainingMb = Math.max(
          0,
          (maxTotalBytes - existingBytes) / (1024 * 1024)
        ).toFixed(2);
        throw new PdfValidationError(
          `Total PDF size limit is 10 MB across all files (${remainingMb} MB remaining).`,
          "FILE_TOO_LARGE"
        );
      }
    }

    const { pages, pageCount } = await extractor(
      bytes,
      input.maxFileBytes || BOTNOVA_LIMITS.MAX_FILE_BYTES,
      input.maxPages || BOTNOVA_LIMITS.MAX_PAGES
    );

    // Best-effort vision descriptions for embedded PDF images & diagrams
    let imageDescriptions: Array<{ index: number; description: string }> = [];
    if (deps.describePdfImages) {
      try {
        imageDescriptions = await deps.describePdfImages(bytes);
      } catch {
        imageDescriptions = [];
      }
    }

    const enrichedPages = [...pages];
    for (const img of imageDescriptions) {
      enrichedPages.push({
        pageNumber: Math.max(1, pageCount),
        text: `[Image / Diagram #${img.index}]\n${img.description}`,
      });
    }

    const { chunks, totalTokens } = chunkPages(enrichedPages);
    if (chunks.length === 0 || totalTokens === 0) {
      throw new PdfValidationError(
        "No readable text chunks could be extracted from this PDF.",
        "EMPTY_TEXT"
      );
    }

    const existingTokens = await deps.getExistingTokensForBot(
      input.botId,
      input.documentId
    );
    const budget = enforceTokenBudget({
      existingTokens,
      newTokens: totalTokens,
      maxTokens: input.maxTokensIngested || BOTNOVA_LIMITS.MAX_TOKENS_INGESTED,
    });

    if (!budget.allowed) {
      throw new Error(
        `Token budget exceeded: this PDF needs ${totalTokens.toLocaleString()} tokens (${budget.projectedTotal.toLocaleString()} total vs. ${budget.maxTokens.toLocaleString()} bot limit).`
      );
    }

    const contents = chunks.map((chunk) => chunk.content);
    const { embeddings, model } = await deps.embedChunks(contents);

    if (embeddings.length !== chunks.length) {
      throw new Error("Embedding count did not match extracted chunk count.");
    }

    const rows = chunks.map((chunk, idx) => ({
      botId: input.botId,
      documentId: input.documentId,
      chunk,
      embeddingModel: model,
      embedding: embeddings[idx]!,
    }));

    await deps.insertChunks(rows);
    await deps.markReady(input.documentId, pageCount, totalTokens);

    // Invalidate Q&A cache so newly uploaded PDF facts take effect immediately
    if (deps.clearBotQaCache) {
      await deps.clearBotQaCache(input.botId).catch(() => {});
    }

    return {
      ok: true,
      pageCount,
      tokenCount: totalTokens,
      chunkCount: chunks.length,
      imageCount: imageDescriptions.length,
      statusCode: 200,
    };
  } catch (err) {
    // Always clean up any partial document_chunks on failure
    try {
      await deps.deleteChunksForDocument(input.documentId);
    } catch {
      // Best-effort cleanup
    }

    const safeMessage =
      err instanceof PdfValidationError
        ? err.message
        : err instanceof Error &&
            (err.message.startsWith("Token budget exceeded:") ||
              err.message.startsWith("Embedding "))
          ? err.message
          : "Document processing failed. Please try again or upload a different PDF.";

    await deps.markFailed(input.documentId, safeMessage);

    return {
      ok: false,
      error: safeMessage,
      statusCode: err instanceof PdfValidationError ? 400 : 422,
    };
  }
}
