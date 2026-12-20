import { NextResponse, type NextRequest } from "next/server";
import { getPublicAppUrl } from "@/lib/env";
import { handleUnexpectedRouteError, jsonError, withCorsHeaders } from "@/lib/http";
import { checkBotAvailability } from "@/lib/rag/pipeline";
import { checkRequestOrigin, getRequestOwnOrigin } from "@/lib/security/domains";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PublicWidgetConfig } from "@/lib/supabase/types";
import { publicBotIdSchema } from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  try {
    const botIdParam = request.nextUrl.searchParams.get("botId") ?? "";
    const parsedId = publicBotIdSchema.safeParse(botIdParam);
    if (!parsedId.success) {
      return jsonError("Invalid botId parameter.", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: bot, error } = await admin
      .from("bots")
      .select(
        "public_bot_id, name, primary_color, welcome_msg, avatar_url, position, allowed_domains, status, expires_at, msg_used, msg_limit"
      )
      .eq("public_bot_id", parsedId.data)
      .maybeSingle();

    if (error || !bot) {
      return jsonError("Bot not found.", 404);
    }

    const ownOrigins = getRequestOwnOrigin(request.headers, getPublicAppUrl());
    const originHeader = request.headers.get("origin");
    const originCheck = checkRequestOrigin({
      originHeader,
      ownOrigins,
      allowedDomains: Array.isArray(bot.allowed_domains) ? bot.allowed_domains : [],
      secFetchSite: request.headers.get("sec-fetch-site"),
      allowMissingWhenNonBrowser: true,
    });

    if (!originCheck.allowed) {
      return jsonError("Origin is not allowed for this bot.", 403);
    }

    const availability = checkBotAvailability({
      status: bot.status,
      expires_at: bot.expires_at,
      msg_used: bot.msg_used,
      msg_limit: bot.msg_limit,
    });

    const payload: PublicWidgetConfig = {
      botId: bot.public_bot_id,
      name: bot.name,
      primaryColor: bot.primary_color,
      welcomeMsg: bot.welcome_msg,
      avatarUrl: bot.avatar_url,
      position: bot.position === "left" ? "left" : "right",
      status: bot.status,
      expired: !availability.available,
      expiredReason: availability.expiredReason,
    };

    const res = NextResponse.json(payload);
    res.headers.set("Cache-Control", "no-store");
    return withCorsHeaders(res, originHeader ? originCheck.matchedOrigin : null);
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
