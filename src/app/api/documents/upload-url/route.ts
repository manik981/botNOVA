import { randomUUID } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { handleUnexpectedRouteError, jsonError, safeFileName } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uploadUrlSchema } from "@/lib/validation/schemas";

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

    const parsed = uploadUrlSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid upload request.",
        400
      );
    }

    const supabase = await createSupabaseServerClient();
    const { data: bot, error: botError } = await supabase
      .from("bots")
      .select("id, owner_id, max_file_bytes, status, expires_at")
      .eq("id", parsed.data.botId)
      .eq("owner_id", auth.user.id)
      .maybeSingle();

    if (botError || !bot) {
      return jsonError("Bot not found.", 404);
    }

    if (bot.status === "suspended" || Date.parse(bot.expires_at) < Date.now()) {
      return jsonError("Cannot upload documents to an expired or suspended bot.", 403);
    }

    const maxAllowedBytes = Math.min(
      Number(bot.max_file_bytes || BOTNOVA_LIMITS.MAX_FILE_BYTES),
      BOTNOVA_LIMITS.MAX_FILE_BYTES
    );
    if (parsed.data.sizeBytes > maxAllowedBytes) {
      return jsonError("File exceeds the 10 MB upload limit.", 400);
    }

    const cleanName = safeFileName(parsed.data.fileName);
    const storagePath = `${auth.user.id}/${bot.id}/${randomUUID()}-${cleanName}`;

    const { data: docRow, error: insertError } = await supabase
      .from("documents")
      .insert({
        bot_id: bot.id,
        file_name: cleanName,
        storage_path: storagePath,
        size_bytes: parsed.data.sizeBytes,
        status: "uploading",
      })
      .select(
        "id, bot_id, file_name, storage_path, size_bytes, page_count, token_count, status, error_msg, created_at"
      )
      .single();

    if (insertError || !docRow) {
      return jsonError("Failed to initialize document record.", 500);
    }

    const admin = createSupabaseAdminClient();
    const { data: signed, error: signError } = await admin.storage
      .from(BOTNOVA_LIMITS.STORAGE_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (signError || !signed) {
      await supabase.from("documents").delete().eq("id", docRow.id);
      return jsonError(
        "Failed to generate upload URL. Ensure private bucket 'botnova-pdfs' exists in Supabase Storage.",
        500
      );
    }

    return NextResponse.json(
      {
        document: docRow,
        signedUrl: signed.signedUrl,
        token: signed.token,
        path: signed.path,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
