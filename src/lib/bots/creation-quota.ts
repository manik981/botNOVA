import "server-only";

import { BOTNOVA_LIMITS } from "@/lib/constants";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { BotCreationQuota } from "@/lib/supabase/types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function getBotCreationWindowCutoffIso(
  nowMs = Date.now(),
  windowDays = BOTNOVA_LIMITS.BOT_CREATION_WINDOW_DAYS
): string {
  return new Date(nowMs - windowDays * DAY_MS).toISOString();
}

export function summarizeCreationQuota(
  createdAts: readonly string[],
  nowMs = Date.now(),
  limit = BOTNOVA_LIMITS.MAX_BOT_CREATIONS_PER_WINDOW,
  windowDays = BOTNOVA_LIMITS.BOT_CREATION_WINDOW_DAYS
): BotCreationQuota {
  const cutoffMs = nowMs - windowDays * DAY_MS;
  const activeTimestamps = createdAts
    .map((iso) => Date.parse(iso))
    .filter((ms) => Number.isFinite(ms) && ms > cutoffMs)
    .sort((a, b) => a - b);

  const used = activeTimestamps.length;
  const remaining = Math.max(0, limit - used);
  const oldestMs = activeTimestamps[0];
  const resetAt =
    typeof oldestMs === "number"
      ? new Date(oldestMs + windowDays * DAY_MS).toISOString()
      : null;

  return {
    used,
    limit,
    remaining,
    windowDays,
    resetAt,
  };
}

function isMissingMigrationError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code ?? "";
  return (
    code === "42P01" ||
    code === "42883" ||
    code === "PGRST202" ||
    code === "PGRST205" ||
    (err.message ?? "").includes("bot_creation_events") ||
    (err.message ?? "").includes("consume_bot_creation_quota")
  );
}

export async function getBotCreationQuota(
  ownerId: string
): Promise<BotCreationQuota> {
  const windowDays = BOTNOVA_LIMITS.BOT_CREATION_WINDOW_DAYS;
  const limit = BOTNOVA_LIMITS.MAX_BOT_CREATIONS_PER_WINDOW;
  const cutoffIso = getBotCreationWindowCutoffIso(Date.now(), windowDays);

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("bot_creation_events")
      .select("created_at")
      .eq("owner_id", ownerId)
      .gt("created_at", cutoffIso)
      .order("created_at", { ascending: true });

    if (error) {
      if (isMissingMigrationError(error)) {
        // Graceful fallback before migration 003 is run
        const { data: fallbackBots } = await admin
          .from("bots")
          .select("created_at")
          .eq("owner_id", ownerId)
          .eq("plan", "free")
          .gt("created_at", cutoffIso);

        return summarizeCreationQuota(
          (fallbackBots ?? []).map((b) => String(b.created_at)),
          Date.now(),
          limit,
          windowDays
        );
      }
      throw new Error(error.message);
    }

    return summarizeCreationQuota(
      (data ?? []).map((row) => String(row.created_at)),
      Date.now(),
      limit,
      windowDays
    );
  } catch {
    return {
      used: 0,
      limit,
      remaining: limit,
      windowDays,
      resetAt: null,
    };
  }
}

export interface ConsumeBotCreationResult {
  allowed: boolean;
  eventId: string | null;
  quota: BotCreationQuota;
}

export async function consumeBotCreationQuota(
  ownerId: string
): Promise<ConsumeBotCreationResult> {
  const windowDays = BOTNOVA_LIMITS.BOT_CREATION_WINDOW_DAYS;
  const limit = BOTNOVA_LIMITS.MAX_BOT_CREATIONS_PER_WINDOW;
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin.rpc("consume_bot_creation_quota", {
    p_owner_id: ownerId,
    p_window_days: windowDays,
    p_max_creations: limit,
  });

  if (error) {
    if (isMissingMigrationError(error)) {
      console.warn(
        "[BotNova] Migration 003 (consume_bot_creation_quota) not applied yet; falling back to active-only limit."
      );
      const quota = await getBotCreationQuota(ownerId);
      return {
        allowed: quota.remaining > 0,
        eventId: null,
        quota,
      };
    }
    throw new Error(`Bot creation quota check failed: ${error.message}`);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    throw new Error("Empty response from consume_bot_creation_quota RPC.");
  }

  const used = Number(row.used ?? 0);
  const quotaLimit = Number(row.quota_limit ?? limit);
  const remaining = Math.max(0, Number(row.remaining ?? quotaLimit - used));
  const resetAt =
    typeof row.reset_at === "string" && row.reset_at.length > 0
      ? row.reset_at
      : null;

  return {
    allowed: Boolean(row.allowed),
    eventId: typeof row.event_id === "string" ? row.event_id : null,
    quota: {
      used,
      limit: quotaLimit,
      remaining,
      windowDays,
      resetAt,
    },
  };
}

export async function linkBotCreationEvent(
  eventId: string | null,
  botId: string
): Promise<void> {
  if (!eventId) return;
  try {
    const admin = createSupabaseAdminClient();
    await admin
      .from("bot_creation_events")
      .update({ bot_id: botId })
      .eq("id", eventId);
  } catch {
    // Non-fatal: event is already counted under owner_id
  }
}

export async function refundBotCreationEvent(
  eventId: string | null
): Promise<void> {
  if (!eventId) return;
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("bot_creation_events").delete().eq("id", eventId);
  } catch {
    // Best-effort rollback if bots insert failed
  }
}
