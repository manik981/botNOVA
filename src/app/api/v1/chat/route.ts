import { createHash } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import {
  embedQueryWithGemini,
  formatVectorLiteral,
} from "@/lib/embeddings/gemini";
import {
  getMinSimilarityThreshold,
  getPublicAppUrl,
  getSessionSecret,
} from "@/lib/env";
import { handleUnexpectedRouteError, jsonError, withCorsHeaders } from "@/lib/http";
import { generateGroundedAnswer, LlmError } from "@/lib/llm/chat";
import { runChatPipeline } from "@/lib/rag/pipeline";
import { checkRequestOrigin, getRequestOwnOrigin } from "@/lib/security/domains";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/security/rate-limit";
import { hashClientIp, verifySessionToken } from "@/lib/security/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { HybridChunkMatch } from "@/lib/supabase/types";
import { chatRequestSchema } from "@/lib/validation/schemas";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid JSON body.", 400);
    }

    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid chat request.",
        400
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: bot, error: botError } = await admin
      .from("bots")
      .select("id, public_bot_id, allowed_domains, status, expires_at, msg_used, msg_limit")
      .eq("public_bot_id", parsed.data.botId)
      .maybeSingle();

    if (botError || !bot) {
      return jsonError("Bot not found.", 404);
    }

    // 1. Origin check (allows BotNova own origin for iframe + allowlisted domains)
    const ownOrigins = getRequestOwnOrigin(request.headers, getPublicAppUrl());
    const originCheck = checkRequestOrigin({
      originHeader: request.headers.get("origin"),
      ownOrigins,
      allowedDomains: Array.isArray(bot.allowed_domains) ? bot.allowed_domains : [],
      secFetchSite: request.headers.get("sec-fetch-site"),
      allowMissingWhenNonBrowser: false,
    });

    if (!originCheck.allowed) {
      return jsonError("Origin is not allowed for this bot.", 403);
    }

    // 2. Verify short-lived HMAC session token
    const secret = getSessionSecret();
    const clientIp = getClientIpFromHeaders(request.headers);
    const verified = verifySessionToken({
      token: parsed.data.sessionToken,
      expectedBotId: bot.public_bot_id,
      clientIp,
      secret,
    });

    if (!verified.valid) {
      return jsonError(
        verified.reason === "expired"
          ? "Session expired. Please refresh the chat."
          : "Invalid chat session.",
        401,
        { code: verified.reason }
      );
    }

    // 3. DB-backed atomic rate limits (per IP and per session token)
    const ipHash = hashClientIp(clientIp, secret);
    const sessionHash = createHash("sha256")
      .update(parsed.data.sessionToken)
      .digest("hex")
      .slice(0, 24);

    const [ipLimit, sessionLimit] = await Promise.all([
      checkRateLimit(admin, {
        bucketKey: `chat:ip:${bot.public_bot_id}:${ipHash}`,
        windowSeconds: 60,
        maxRequests: BOTNOVA_LIMITS.RATE_LIMITS.CHAT_PER_MINUTE,
      }),
      checkRateLimit(admin, {
        bucketKey: `chat:sess:${sessionHash}`,
        windowSeconds: 60,
        maxRequests: BOTNOVA_LIMITS.RATE_LIMITS.CHAT_PER_MINUTE,
      }),
    ]);

    if (!ipLimit.allowed || !sessionLimit.allowed) {
      return jsonError(
        "Rate limit exceeded. Please wait a minute before sending another message.",
        429
      );
    }

    // 4. Execute strict RAG pipeline with abstention gate & atomic quota consumption
    const result = await runChatPipeline({
      bot,
      question: parsed.data.message,
      history: parsed.data.history,
      minSimilarityThreshold: getMinSimilarityThreshold(),
      async embedQuery(question) {
        const { embedding } = await embedQueryWithGemini(question);
        return embedding;
      },
      async retrieveChunks({ botId, queryText, queryEmbedding, matchCount }) {
        const { data, error } = await admin.rpc("match_chunks_hybrid", {
          p_bot_id: botId,
          p_query_text: queryText,
          p_query_embedding: formatVectorLiteral(queryEmbedding),
          p_match_count: matchCount,
          p_rrf_k: 60,
        });
        if (error) {
          throw new Error("Hybrid retrieval query failed.");
        }
        return (Array.isArray(data) ? data : []) as HybridChunkMatch[];
      },
      async logUnanswered({ botId, question, topSimilarity }) {
        await admin.from("unanswered_logs").insert({
          bot_id: botId,
          question: question.slice(0, BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS),
          top_similarity: Number.isFinite(topSimilarity) ? topSimilarity : null,
        });
      },
      async consumeMessage(botId) {
        const { data, error } = await admin.rpc("consume_bot_message", {
          p_bot_id: botId,
        });
        if (error) return false;
        return Array.isArray(data) && data.length > 0;
      },
      async refundMessage(botId) {
        try {
          await admin.rpc("refund_bot_message", { p_bot_id: botId });
        } catch {
          // Best-effort refund
        }
      },
      async generateAnswer({ question, history, chunks }) {
        return generateGroundedAnswer({ question, history, chunks });
      },
      async lookupExactCache({ botId, questionNormalized }) {
        const { data, error } = await admin
          .from("bot_qa_cache")
          .select("id, answer")
          .eq("bot_id", botId)
          .eq("question_normalized", questionNormalized)
          .maybeSingle();
        if (error || !data) return null;
        return {
          id: String((data as { id: string }).id),
          answer: String((data as { answer: string }).answer),
        };
      },
      async lookupSemanticCache({ botId, queryEmbedding, minSimilarity }) {
        const { data, error } = await admin.rpc("match_qa_cache", {
          p_bot_id: botId,
          p_query_embedding: formatVectorLiteral(queryEmbedding),
          p_min_similarity: minSimilarity,
        });
        if (error || !Array.isArray(data) || data.length === 0) return null;
        const first = data[0] as { id: string; answer: string };
        return { id: String(first.id), answer: String(first.answer) };
      },
      async recordCacheHit(cacheId) {
        await admin.rpc("increment_qa_cache_hit", { p_cache_id: cacheId });
      },
      async storeCache({
        botId,
        questionRaw,
        questionNormalized,
        questionEmbedding,
        answer,
      }) {
        await admin.from("bot_qa_cache").upsert(
          {
            bot_id: botId,
            question_raw: questionRaw.slice(0, BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS),
            question_normalized: questionNormalized.slice(
              0,
              BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS
            ),
            question_embedding: formatVectorLiteral(questionEmbedding),
            answer: answer.slice(0, 4000),
            last_hit_at: new Date().toISOString(),
          },
          { onConflict: "bot_id,question_normalized" }
        );
      },
    });

    const response = NextResponse.json(result.payload, { status: result.status });
    return withCorsHeaders(response, originCheck.matchedOrigin);
  } catch (err) {
    if (err instanceof LlmError) {
      const status = err.kind === "timeout" ? 504 : err.kind === "config" ? 503 : 502;
      return jsonError(
        "The chat service is temporarily unavailable. Your message quota was not charged.",
        status
      );
    }
    return handleUnexpectedRouteError(err);
  }
}
