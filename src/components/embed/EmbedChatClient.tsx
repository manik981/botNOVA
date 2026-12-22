"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Send,
  X,
} from "lucide-react";
import { BotNovaMark } from "@/components/brand/BotNovaLogo";
import { BOTNOVA_LIMITS } from "@/lib/constants";
import type {
  ChatResponsePayload,
  Citation,
  PublicWidgetConfig,
} from "@/lib/supabase/types";
import { SafeMarkdown } from "@/components/chat/SafeMarkdown";
import { AccessRequestForm } from "@/components/shared/AccessRequestForm";

interface EmbedChatClientProps {
  config: PublicWidgetConfig;
  initialSessionToken: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  showLeadCapture?: boolean;
  questionForLead?: string;
  leadSubmitted?: boolean;
}

export function EmbedChatClient({
  config,
  initialSessionToken,
}: EmbedChatClientProps) {
  const [sessionToken, setSessionToken] = useState(initialSessionToken);
  const [expired, setExpired] = useState(config.expired);
  const [expiredReason, setExpiredReason] = useState(config.expiredReason);
  const [showAccessForm, setShowAccessForm] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: config.welcomeMsg,
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leadInputs, setLeadInputs] = useState<Record<string, string>>({});
  const [leadBusyId, setLeadBusyId] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  function handleClose() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "BOTNOVA_CLOSE" }, "*");
    }
  }

  async function refreshSessionToken(): Promise<string | null> {
    try {
      const res = await fetch("/api/v1/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botId: config.botId }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { sessionToken?: string };
      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
        return data.sessionToken;
      }
      return null;
    } catch {
      return null;
    }
  }

  async function sendChatRequest(
    messageText: string,
    token: string,
    historyTurns: Array<{ role: "user" | "assistant"; content: string }>
  ): Promise<{ res: Response; json: ChatResponsePayload & { error?: string; code?: string } }> {
    const res = await fetch("/api/v1/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        botId: config.botId,
        sessionToken: token,
        message: messageText,
        history: historyTurns,
      }),
    });
    const json = (await res.json()) as ChatResponsePayload & {
      error?: string;
      code?: string;
    };
    return { res, json };
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending || expired) return;

    const trimmed = input.trim();
    if (!trimmed) return;
    if (trimmed.length > BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS) {
      setError(`Please keep your message under ${BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS} characters.`);
      return;
    }

    setError(null);
    setSending(true);
    setInput("");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const historyTurns = messages
      .filter((m) => m.id !== "welcome")
      .slice(-BOTNOVA_LIMITS.CHAT_MAX_HISTORY_TURNS * 2)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(
          0,
          m.role === "assistant" ? 2000 : BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS
        ),
      }));

    setMessages((prev) => [...prev, userMsg]);

    try {
      let currentToken = sessionToken;
      let { res, json } = await sendChatRequest(trimmed, currentToken, historyTurns);

      // Transparently refresh HMAC session token once if expired
      if (res.status === 401 && json.code === "expired") {
        const refreshed = await refreshSessionToken();
        if (refreshed) {
          currentToken = refreshed;
          ({ res, json } = await sendChatRequest(trimmed, currentToken, historyTurns));
        }
      }

      if (!res.ok) {
        setError(json.error ?? "Could not send message. Please try again.");
        return;
      }

      if (json.expired) {
        setExpired(true);
        setExpiredReason(json.expiredReason ?? "time");
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: json.message,
          citations: json.citations,
          showLeadCapture: json.showLeadCapture,
          questionForLead: trimmed,
        },
      ]);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  async function handleLeadSubmit(messageId: string, question?: string) {
    const contact = (leadInputs[messageId] ?? "").trim();
    if (contact.length < 3) {
      setError("Please enter a valid email or phone number.");
      return;
    }

    setLeadBusyId(messageId);
    setError(null);
    try {
      let token = sessionToken;
      let res = await fetch("/api/v1/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botId: config.botId,
          sessionToken: token,
          contact,
          question,
        }),
      });

      if (res.status === 401) {
        const refreshed = await refreshSessionToken();
        if (refreshed) {
          token = refreshed;
          res = await fetch("/api/v1/lead", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              botId: config.botId,
              sessionToken: token,
              contact,
              question,
            }),
          });
        }
      }

      if (!res.ok) {
        const errJson = (await res.json()) as { error?: string };
        setError(errJson.error ?? "Could not save your contact details.");
        return;
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, leadSubmitted: true } : m))
      );
      setLeadInputs((prev) => ({ ...prev, [messageId]: "" }));
    } catch {
      setError("Network error while sending contact details.");
    } finally {
      setLeadBusyId(null);
    }
  }

  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(config.primaryColor)
    ? config.primaryColor
    : "#0f5c4d";

  return (
    <div className="flex h-dvh w-full flex-col bg-white text-slate-900">
      {/* Header */}
      <header
        className="flex shrink-0 items-center justify-between gap-2 px-4 py-3 text-white shadow-sm"
        style={{ backgroundColor: safeAccent }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {config.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={config.avatarUrl}
              alt={config.name}
              className="h-8 w-8 shrink-0 rounded-full border border-white/30 bg-white object-cover"
            />
          ) : (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15">
              <BotNovaMark size={24} />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold leading-tight">
              {config.name}
            </h1>
            <p className="text-[11px] text-white/85">Online · Ready to help</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close chat"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Expired / Quota State */}
      {expired ? (
        <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-6 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertTriangle className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            {expiredReason === "quota"
              ? "Message quota reached"
              : expiredReason === "suspended"
                ? "Bot temporarily unavailable"
                : "72-hour free trial expired"}
          </h2>
          <p className="mt-1.5 max-w-xs text-sm text-slate-600">
            {expiredReason === "quota"
              ? "This trial bot has reached its 20-message limit. Replies are paused."
              : expiredReason === "suspended"
                ? "This assistant is currently paused by the owner."
                : "This free-tier trial bot has expired. Request access below to keep it live."}
          </p>

          {expiredReason !== "suspended" && (
            <div className="mt-5 w-full max-w-xs text-left">
              {showAccessForm ? (
                <AccessRequestForm botId={config.botId} compact />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAccessForm(true)}
                  className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
                >
                  Request Access
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`bn-msg-in max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                    msg.role === "user"
                      ? "text-sm text-white"
                      : "border border-slate-200 bg-white text-slate-900"
                  }`}
                  style={msg.role === "user" ? { backgroundColor: safeAccent } : undefined}
                >
                  {msg.role === "user" ? (
                    <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                  ) : (
                    <SafeMarkdown content={msg.content} />
                  )}

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {msg.citations.map((c) => (
                          <span
                          key={`${c.documentId}-${c.pageNumber ?? "na"}`}
                          className="inline-flex items-center gap-1 rounded border border-[#b9dad2] bg-[#e8f3f0] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0f5c4d]"
                        >
                          <FileText className="h-3 w-3 shrink-0" />
                          <span className="max-w-[160px] truncate">{c.fileName}</span>
                          {c.pageNumber ? ` · Page ${c.pageNumber}` : ""}
                        </span>
                      ))}
                    </div>
                  )}

                  {msg.showLeadCapture && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5">
                      {msg.leadSubmitted ? (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Thanks! The team will reply to you soon.</span>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input
                            type="text"
                            maxLength={200}
                            value={leadInputs[msg.id] ?? ""}
                            onChange={(e) =>
                              setLeadInputs((prev) => ({
                                ...prev,
                                [msg.id]: e.target.value,
                              }))
                            }
                            placeholder="Email or phone number..."
                            aria-label="Email or phone number"
                            className="w-full rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={leadBusyId === msg.id}
                            onClick={() => handleLeadSubmit(msg.id, msg.questionForLead)}
                            className="w-full rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
                          >
                            {leadBusyId === msg.id ? "Sending..." : "Submit Contact"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="bn-msg-in flex justify-start">
                <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                  <span className="bn-typing-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span>Thinking...</span>
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {error && (
            <div
              role="alert"
              className="border-t border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={BOTNOVA_LIMITS.CHAT_MAX_INPUT_CHARS}
              placeholder="Ask a question..."
              aria-label="Chat message"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="bn-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white disabled:cursor-not-allowed disabled:opacity-50"
              style={{ backgroundColor: safeAccent }}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </>
      )}

      <footer className="shrink-0 border-t border-[var(--line)] bg-white px-3 py-1.5 text-center text-[10px] text-[var(--ink-muted)]">
        Built with <span className="font-semibold text-[var(--ink)]">BotNova</span>
      </footer>
    </div>
  );
}
