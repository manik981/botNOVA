import { NextResponse, type NextRequest } from "next/server";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { getPublicAppUrl, getSessionSecret } from "@/lib/env";
import { handleUnexpectedRouteError, jsonError, withCorsHeaders } from "@/lib/http";
import { checkRequestOrigin, getRequestOwnOrigin } from "@/lib/security/domains";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/security/rate-limit";
import { hashClientIp, mintSessionToken } from "@/lib/security/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sessionRequestSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body.", 400);
    }

    const parsed = sessionRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid botId.", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: bot, error } = await admin
      .from("bots")
      .select("id, public_bot_id, allowed_domains")
      .eq("public_bot_id", parsed.data.botId)
      .maybeSingle();

    if (error || !bot) {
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
    const ipHash = hashClientIp(clientIp, secret);

    const limit = await checkRateLimit(admin, {
      bucketKey: `session:${bot.public_bot_id}:${ipHash}`,
      windowSeconds: 60,
      maxRequests: BOTNOVA_LIMITS.RATE_LIMITS.SESSION_PER_MINUTE,
    });

    if (!limit.allowed) {
      return jsonError("Too many session requests. Please wait a moment.", 429);
    }

    const minted = mintSessionToken({
      publicBotId: bot.public_bot_id,
      clientIp,
      secret,
    });

    const response = NextResponse.json({
      sessionToken: minted.token,
      expiresAt: minted.expiresAt,
    });
    response.headers.set("Cache-Control", "no-store");
    return withCorsHeaders(response, originCheck.matchedOrigin);
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
