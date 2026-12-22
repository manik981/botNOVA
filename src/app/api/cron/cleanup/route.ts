import { NextResponse, type NextRequest } from "next/server";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import { getBotCreationWindowCutoffIso } from "@/lib/bots/creation-quota";
import { getCronSecret } from "@/lib/env";
import { handleUnexpectedRouteError, jsonError } from "@/lib/http";
import { extractBearerSecretValid } from "@/lib/security/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    let cronSecret: string;
    try {
      cronSecret = getCronSecret();
    } catch {
      return jsonError("Cron secret is not configured.", 503);
    }

    const authHeader = request.headers.get("authorization");
    if (!extractBearerSecretValid(authHeader, cronSecret)) {
      return jsonError("Unauthorized.", 401);
    }

    const admin = createSupabaseAdminClient();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiredCutoffIso = new Date(
      now - BOTNOVA_LIMITS.CLEANUP_AFTER_HOURS * 60 * 60 * 1000
    ).toISOString();
    const abandonedUploadCutoffIso = new Date(
      now - BOTNOVA_LIMITS.ABANDONED_UPLOAD_HOURS * 60 * 60 * 1000
    ).toISOString();
    const staleRateLimitCutoffIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const creationQuotaCutoffIso = getBotCreationWindowCutoffIso(now);

    // 1. Mark active free bots past expires_at as expired
    await admin
      .from("bots")
      .update({ status: "expired" })
      .eq("plan", "free")
      .eq("status", "active")
      .lt("expires_at", nowIso);

    // 2. Delete Storage PDFs & document_chunks for free bots expired > 48h ago
    const { data: expiredBots } = await admin
      .from("bots")
      .select("id")
      .eq("plan", "free")
      .lt("expires_at", expiredCutoffIso);

    let deletedExpiredFiles = 0;
    let deletedExpiredChunks = 0;

    if (expiredBots && expiredBots.length > 0) {
      const botIds = expiredBots.map((b) => b.id);

      const { data: expiredDocs } = await admin
        .from("documents")
        .select("id, storage_path")
        .in("bot_id", botIds);

      if (expiredDocs && expiredDocs.length > 0) {
        const paths = expiredDocs
          .map((d) => d.storage_path)
          .filter((p): p is string => typeof p === "string" && p.length > 0);
        if (paths.length > 0) {
          await admin.storage.from(BOTNOVA_LIMITS.STORAGE_BUCKET).remove(paths);
          deletedExpiredFiles = paths.length;
        }
      }

      const { count: chunkCount } = await admin
        .from("document_chunks")
        .delete({ count: "exact" })
        .in("bot_id", botIds);
      deletedExpiredChunks = chunkCount ?? 0;

      await admin
        .from("bot_qa_cache")
        .delete()
        .in("bot_id", botIds);

      await admin
        .from("documents")
        .delete()
        .in("bot_id", botIds);
    }

    // 3. Clean up abandoned 'uploading' documents older than 24h
    const { data: abandonedDocs } = await admin
      .from("documents")
      .select("id, storage_path")
      .eq("status", "uploading")
      .lt("created_at", abandonedUploadCutoffIso);

    let deletedAbandonedDocs = 0;
    if (abandonedDocs && abandonedDocs.length > 0) {
      const paths = abandonedDocs
        .map((d) => d.storage_path)
        .filter((p): p is string => typeof p === "string" && p.length > 0);
      if (paths.length > 0) {
        await admin.storage.from(BOTNOVA_LIMITS.STORAGE_BUCKET).remove(paths);
      }
      const ids = abandonedDocs.map((d) => d.id);
      const { count } = await admin
        .from("documents")
        .delete({ count: "exact" })
        .in("id", ids);
      deletedAbandonedDocs = count ?? 0;
    }

    // 4. Clean up stale rate_limit_buckets older than 24h
    const { count: deletedRateLimits } = await admin
      .from("rate_limit_buckets")
      .delete({ count: "exact" })
      .lt("window_start", staleRateLimitCutoffIso);

    // 5. Clean up expired bot creation events older than the 29-day rolling window
    let deletedCreationEvents = 0;
    const { count: prunedCreationEvents, error: pruneErr } = await admin
      .from("bot_creation_events")
      .delete({ count: "exact" })
      .lte("created_at", creationQuotaCutoffIso);
    if (!pruneErr) {
      deletedCreationEvents = prunedCreationEvents ?? 0;
    }

    return NextResponse.json({
      ok: true,
      ranAt: nowIso,
      deletedExpiredFiles,
      deletedExpiredChunks,
      deletedAbandonedDocs,
      deletedRateLimits: deletedRateLimits ?? 0,
      deletedCreationEvents,
    });
  } catch (err) {
    return handleUnexpectedRouteError(err);
  }
}
