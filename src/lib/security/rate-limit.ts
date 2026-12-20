import type { SupabaseClient } from "@supabase/supabase-js";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string;
}

export function getClientIpFromHeaders(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export async function checkRateLimit(
  supabaseAdmin: SupabaseClient,
  params: {
    bucketKey: string;
    windowSeconds: number;
    maxRequests: number;
  }
): Promise<RateLimitResult> {
  const { data, error } = await supabaseAdmin.rpc(
    "check_and_increment_rate_limit",
    {
      p_bucket_key: params.bucketKey,
      p_window_seconds: params.windowSeconds,
      p_max_requests: params.maxRequests,
    }
  );

  if (error || !Array.isArray(data) || data.length === 0) {
    throw new Error("Rate limit check failed");
  }

  const row = data[0] as {
    allowed: boolean;
    remaining: number;
    reset_at: string;
  };

  return {
    allowed: Boolean(row.allowed),
    remaining: Number(row.remaining ?? 0),
    resetAt: String(row.reset_at),
  };
}
