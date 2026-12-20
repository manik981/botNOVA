import { randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { BOTNOVA_LIMITS, DEFAULT_WELCOME_MSG } from "@/lib/constants";
import { getMaxBotsPerUser } from "@/lib/env";
import { handleUnexpectedRouteError, jsonError } from "@/lib/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createBotSchema } from "@/lib/validation/schemas";

export async function GET() {
  try {
    const auth = await requireUser();
    if (auth.error) return jsonError("Unauthorized.", 401);

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("bots")
      .select(
        "id, public_bot_id, owner_id, name, primary_color, welcome_msg, avatar_url, position, allowed_domains, plan, status, msg_limit, msg_used, max_file_bytes, max_pages, max_tokens_ingested, expires_at, created_at"
      )
      .eq("owner_id", auth.user.id)
      .order("created_at", { ascending: false });

    if (error) {
      return jsonError("Failed to fetch bots.", 500);
    }

    return NextResponse.json({ bots: data ?? [] });
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (auth.error) return jsonError("Unauthorized.", 401);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body.", 400);
    }

    const parsed = createBotSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid bot settings.",
        400
      );
    }

    const supabase = await createSupabaseServerClient();

    // Enforce MAX_BOTS_PER_USER across all non-deleted free-plan bots owned by this account
    const maxBots = getMaxBotsPerUser();
    const { count, error: countError } = await supabase
      .from("bots")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", auth.user.id)
      .eq("plan", "free");

    if (countError) {
      return jsonError("Failed to check bot quota.", 500);
    }

    if ((count ?? 0) >= maxBots) {
      return jsonError(
        `Free-tier limit reached: maximum ${maxBots} trial bot${maxBots === 1 ? "" : "s"} per account.`,
        403
      );
    }

    const publicBotId = `pub_${randomBytes(12).toString("hex")}`;
    const expiresAt = new Date(
      Date.now() + BOTNOVA_LIMITS.TRIAL_TTL_HOURS * 60 * 60 * 1000
    ).toISOString();

    const { data: created, error: insertError } = await supabase
      .from("bots")
      .insert({
        public_bot_id: publicBotId,
        owner_id: auth.user.id,
        name: parsed.data.name,
        primary_color: parsed.data.primaryColor ?? "#0f5c4d",
        welcome_msg: parsed.data.welcomeMsg ?? DEFAULT_WELCOME_MSG,
        position: parsed.data.position ?? "right",
        plan: "free",
        status: "active",
        msg_limit: BOTNOVA_LIMITS.TRIAL_MSG_LIMIT,
        msg_used: 0,
        max_file_bytes: BOTNOVA_LIMITS.MAX_FILE_BYTES,
        max_pages: BOTNOVA_LIMITS.MAX_PAGES,
        max_tokens_ingested: BOTNOVA_LIMITS.MAX_TOKENS_INGESTED,
        expires_at: expiresAt,
      })
      .select(
        "id, public_bot_id, owner_id, name, primary_color, welcome_msg, avatar_url, position, allowed_domains, plan, status, msg_limit, msg_used, max_file_bytes, max_pages, max_tokens_ingested, expires_at, created_at"
      )
      .single();

    if (insertError || !created) {
      return jsonError("Failed to create bot.", 500);
    }

    return NextResponse.json({ bot: created }, { status: 201 });
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
