import { BOTNOVA_LIMITS, PDF_MAGIC_BYTES } from "@/lib/constants";

export interface ExtractedPdfPage {
  pageNumber: number;
  text: string;
}

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width?: number;
}

export class PdfValidationError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "INVALID_MAGIC_BYTES"
      | "FILE_TOO_LARGE"
      | "TOO_MANY_PAGES"
      | "EMPTY_TEXT"
      | "PARSE_FAILED"
  ) {
    super(message);
    this.name = "PdfValidationError";
  }
}

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_MAGIC_BYTES.length) return false;
  for (let i = 0; i < PDF_MAGIC_BYTES.length; i += 1) {
    if (bytes[i] !== PDF_MAGIC_BYTES.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

/**
 * Reconstructs readable lines and table-like rows from PDF.js text items.
 * Items sharing approximately the same vertical baseline (y) are grouped into
 * one row, sorted left-to-right; large horizontal gaps are joined with " | ".
 */
export function reconstructPageTextFromItems(
  items: readonly PositionedTextItem[],
  yTolerance = 3,
  columnGapThreshold = 18
): string {
  const usable = items.filter((item) => item.str && item.str.trim().length > 0);
  if (usable.length === 0) return "";

  const rows: Array<{ y: number; items: PositionedTextItem[] }> = [];

  for (const item of usable) {
    const existing = rows.find((row) => Math.abs(row.y - item.y) <= yTolerance);
    if (existing) {
      existing.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  // PDF coordinates grow bottom-to-top, so sort descending by y
  rows.sort((a, b) => b.y - a.y);

  const lines: string[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    let line = "";
    let prevEnd: number | null = null;

    for (const item of row.items) {
      const piece = item.str.trim();
      if (!piece) continue;
      if (prevEnd !== null) {
        const gap = item.x - prevEnd;
        if (gap > columnGapThreshold) {
          line += " | ";
        } else if (gap > 1.5 && !line.endsWith(" ")) {
          line += " ";
        }
      }
      line += piece;
      prevEnd = item.x + (item.width ?? piece.length * 4);
    }

    const cleaned = line.replace(/\s+/g, " ").trim();
    if (cleaned) {
      lines.push(cleaned);
    }
  }

  return lines.join("\n");
}

export async function extractPdfPages(
  bytes: Uint8Array,
  maxBytes: number = BOTNOVA_LIMITS.MAX_FILE_BYTES,
  maxPages: number = BOTNOVA_LIMITS.MAX_PAGES
): Promise<{ pages: ExtractedPdfPage[]; pageCount: number }> {
  if (bytes.byteLength === 0) {
    throw new PdfValidationError("Uploaded PDF is empty.", "PARSE_FAILED");
  }
  if (bytes.byteLength > maxBytes) {
    throw new PdfValidationError(
      `PDF exceeds the maximum allowed size of ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
      "FILE_TOO_LARGE"
    );
  }
  if (!hasPdfMagicBytes(bytes)) {
    throw new PdfValidationError(
      "File does not appear to be a valid PDF (%PDF- header missing).",
      "INVALID_MAGIC_BYTES"
    );
  }

  let pdfDocument: {
    numPages: number;
    getPage: (pageNumber: number) => Promise<{
      getTextContent: () => Promise<{ items: unknown[] }>;
      cleanup?: () => void;
    }>;
    destroy?: () => Promise<void>;
  } | null = null;

  try {
    // Provide minimal no-op globals on serverless Node environments lacking
    // optional @napi-rs/canvas (we only extract text, never render canvases).
    const g = globalThis as Record<string, unknown>;
    if (typeof g.DOMMatrix === "undefined") {
      g.DOMMatrix = class DOMMatrix {};
    }
    if (typeof g.ImageData === "undefined") {
      g.ImageData = class ImageData {};
    }
    if (typeof g.Path2D === "undefined") {
      g.Path2D = class Path2D {};
    }

    // Dynamic import of pdfjs-dist legacy build for clean Node.js / Vercel execution
    const pdfjs = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as {
      getDocument: (src: Record<string, unknown>) => {
        promise: Promise<NonNullable<typeof pdfDocument>>;
      };
    };

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(bytes),
      useSystemFonts: true,
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    });

    pdfDocument = await loadingTask.promise;
    const pageCount = pdfDocument.numPages;

    if (pageCount > maxPages) {
      throw new PdfValidationError(
        `PDF has ${pageCount} pages, exceeding the free-trial limit of ${maxPages} pages.`,
        "TOO_MANY_PAGES"
      );
    }

    const pages: ExtractedPdfPage[] = [];
    for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
      const page = await pdfDocument.getPage(pageNum);
      const textContent = await page.getTextContent();
      const positioned: PositionedTextItem[] = [];

      for (const rawItem of textContent.items) {
        if (
          rawItem &&
          typeof rawItem === "object" &&
          "str" in rawItem &&
          "transform" in rawItem &&
          Array.isArray((rawItem as { transform: unknown }).transform)
        ) {
          const item = rawItem as {
            str: string;
            transform: number[];
            width?: number;
          };
          positioned.push({
            str: String(item.str ?? ""),
            x: Number(item.transform[4] ?? 0),
            y: Number(item.transform[5] ?? 0),
            width: typeof item.width === "number" ? item.width : undefined,
          });
        }
      }

      const text = reconstructPageTextFromItems(positioned);
      if (text.trim().length > 0) {
        pages.push({ pageNumber: pageNum, text });
      }
      page.cleanup?.();
    }

    if (pages.length === 0) {
      throw new PdfValidationError(
        "No selectable text was found in this PDF. Scanned image-only PDFs are not supported in V1.",
        "EMPTY_TEXT"
      );
    }

    return { pages, pageCount };
  } catch (err) {
    if (err instanceof PdfValidationError) {
      throw err;
    }
    console.error(
      "[BotNova PDF Parse Error]",
      err instanceof Error ? `${err.name}: ${err.message}` : "UnknownError"
    );
    throw new PdfValidationError(
      "Could not parse the PDF file. Please verify it is not encrypted or corrupted.",
      "PARSE_FAILED"
    );
  } finally {
    if (pdfDocument?.destroy) {
      try {
        await pdfDocument.destroy();
      } catch {
        // Ignore teardown errors
      }
    }
  }
}
