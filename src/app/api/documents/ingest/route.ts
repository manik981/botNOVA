import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { runDocumentIngestion } from "@/lib/documents/ingest-service";
import {
  embedTextsWithGemini,
  formatVectorLiteral,
} from "@/lib/embeddings/gemini";
import { handleUnexpectedRouteError, jsonError } from "@/lib/http";
import { extractAndDescribePdfImages } from "@/lib/pdf/images";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ingestDocumentSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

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

    const parsed = ingestDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError("Invalid document ID.", 400);
    }

    const supabase = await createSupabaseServerClient();
    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select(
        "id, bot_id, storage_path, status, bots!inner(id, owner_id, max_file_bytes, max_pages, max_tokens_ingested, status, expires_at)"
      )
      .eq("id", parsed.data.documentId)
      .maybeSingle();

    if (docError || !doc) {
      return jsonError("Document not found.", 404);
    }

    const botRelation = doc.bots as unknown as {
      id: string;
      owner_id: string;
      max_file_bytes: number;
      max_pages: number;
      max_tokens_ingested: number;
      status: string;
      expires_at: string;
    };

    if (!botRelation || botRelation.owner_id !== auth.user.id) {
      return jsonError("Forbidden.", 403);
    }

    if (botRelation.status === "suspended" || Date.parse(botRelation.expires_at) < Date.now()) {
      return jsonError("Cannot ingest documents on an expired or suspended bot.", 403);
    }

    if (doc.status === "processing") {
      return jsonError("Document is already being processed.", 409);
    }

    const admin = createSupabaseAdminClient();

    const result = await runDocumentIngestion(
      {
        documentId: doc.id,
        botId: doc.bot_id,
        storagePath: doc.storage_path,
        maxFileBytes: Number(botRelation.max_file_bytes || BOTNOVA_LIMITS.MAX_FILE_BYTES),
        maxPages: Number(botRelation.max_pages || BOTNOVA_LIMITS.MAX_PAGES),
        maxTokensIngested: Number(
          botRelation.max_tokens_ingested || BOTNOVA_LIMITS.MAX_TOKENS_INGESTED
        ),
      },
      {
        async getExistingTokensForBot(botId, excludeDocumentId) {
          const { data: rows, error } = await admin
            .from("documents")
            .select("token_count")
            .eq("bot_id", botId)
            .eq("status", "ready")
            .neq("id", excludeDocumentId);
          if (error || !rows) return 0;
          return rows.reduce(
            (sum, row) => sum + Number((row as { token_count: number | null }).token_count ?? 0),
            0
          );
        },
        async getExistingBytesForBot(botId, excludeDocumentId) {
          const { data: rows, error } = await admin
            .from("documents")
            .select("size_bytes")
            .eq("bot_id", botId)
            .neq("status", "failed")
            .neq("id", excludeDocumentId);
          if (error || !rows) return 0;
          return rows.reduce(
            (sum, row) => sum + Number((row as { size_bytes: number | null }).size_bytes ?? 0),
            0
          );
        },
        async clearBotQaCache(botId) {
          await admin.from("bot_qa_cache").delete().eq("bot_id", botId);
        },
        async markProcessing(documentId) {
          await admin
            .from("documents")
            .update({ status: "processing", error_msg: null })
            .eq("id", documentId);
        },
        async downloadPdfBytes(storagePath) {
          const { data: blob, error } = await admin.storage
            .from(BOTNOVA_LIMITS.STORAGE_BUCKET)
            .download(storagePath);
          if (error || !blob) {
            throw new Error("Could not download uploaded PDF from private storage.");
          }
          const arrayBuffer = await blob.arrayBuffer();
          return new Uint8Array(arrayBuffer);
        },
        async describePdfImages(bytes) {
          return extractAndDescribePdfImages(bytes, {
            maxImages: BOTNOVA_LIMITS.MAX_PDF_IMAGES,
          });
        },
        async embedChunks(contents) {
          return embedTextsWithGemini(contents, {
            taskType: "RETRIEVAL_DOCUMENT",
            batchSize: BOTNOVA_LIMITS.EMBEDDING_BATCH_SIZE,
          });
        },
        async insertChunks(rows) {
          // Insert in batches of 50 to keep Postgres payload sizes modest
          for (let i = 0; i < rows.length; i += 50) {
            const batch = rows.slice(i, i + 50).map((row) => ({
              bot_id: row.botId,
              document_id: row.documentId,
              content: row.chunk.content,
              page_number: row.chunk.pageNumber,
              chunk_index: row.chunk.chunkIndex,
              embedding_model: row.embeddingModel,
              embedding: formatVectorLiteral(row.embedding),
            }));
            const { error } = await admin.from("document_chunks").insert(batch);
            if (error) {
              throw new Error("Failed to store document embeddings.");
            }
          }
        },
        async deleteChunksForDocument(documentId) {
          await admin.from("document_chunks").delete().eq("document_id", documentId);
        },
        async markReady(documentId, pageCount, tokenCount) {
          await admin
            .from("documents")
            .update({
              status: "ready",
              page_count: pageCount,
              token_count: tokenCount,
              error_msg: null,
            })
            .eq("id", documentId);
        },
        async markFailed(documentId, errorMessage) {
          await admin
            .from("documents")
            .update({
              status: "failed",
              error_msg: errorMessage,
            })
            .eq("id", documentId);
        },
      }
    );

    if (!result.ok) {
      return jsonError(result.error ?? "Ingestion failed.", result.statusCode);
    }

    return NextResponse.json({
      ok: true,
      documentId: doc.id,
      pageCount: result.pageCount,
      tokenCount: result.tokenCount,
      chunkCount: result.chunkCount,
      imageCount: result.imageCount ?? 0,
    });
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
