import { z } from "zod";

const nonEmpty = z.string().trim().min(1);

export class EnvConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvConfigError";
  }
}

function requireEnv(name: string, schema: z.ZodTypeAny = nonEmpty): string {
  const value = process.env[name];
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new EnvConfigError(`Missing or invalid environment variable: ${name}`);
  }
  return parsed.data as string;
}

export function getPublicAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

export function getSupabasePublicConfig(): { url: string; anonKey: string } {
  // Static process.env references are required so Next.js inlines NEXT_PUBLIC_* into client bundles.
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rawKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY;

  const urlParsed = z.string().url().safeParse(rawUrl);
  if (!urlParsed.success) {
    throw new EnvConfigError(
      "Missing or invalid environment variable: NEXT_PUBLIC_SUPABASE_URL"
    );
  }
  const keyParsed = nonEmpty.safeParse(rawKey);
  if (!keyParsed.success) {
    throw new EnvConfigError(
      "Missing Supabase public key: set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)"
    );
  }

  return {
    url: urlParsed.data,
    anonKey: keyParsed.data,
  };
}

export function getSupabaseAdminConfig(): { url: string; serviceRoleKey: string } {
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL", z.string().url());
  const rawSecret =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secretParsed = nonEmpty.safeParse(rawSecret);
  if (!secretParsed.success) {
    throw new EnvConfigError(
      "Missing Supabase server key: set SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)"
    );
  }
  return {
    url,
    serviceRoleKey: secretParsed.data,
  };
}

export function getGeminiConfig(): { apiKey: string; model: string } {
  return {
    apiKey: requireEnv("GEMINI_API_KEY"),
    model: requireEnv("GEMINI_EMBEDDING_MODEL"),
  };
}

export function getChatLlmConfig(): {
  apiKey: string;
  baseUrl: string;
  model: string;
} {
  return {
    apiKey: requireEnv("CHAT_API_KEY"),
    baseUrl: requireEnv("CHAT_BASE_URL", z.string().url()).replace(/\/+$/, ""),
    model: requireEnv("CHAT_MODEL"),
  };
}

export function getSessionSecret(): string {
  return requireEnv("SESSION_SECRET", z.string().min(16));
}

export function getCronSecret(): string {
  return requireEnv("CRON_SECRET", z.string().min(16));
}

export function getMaxBotsPerUser(): number {
  const raw = process.env.MAX_BOTS_PER_USER;
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
}

export function getMinSimilarityThreshold(): number {
  const raw = process.env.MIN_SIMILARITY_THRESHOLD;
  if (!raw) return 0.35;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < -1 || parsed > 1) return 0.35;
  return parsed;
}

export function getDemoBotPublicId(): string | null {
  const raw = process.env.DEMO_BOT_PUBLIC_ID?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function isLiveDemoConfigured(): boolean {
  return Boolean(
    getDemoBotPublicId() &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) &&
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_EMBEDDING_MODEL &&
      process.env.CHAT_API_KEY &&
      process.env.CHAT_BASE_URL &&
      process.env.CHAT_MODEL &&
      process.env.SESSION_SECRET
  );
}
