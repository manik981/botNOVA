import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { getBotCreationQuota } from "@/lib/bots/creation-quota";
import { handleUnexpectedRouteError, jsonError } from "@/lib/http";
import { validateAllowedDomainsStrict } from "@/lib/security/domains";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateBotSchema, uuidSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser();
    if (auth.error) return jsonError("Unauthorized.", 401);

    const { id } = await context.params;
    const idParsed = uuidSchema.safeParse(id);
    if (!idParsed.success) {
      return jsonError("Invalid bot ID.", 400);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body.", 400);
    }

    const parsed = updateBotSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid update payload.",
        400
      );
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.primaryColor !== undefined) {
      updates.primary_color = parsed.data.primaryColor;
    }
    if (parsed.data.welcomeMsg !== undefined) {
      updates.welcome_msg = parsed.data.welcomeMsg;
    }
    if (parsed.data.avatarUrl !== undefined) {
      updates.avatar_url = parsed.data.avatarUrl;
    }
    if (parsed.data.position !== undefined) {
      updates.position = parsed.data.position;
    }
    if (parsed.data.allowedDomains !== undefined) {
      const checked = validateAllowedDomainsStrict(parsed.data.allowedDomains);
      if (checked.invalid.length > 0) {
        return jsonError(
          `Invalid allowed domain(s): ${checked.invalid.join(", ")}. Use valid http(s) origins without wildcards.`,
          400
        );
      }
      updates.allowed_domains = checked.valid;
    }

    if (Object.keys(updates).length === 0) {
      return jsonError("No valid fields provided to update.", 400);
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("bots")
      .update(updates)
      .eq("id", idParsed.data)
      .eq("owner_id", auth.user.id)
      .select(
        "id, public_bot_id, owner_id, name, primary_color, welcome_msg, avatar_url, position, allowed_domains, plan, status, msg_limit, msg_used, max_file_bytes, max_pages, max_tokens_ingested, expires_at, created_at"
      )
      .maybeSingle();

    if (error) {
      return jsonError("Failed to update bot.", 500);
    }
    if (!data) {
      return jsonError("Bot not found.", 404);
    }

    return NextResponse.json({ bot: data });
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser();
    if (auth.error) return jsonError("Unauthorized.", 401);

    const { id } = await context.params;
    const idParsed = uuidSchema.safeParse(id);
    if (!idParsed.success) {
      return jsonError("Invalid bot ID.", 400);
    }

    const supabase = await createSupabaseServerClient();
    const { data: bot, error: fetchError } = await supabase
      .from("bots")
      .select("id, owner_id")
      .eq("id", idParsed.data)
      .eq("owner_id", auth.user.id)
      .maybeSingle();

    if (fetchError) {
      return jsonError("Failed to verify bot ownership.", 500);
    }
    if (!bot) {
      return jsonError("Bot not found.", 404);
    }

    const admin = createSupabaseAdminClient();

    // 1. Delete all uploaded PDFs from private Storage bucket
    const { data: docs } = await admin
      .from("documents")
      .select("storage_path")
      .eq("bot_id", bot.id);

    if (docs && docs.length > 0) {
      const paths = docs
        .map((d) => (d as { storage_path?: unknown }).storage_path)
        .filter((p): p is string => typeof p === "string" && p.length > 0);
      for (let i = 0; i < paths.length; i += 100) {
        await admin.storage
          .from(BOTNOVA_LIMITS.STORAGE_BUCKET)
          .remove(paths.slice(i, i + 100));
      }
    }

    // 2. Wipe all dependent rows explicitly before deleting the bot
    await Promise.all([
      admin.from("document_chunks").delete().eq("bot_id", bot.id),
      admin.from("bot_qa_cache").delete().eq("bot_id", bot.id),
      admin.from("leads").delete().eq("bot_id", bot.id),
      admin.from("unanswered_logs").delete().eq("bot_id", bot.id),
      admin.from("access_requests").delete().eq("bot_id", bot.id),
    ]);
    await admin.from("documents").delete().eq("bot_id", bot.id);

    // 3. Delete the bot row itself (double-guarded by owner_id)
    const { error: deleteError } = await admin
      .from("bots")
      .delete()
      .eq("id", bot.id)
      .eq("owner_id", auth.user.id);

    if (deleteError) {
      return jsonError("Failed to delete bot.", 500);
    }

    // bot_creation_events intentionally survives deletion (bot_id -> null)
    const creationQuota = await getBotCreationQuota(auth.user.id);

    return NextResponse.json({ deleted: true, id: bot.id, creationQuota });
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
