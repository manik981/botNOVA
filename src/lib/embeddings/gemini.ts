import { BOTNOVA_LIMITS } from "@/lib/constants";
import { getGeminiConfig } from "@/lib/env";

export type EmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export class EmbeddingError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = "EmbeddingError";
  }
}

/**
 * Computes L2 norm and normalizes vector if norm deviates from 1.0 beyond tolerance.
 * Crucial when truncating Gemini embeddings to 768 dimensions so cosine distance stays exact.
 */
export function ensureL2Normalized(
  values: readonly number[],
  tolerance = 1e-4
): number[] {
  if (values.length === 0) {
    throw new EmbeddingError("Embedding vector is empty.");
  }

  let sumSq = 0;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new EmbeddingError("Embedding vector contains non-finite values.");
    }
    sumSq += v * v;
  }

  const norm = Math.sqrt(sumSq);
  if (norm === 0 || !Number.isFinite(norm)) {
    throw new EmbeddingError("Embedding vector has zero magnitude.");
  }

  if (Math.abs(norm - 1.0) <= tolerance) {
    return Array.from(values);
  }

  return values.map((v) => v / norm);
}

export function formatVectorLiteral(values: readonly number[]): string {
  return `[${values.map((v) => v.toFixed(8)).join(",")}]`;
}

export interface EmbedBatchOptions {
  apiKey?: string;
  model?: string;
  taskType: EmbeddingTaskType;
  batchSize?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxRetries: number,
  fetchImpl: typeof fetch,
  sleepImpl: (ms: number) => Promise<void>
): Promise<Response> {
  let attempt = 0;
  while (true) {
    const response = await fetchImpl(url, {
      ...init,
      signal: AbortSignal.timeout(25_000),
    });

    const isRetryable =
      response.status === 429 || (response.status >= 500 && response.status <= 599);

    if (!isRetryable || attempt >= maxRetries) {
      return response;
    }

    const retryAfterHeader = response.headers.get("retry-after");
    const retryAfterSeconds = retryAfterHeader
      ? Number.parseFloat(retryAfterHeader)
      : NaN;
    const baseDelayMs = Number.isFinite(retryAfterSeconds)
      ? Math.min(Math.max(retryAfterSeconds * 1000, 500), 15_000)
      : Math.min(750 * Math.pow(2, attempt), 10_000);
    const jitterMs = Math.floor(Math.random() * 250);

    attempt += 1;
    await sleepImpl(baseDelayMs + jitterMs);
  }
}

function validateAndNormalizeEmbedding(rawValues: unknown): number[] {
  if (!Array.isArray(rawValues) || rawValues.length !== BOTNOVA_LIMITS.EMBEDDING_DIM) {
    throw new EmbeddingError(
      `Expected ${BOTNOVA_LIMITS.EMBEDDING_DIM}-dimensional embedding vector.`
    );
  }
  return ensureL2Normalized(rawValues as number[]);
}

export async function embedTextsWithGemini(
  texts: readonly string[],
  options: EmbedBatchOptions
): Promise<{ embeddings: number[][]; model: string }> {
  if (texts.length === 0) {
    const cfg = options.model ? { model: options.model } : getGeminiConfig();
    return { embeddings: [], model: cfg.model };
  }

  const config =
    options.apiKey && options.model
      ? { apiKey: options.apiKey, model: options.model }
      : getGeminiConfig();

  const fetchImpl = options.fetchImpl ?? fetch;
  const sleepImpl = options.sleepImpl ?? defaultSleep;
  const maxRetries = options.maxRetries ?? 3;
  const batchSize = Math.min(
    Math.max(options.batchSize ?? BOTNOVA_LIMITS.EMBEDDING_BATCH_SIZE, 1),
    30
  );

  // Use API key header (never query param) so secrets cannot leak into URL logs
  const modelPath = config.model.startsWith("models/")
    ? config.model
    : `models/${config.model}`;
  const encodedModel = modelPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/${encodedModel}:batchEmbedContents`;

  const allEmbeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const slice = texts.slice(i, i + batchSize);
    const body = {
      requests: slice.map((text) => ({
        model: modelPath,
        taskType: options.taskType,
        outputDimensionality: BOTNOVA_LIMITS.EMBEDDING_DIM,
        content: {
          parts: [{ text }],
        },
      })),
    };

    const response = await fetchWithRetry(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": config.apiKey,
        },
        body: JSON.stringify(body),
      },
      maxRetries,
      fetchImpl,
      sleepImpl
    );

    if (!response.ok) {
      throw new EmbeddingError(
        `Embedding request failed with status ${response.status}.`,
        response.status
      );
    }

    const json = (await response.json()) as {
      embeddings?: Array<{ values?: unknown }>;
    };

    if (!Array.isArray(json.embeddings) || json.embeddings.length !== slice.length) {
      throw new EmbeddingError("Embedding API returned an unexpected batch length.");
    }

    for (const item of json.embeddings) {
      allEmbeddings.push(validateAndNormalizeEmbedding(item.values));
    }
  }

  return { embeddings: allEmbeddings, model: config.model };
}

export async function embedQueryWithGemini(
  query: string,
  options: Omit<EmbedBatchOptions, "taskType" | "batchSize"> = {}
): Promise<{ embedding: number[]; model: string }> {
  const result = await embedTextsWithGemini([query], {
    ...options,
    taskType: "RETRIEVAL_QUERY",
    batchSize: 1,
  });
  const first = result.embeddings[0];
  if (!first) {
    throw new EmbeddingError("Failed to generate query embedding.");
  }
  return { embedding: first, model: result.model };
}
