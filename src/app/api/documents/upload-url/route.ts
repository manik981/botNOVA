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

    // Enforce cumulative limits across ALL active/non-failed PDFs for this bot
    const { data: existingDocs, error: existingError } = await supabase
      .from("documents")
      .select("id, size_bytes, status")
      .eq("bot_id", bot.id)
      .neq("status", "failed");

    if (existingError) {
      return jsonError("Failed to check existing documents.", 500);
    }

    const activeDocs = existingDocs ?? [];
    if (activeDocs.length >= BOTNOVA_LIMITS.MAX_DOCS_PER_BOT) {
      return jsonError(
        `You can upload up to ${BOTNOVA_LIMITS.MAX_DOCS_PER_BOT} PDF files per bot. Delete an existing PDF to replace it.`,
        400
      );
    }

    const existingBytes = activeDocs.reduce(
      (sum, row) => sum + Number((row as { size_bytes?: unknown }).size_bytes ?? 0),
      0
    );
    if (existingBytes + parsed.data.sizeBytes > maxAllowedBytes) {
      const remainingMb = Math.max(
        0,
        (maxAllowedBytes - existingBytes) / (1024 * 1024)
      ).toFixed(2);
      return jsonError(
        `Total PDF size limit is 10 MB across all files (${remainingMb} MB remaining).`,
        400
      );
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
