import { createHash } from "crypto";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { getChatLlmConfig } from "@/lib/env";
import { stripUnsafeHtml } from "@/lib/security/markdown";

export interface ExtractedPdfImage {
  index: number;
  mimeType: "image/jpeg";
  bytes: Uint8Array;
}

/**
 * Extracts deduplicated embedded JPEG images/diagrams directly from raw PDF bytes
 * with zero native dependencies (works cleanly on Vercel serverless Node.js).
 * Tiny assets (< minBytes) are skipped to avoid wasting vision calls on icons or spacers.
 */
export function extractEmbeddedJpegs(
  pdfBytes: Uint8Array,
  maxImages: number = BOTNOVA_LIMITS.MAX_PDF_IMAGES,
  minBytes: number = BOTNOVA_LIMITS.MIN_PDF_IMAGE_BYTES
): ExtractedPdfImage[] {
  const images: ExtractedPdfImage[] = [];
  const seenHashes = new Set<string>();
  const maxSingleImageBytes = 4 * 1024 * 1024; // 4 MB safety guard

  let i = 0;
  while (i < pdfBytes.length - 4 && images.length < maxImages) {
    // JPEG Start Of Image (SOI) marker: FF D8 FF (usually E0/E1/DB/EE/C0)
    if (
      pdfBytes[i] === 0xff &&
      pdfBytes[i + 1] === 0xd8 &&
      pdfBytes[i + 2] === 0xff
    ) {
      let end = -1;
      const limit = Math.min(pdfBytes.length - 1, i + maxSingleImageBytes);
      for (let j = i + 3; j < limit; j += 1) {
        if (pdfBytes[j] === 0xff && pdfBytes[j + 1] === 0xd9) {
          end = j + 2;
          break;
        }
      }

      if (end > i) {
        const len = end - i;
        if (len >= minBytes && len <= maxSingleImageBytes) {
          const slice = pdfBytes.slice(i, end);
          const hash = createHash("sha256").update(slice).digest("hex");
          if (!seenHashes.has(hash)) {
            seenHashes.add(hash);
            images.push({
              index: images.length + 1,
              mimeType: "image/jpeg",
              bytes: slice,
            });
          }
        }
        i = end;
        continue;
      }
    }
    i += 1;
  }

  return images;
}

export interface DescribeImageOptions {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Calls the configured OpenAI-compatible vision chat model to turn a PDF image
 * or diagram into searchable, factual text. Returns null gracefully if vision is
 * unsupported by the model or times out so text ingestion never breaks.
 */
export async function describeImageWithVision(
  image: ExtractedPdfImage,
  options: DescribeImageOptions = {}
): Promise<string | null> {
  const config =
    options.apiKey && options.baseUrl && options.model
      ? {
          apiKey: options.apiKey,
          baseUrl: options.baseUrl.replace(/\/+$/, ""),
          model: options.model,
        }
      : getChatLlmConfig();

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const base64 = Buffer.from(image.bytes).toString("base64");

  const messages = [
    {
      role: "user",
      content: [
        {
          type: "text",
          text: "Read this image or diagram from a PDF. Write a short, factual description listing any visible text, labels, numbers, prices, table values, chart trends, or flowchart steps. Do not guess anything that is not clearly visible.",
        },
        {
          type: "image_url",
          image_url: {
            url: `data:${image.mimeType};base64,${base64}`,
          },
        },
      ],
    },
  ];

  async function postVision(includeReasoningDisable: boolean): Promise<Response> {
    const body: Record<string, unknown> = {
      model: config.model,
      messages,
      temperature: 0.1,
      max_tokens: 350,
    };
    if (includeReasoningDisable) {
      body.reasoning = { enabled: false };
    }
    return fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  }

  try {
    let response = await postVision(true);
    if (response.status === 400) {
      const errBody = await response.clone().text().catch(() => "");
      if (/reasoning|unknown field|unrecognized|extra_forbidden/i.test(errBody)) {
        response = await postVision(false);
      }
    }
    if (!response.ok) return null;

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const raw = json.choices?.[0]?.message?.content;
    if (typeof raw !== "string") return null;
    const cleaned = stripUnsafeHtml(raw);
    return cleaned.length > 0 ? cleaned : null;
  } catch {
    return null;
  }
}

export async function extractAndDescribePdfImages(
  pdfBytes: Uint8Array,
  options: DescribeImageOptions & { maxImages?: number } = {}
): Promise<Array<{ index: number; description: string }>> {
  const images = extractEmbeddedJpegs(
    pdfBytes,
    options.maxImages ?? BOTNOVA_LIMITS.MAX_PDF_IMAGES
  );
  if (images.length === 0) return [];

  const described: Array<{ index: number; description: string }> = [];
  // Process in pairs to balance speed with API rate limits and Vercel timeout
  for (let i = 0; i < images.length; i += 2) {
    const batch = images.slice(i, i + 2);
    const results = await Promise.all(
      batch.map(async (img) => {
        const description = await describeImageWithVision(img, options);
        return description ? { index: img.index, description } : null;
      })
    );
    for (const item of results) {
      if (item) described.push(item);
    }
  }

  return described;
}
