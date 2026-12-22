import { describe, expect, it, vi } from "vitest";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { runDocumentIngestion } from "@/lib/documents/ingest-service";
import { extractPdfPages, hasPdfMagicBytes, PdfValidationError } from "@/lib/pdf/extract";
import { uploadUrlSchema } from "@/lib/validation/schemas";

describe("Gate 5: Upload Validation & Failure Rollback", () => {
  it("rejects non-PDF extension, MIME type, and oversized files in upload schema", () => {
    const base = {
      botId: "00000000-0000-0000-0000-000000000001",
      fileName: "brochure.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
    };

    expect(uploadUrlSchema.safeParse(base).success).toBe(true);
    expect(
      uploadUrlSchema.safeParse({ ...base, fileName: "malware.exe" }).success
    ).toBe(false);
    expect(
      uploadUrlSchema.safeParse({ ...base, mimeType: "text/html" }).success
    ).toBe(false);
    expect(
      uploadUrlSchema.safeParse({
        ...base,
        sizeBytes: BOTNOVA_LIMITS.MAX_FILE_BYTES + 1,
      }).success
    ).toBe(false);
  });

  it("rejects missing %PDF- magic bytes and >10 MB buffers", async () => {
    const fakeBytes = new TextEncoder().encode("not a pdf file at all");
    expect(hasPdfMagicBytes(fakeBytes)).toBe(false);
    await expect(extractPdfPages(fakeBytes)).rejects.toMatchObject({
      code: "INVALID_MAGIC_BYTES",
    });

    const tooBig = new Uint8Array(BOTNOVA_LIMITS.MAX_FILE_BYTES + 10);
    await expect(extractPdfPages(tooBig)).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
    });
  });

  it("rejects PDFs exceeding 50 pages and rolls back partial chunks", async () => {
    const deleteChunksForDocument = vi.fn().mockResolvedValue(undefined);
    const markFailed = vi.fn().mockResolvedValue(undefined);
    const markReady = vi.fn().mockResolvedValue(undefined);

    const res = await runDocumentIngestion(
      {
        documentId: "doc-1",
        botId: "bot-1",
        storagePath: "u/b/doc.pdf",
        maxFileBytes: BOTNOVA_LIMITS.MAX_FILE_BYTES,
        maxPages: 50,
        maxTokensIngested: 100_000,
      },
      {
        getExistingTokensForBot: async () => 0,
        markProcessing: vi.fn().mockResolvedValue(undefined),
        downloadPdfBytes: async () => new TextEncoder().encode("%PDF-1.7 fake"),
        extractPages: async () => {
          throw new PdfValidationError(
            "PDF has 55 pages, exceeding the free-trial limit of 50 pages.",
            "TOO_MANY_PAGES"
          );
        },
        embedChunks: vi.fn(),
        insertChunks: vi.fn(),
        deleteChunksForDocument,
        markReady,
        markFailed,
      }
    );

    expect(res.ok).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(markReady).not.toHaveBeenCalled();
    expect(deleteChunksForDocument).toHaveBeenCalledWith("doc-1");
    expect(markFailed).toHaveBeenCalledWith(
      "doc-1",
      expect.stringContaining("50 pages")
    );
  });

  it("rejects PDFs exceeding 100,000 ingested tokens per bot", async () => {
    const embedChunks = vi.fn();
    const deleteChunksForDocument = vi.fn().mockResolvedValue(undefined);
    const markFailed = vi.fn().mockResolvedValue(undefined);

    const res = await runDocumentIngestion(
      {
        documentId: "doc-2",
        botId: "bot-1",
        storagePath: "u/b/big.pdf",
        maxFileBytes: BOTNOVA_LIMITS.MAX_FILE_BYTES,
        maxPages: 50,
        maxTokensIngested: 100_000,
      },
      {
        getExistingTokensForBot: async () => 95_000,
        markProcessing: vi.fn().mockResolvedValue(undefined),
        downloadPdfBytes: async () => new TextEncoder().encode("%PDF-1.7 ok"),
        extractPages: async () => ({
          pageCount: 10,
          pages: [{ pageNumber: 1, text: "a".repeat(28_000) }], // ~7,000 tokens -> 102,000 total
        }),
        embedChunks,
        insertChunks: vi.fn(),
        deleteChunksForDocument,
        markReady: vi.fn(),
        markFailed,
      }
    );

    expect(res.ok).toBe(false);
    expect(embedChunks).not.toHaveBeenCalled();
    expect(deleteChunksForDocument).toHaveBeenCalledWith("doc-2");
    expect(markFailed).toHaveBeenCalledWith(
      "doc-2",
      expect.stringContaining("Token budget exceeded")
    );
  });

  it("cleans up partial document_chunks when embedding fails", async () => {
    const deleteChunksForDocument = vi.fn().mockResolvedValue(undefined);
    const markFailed = vi.fn().mockResolvedValue(undefined);
    const markReady = vi.fn().mockResolvedValue(undefined);

    const res = await runDocumentIngestion(
      {
        documentId: "doc-3",
        botId: "bot-1",
        storagePath: "u/b/fail.pdf",
        maxFileBytes: BOTNOVA_LIMITS.MAX_FILE_BYTES,
        maxPages: 50,
        maxTokensIngested: 100_000,
      },
      {
        getExistingTokensForBot: async () => 0,
        markProcessing: vi.fn().mockResolvedValue(undefined),
        downloadPdfBytes: async () => new TextEncoder().encode("%PDF-1.7 ok"),
        extractPages: async () => ({
          pageCount: 1,
          pages: [{ pageNumber: 1, text: "Valid brochure text for chunking." }],
        }),
        embedChunks: vi.fn().mockRejectedValue(new Error("Embedding request failed with status 429.")),
        insertChunks: vi.fn(),
        deleteChunksForDocument,
        markReady,
        markFailed,
      }
    );

    expect(res.ok).toBe(false);
    expect(markReady).not.toHaveBeenCalled();
    expect(deleteChunksForDocument).toHaveBeenCalledWith("doc-3");
    expect(markFailed).toHaveBeenCalledWith(
      "doc-3",
      "Embedding request failed with status 429."
    );
  });

  it("rejects cumulative PDF bytes exceeding 10 MB across uploaded documents and clears Q&A cache on ready", async () => {
    const clearBotQaCache = vi.fn().mockResolvedValue(undefined);
    const embedChunks = vi.fn();

    // Existing PDF is 6 MB; uploading 5 MB (11 MB total) must be rejected
    const overRes = await runDocumentIngestion(
      {
        documentId: "doc-4",
        botId: "bot-1",
        storagePath: "u/b/second.pdf",
        maxFileBytes: BOTNOVA_LIMITS.MAX_FILE_BYTES,
        maxPages: 50,
        maxTokensIngested: 100_000,
      },
      {
        getExistingTokensForBot: async () => 1000,
        getExistingBytesForBot: async () => 6 * 1024 * 1024,
        markProcessing: vi.fn().mockResolvedValue(undefined),
        downloadPdfBytes: async () => new Uint8Array(5 * 1024 * 1024),
        embedChunks,
        insertChunks: vi.fn(),
        deleteChunksForDocument: vi.fn().mockResolvedValue(undefined),
        markReady: vi.fn(),
        clearBotQaCache,
        markFailed: vi.fn().mockResolvedValue(undefined),
      }
    );

    expect(overRes.ok).toBe(false);
    expect(overRes.statusCode).toBe(400);
    expect(overRes.error).toContain("10 MB");
    expect(embedChunks).not.toHaveBeenCalled();
    expect(clearBotQaCache).not.toHaveBeenCalled();

    // Successful ingestion clears Q&A cache so bot uses new PDF facts immediately
    const okRes = await runDocumentIngestion(
      {
        documentId: "doc-5",
        botId: "bot-1",
        storagePath: "u/b/ok.pdf",
        maxFileBytes: BOTNOVA_LIMITS.MAX_FILE_BYTES,
        maxPages: 50,
        maxTokensIngested: 100_000,
      },
      {
        getExistingTokensForBot: async () => 100,
        getExistingBytesForBot: async () => 1024 * 1024,
        markProcessing: vi.fn().mockResolvedValue(undefined),
        downloadPdfBytes: async () => new TextEncoder().encode("%PDF-1.7 ok"),
        extractPages: async () => ({
          pageCount: 1,
          pages: [{ pageNumber: 1, text: "Updated clinic pricing page." }],
        }),
        embedChunks: async () => ({
          embeddings: [new Array(768).fill(0.01)],
          model: "gemini-embedding-2",
        }),
        insertChunks: vi.fn().mockResolvedValue(undefined),
        deleteChunksForDocument: vi.fn().mockResolvedValue(undefined),
        markReady: vi.fn().mockResolvedValue(undefined),
        clearBotQaCache,
        markFailed: vi.fn().mockResolvedValue(undefined),
      }
    );

    expect(okRes.ok).toBe(true);
    expect(clearBotQaCache).toHaveBeenCalledWith("bot-1");
  });
});
