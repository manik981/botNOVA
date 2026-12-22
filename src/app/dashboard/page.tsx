import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getBotCreationQuota } from "@/lib/bots/creation-quota";
import { getPublicAppUrl } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  BotRow,
  DocumentRow,
  LeadRow,
  UnansweredLogRow,
} from "@/lib/supabase/types";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const auth = await requireUser();
  if (auth.error) {
    redirect("/login?next=/dashboard");
  }

  const supabase = await createSupabaseServerClient();

  const [{ data: botsData }, creationQuota] = await Promise.all([
    supabase
      .from("bots")
      .select(
        "id, public_bot_id, owner_id, name, primary_color, welcome_msg, avatar_url, position, allowed_domains, plan, status, msg_limit, msg_used, max_file_bytes, max_pages, max_tokens_ingested, expires_at, created_at"
      )
      .eq("owner_id", auth.user.id)
      .order("created_at", { ascending: false }),
    getBotCreationQuota(auth.user.id),
  ]);

  const bots = (botsData ?? []).map((b) => ({
    ...b,
    api_key_encrypted: null,
  })) as BotRow[];
  const activeBot = bots[0] ?? null;

  let documents: DocumentRow[] = [];
  let leads: LeadRow[] = [];
  let unansweredLogs: UnansweredLogRow[] = [];

  if (activeBot) {
    const [docsRes, leadsRes, logsRes] = await Promise.all([
      supabase
        .from("documents")
        .select(
          "id, bot_id, file_name, storage_path, size_bytes, page_count, token_count, status, error_msg, created_at"
        )
        .eq("bot_id", activeBot.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("leads")
        .select("id, bot_id, contact, question, created_at")
        .eq("bot_id", activeBot.id)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("unanswered_logs")
        .select("id, bot_id, question, top_similarity, created_at")
        .eq("bot_id", activeBot.id)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

    documents = (docsRes.data ?? []) as DocumentRow[];
    leads = (leadsRes.data ?? []) as LeadRow[];
    unansweredLogs = (logsRes.data ?? []) as UnansweredLogRow[];
  }

  return (
    <DashboardClient
      userEmail={auth.user.email ?? ""}
      initialBot={activeBot}
      initialDocuments={documents}
      initialLeads={leads}
      initialUnansweredLogs={unansweredLogs}
      initialCreationQuota={creationQuota}
      configuredAppUrl={getPublicAppUrl()}
    />
  );
}
