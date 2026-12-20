import { createHash } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { handleUnexpectedRouteError, jsonError } from "@/lib/http";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { accessRequestSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body.", 400);
    }

    const parsed = accessRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid request details.",
        400
      );
    }

    const admin = createSupabaseAdminClient();
    const clientIp = getClientIpFromHeaders(request.headers);
    const ipKey = createHash("sha256")
      .update(`${clientIp}:${process.env.SESSION_SECRET ?? "botnova"}`)
      .digest("hex")
      .slice(0, 24);

    const limit = await checkRateLimit(admin, {
      bucketKey: `access:${ipKey}`,
      windowSeconds: 3600,
      maxRequests: BOTNOVA_LIMITS.RATE_LIMITS.ACCESS_REQUEST_PER_HOUR,
    });

    if (!limit.allowed) {
      return jsonError(
        "You have already submitted several access requests recently. Please try again later.",
        429
      );
    }

    let botUuid: string | null = null;
    if (parsed.data.botId) {
      const { data: bot } = await admin
        .from("bots")
        .select("id")
        .eq("public_bot_id", parsed.data.botId)
        .maybeSingle();
      botUuid = bot?.id ?? null;
    }

    const { error: insertError } = await admin.from("access_requests").insert({
      bot_id: botUuid,
      contact: parsed.data.contact,
      expected_monthly_budget: parsed.data.expectedMonthlyBudget ?? null,
      note: parsed.data.note ?? null,
    });

    if (insertError) {
      return jsonError("Failed to submit access request.", 500);
    }

    return NextResponse.json(
      {
        saved: true,
        message: "Thanks! Our team received your request to keep this bot live.",
      },
      { status: 201 }
    );
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
