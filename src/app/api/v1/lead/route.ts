import { NextResponse, type NextRequest } from "next/server";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { getPublicAppUrl, getSessionSecret } from "@/lib/env";
import { handleUnexpectedRouteError, jsonError, withCorsHeaders } from "@/lib/http";
import { checkRequestOrigin, getRequestOwnOrigin } from "@/lib/security/domains";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/security/rate-limit";
import { hashClientIp, verifySessionToken } from "@/lib/security/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { leadRequestSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body.", 400);
    }

    const parsed = leadRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid lead submission.",
        400
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: bot, error: botError } = await admin
      .from("bots")
      .select("id, public_bot_id, allowed_domains")
      .eq("public_bot_id", parsed.data.botId)
      .maybeSingle();

    if (botError || !bot) {
      return jsonError("Bot not found.", 404);
    }

    const ownOrigins = getRequestOwnOrigin(request.headers, getPublicAppUrl());
    const originCheck = checkRequestOrigin({
      originHeader: request.headers.get("origin"),
      ownOrigins,
      allowedDomains: Array.isArray(bot.allowed_domains) ? bot.allowed_domains : [],
      secFetchSite: request.headers.get("sec-fetch-site"),
      allowMissingWhenNonBrowser: false,
    });

    if (!originCheck.allowed) {
      return jsonError("Origin is not allowed for this bot.", 403);
    }

    const secret = getSessionSecret();
    const clientIp = getClientIpFromHeaders(request.headers);
    const verified = verifySessionToken({
      token: parsed.data.sessionToken,
      expectedBotId: bot.public_bot_id,
      clientIp,
      secret,
    });

    if (!verified.valid) {
      return jsonError("Invalid or expired session.", 401);
    }

    const ipHash = hashClientIp(clientIp, secret);
    const limit = await checkRateLimit(admin, {
      bucketKey: `lead:${bot.public_bot_id}:${ipHash}`,
      windowSeconds: 60,
      maxRequests: BOTNOVA_LIMITS.RATE_LIMITS.LEAD_PER_MINUTE,
    });

    if (!limit.allowed) {
      return jsonError("Too many submissions. Please wait a minute.", 429);
    }

    const { error: insertError } = await admin.from("leads").insert({
      bot_id: bot.id,
      contact: parsed.data.contact,
      question: parsed.data.question ?? null,
    });

    if (insertError) {
      return jsonError("Failed to save contact details.", 500);
    }

    const response = NextResponse.json({ saved: true }, { status: 201 });
    return withCorsHeaders(response, originCheck.matchedOrigin);
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
