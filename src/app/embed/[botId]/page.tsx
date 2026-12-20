import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { EmbedChatClient } from "@/components/embed/EmbedChatClient";
import { PUBLIC_BOT_ID_REGEX } from "@/lib/constants";
import { getSessionSecret } from "@/lib/env";
import { checkBotAvailability } from "@/lib/rag/pipeline";
import { getClientIpFromHeaders } from "@/lib/security/rate-limit";
import { mintSessionToken } from "@/lib/security/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PublicWidgetConfig } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function EmbedBotPage({
  params,
}: {
  params: Promise<{ botId: string }>;
}) {
  const { botId } = await params;
  if (!PUBLIC_BOT_ID_REGEX.test(botId)) {
    notFound();
  }

  interface EmbedBotQueryRow {
    public_bot_id: string;
    name: string;
    primary_color: string;
    welcome_msg: string;
    avatar_url: string | null;
    position: "right" | "left";
    status: "draft" | "active" | "expired" | "suspended";
    expires_at: string;
    msg_used: number;
    msg_limit: number;
  }

  let bot: EmbedBotQueryRow | null = null;
  let initialSessionToken = "";

  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("bots")
      .select(
        "public_bot_id, name, primary_color, welcome_msg, avatar_url, position, status, expires_at, msg_used, msg_limit"
      )
      .eq("public_bot_id", botId)
      .maybeSingle();

    if (error || !data) {
      notFound();
    }
    const row = data as EmbedBotQueryRow;
    bot = row;

    const reqHeaders = await headers();
    const clientIp = getClientIpFromHeaders(reqHeaders);
    const minted = mintSessionToken({
      publicBotId: row.public_bot_id,
      clientIp,
      secret: getSessionSecret(),
    });
    initialSessionToken = minted.token;
  } catch (err) {
    // Re-throw Next.js notFound errors cleanly
    if (
      err &&
      typeof err === "object" &&
      "digest" in err &&
      String((err as { digest?: string }).digest).includes("NOT_FOUND")
    ) {
      throw err;
    }

    return (
      <div className="flex h-dvh flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <h1 className="text-base font-semibold text-slate-900">
          BotNova Setup Incomplete
        </h1>
        <p className="mt-2 max-w-xs text-sm text-slate-600">
          Missing Supabase or session secret environment variables on the server.
        </p>
      </div>
    );
  }

  if (!bot) notFound();

  const availability = checkBotAvailability({
    status: bot.status,
    expires_at: bot.expires_at,
    msg_used: bot.msg_used,
    msg_limit: bot.msg_limit,
  });

  const config: PublicWidgetConfig = {
    botId: bot.public_bot_id,
    name: bot.name,
    primaryColor: bot.primary_color,
    welcomeMsg: bot.welcome_msg,
    avatarUrl: bot.avatar_url,
    position: bot.position === "left" ? "left" : "right",
    status: bot.status,
    expired: !availability.available,
    expiredReason: availability.expiredReason,
  };

  return (
    <EmbedChatClient config={config} initialSessionToken={initialSessionToken} />
  );
}
