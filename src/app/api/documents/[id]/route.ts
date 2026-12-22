import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { handleUnexpectedRouteError, jsonError } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/schemas";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser();
    if (auth.error) return jsonError("Unauthorized.", 401);

    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return jsonError("Invalid document ID.", 400);
    }

    const supabase = await createSupabaseServerClient();
    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select("id, bot_id, storage_path, bots!inner(owner_id)")
      .eq("id", parsedId.data)
      .maybeSingle();

    if (docError || !doc) {
      return jsonError("Document not found.", 404);
    }

    const ownerRel = doc.bots as unknown as { owner_id: string };
    if (!ownerRel || ownerRel.owner_id !== auth.user.id) {
      return jsonError("Forbidden.", 403);
    }

    const admin = createSupabaseAdminClient();

    // Remove private storage file first (best effort if already deleted)
    await admin.storage
      .from(BOTNOVA_LIMITS.STORAGE_BUCKET)
      .remove([doc.storage_path]);

    // Delete chunks explicitly, clear stale Q&A cache, then delete document row
    await admin.from("document_chunks").delete().eq("document_id", doc.id);
    await admin.from("bot_qa_cache").delete().eq("bot_id", doc.bot_id);
    const { error: delError } = await admin
      .from("documents")
      .delete()
      .eq("id", doc.id);

    if (delError) {
      return jsonError("Failed to delete document record.", 500);
    }

    return NextResponse.json({ deleted: true, id: doc.id });
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
