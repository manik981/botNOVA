import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { handleUnexpectedRouteError, jsonError } from "@/lib/http";
import { validateAllowedDomainsStrict } from "@/lib/security/domains";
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
