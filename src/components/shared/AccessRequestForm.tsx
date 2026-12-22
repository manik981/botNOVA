"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";

interface AccessRequestFormProps {
  botId?: string;
  compact?: boolean;
  tone?: "light" | "dark";
  onSubmitted?: () => void;
}

export function AccessRequestForm({
  botId,
  compact = false,
  tone = "light",
  onSubmitted,
}: AccessRequestFormProps) {
  const isDark = tone === "dark";
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedContact = contact.trim();
    if (trimmedContact.length < 3) {
      setError("Please enter a valid email or WhatsApp number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/access-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botId: botId || undefined,
          contact: trimmedContact,
          note: note.trim() || undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not submit your request. Please try again.");
        return;
      }
      setSubmitted(true);
      onSubmitted?.();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div
        className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
          isDark
            ? "border-[var(--t-accent-border)] bg-[var(--t-accent-tint)] text-[#c8f0eb]"
            : "border-emerald-200 bg-emerald-50 text-emerald-900"
        }`}
      >
        <CheckCircle2
          className={`mt-0.5 h-4 w-4 shrink-0 ${
            isDark ? "text-[var(--t-accent)]" : "text-emerald-600"
          }`}
        />
        <p>
          Request received! Our team will reach out shortly to keep your bot live.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={compact ? "space-y-2.5" : "space-y-3"}>
      <div>
        <label
          htmlFor={`access-contact-${botId ?? "general"}`}
          className={`mb-1 block text-xs font-medium ${
            isDark ? "text-[var(--t-ink-soft)]" : "text-slate-700"
          }`}
        >
          Email or WhatsApp number
        </label>
        <input
          id={`access-contact-${botId ?? "general"}`}
          type="text"
          required
          minLength={3}
          maxLength={200}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="you@company.com or +91 98..."
          className={
            isDark
              ? "bn-input-tech w-full rounded-lg px-3 py-2 text-sm"
              : "w-full rounded-lg border border-[var(--line-strong)] bg-white px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[#8c897f] focus:border-[var(--pine)] focus:outline-none focus:ring-2 focus:ring-[var(--pine)]/15"
          }
        />
      </div>

      <div>
        <label
          htmlFor={`access-note-${botId ?? "general"}`}
          className={`mb-1 block text-xs font-medium ${
            isDark ? "text-[var(--t-ink-soft)]" : "text-[#4a4841]"
          }`}
        >
          Optional note (expected traffic / use case)
        </label>
        <textarea
          id={`access-note-${botId ?? "general"}`}
          rows={compact ? 2 : 3}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Tell us about your website or expected monthly messages..."
          className={
            isDark
              ? "bn-input-tech w-full resize-none rounded-lg px-3 py-2 text-sm"
              : "w-full resize-none rounded-lg border border-[var(--line-strong)] bg-white px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[#8c897f] focus:border-[var(--pine)] focus:outline-none focus:ring-2 focus:ring-[var(--pine)]/15"
          }
        />
      </div>

      {error && (
        <p
          className={`text-xs font-medium ${isDark ? "text-[var(--t-danger)]" : "text-red-600"}`}
          role="alert"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className={`bn-btn bn-btn-shimmer inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${
          isDark
            ? "bg-[var(--t-accent)] text-[var(--t-accent-ink)] hover:bg-[var(--t-accent-hover)]"
            : "bg-slate-900 text-white hover:bg-slate-800"
        }`}
      >
        {submitting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Send className="h-3.5 w-3.5" />
        )}
        {submitting ? "Sending..." : "Keep This Bot Live (Request Access)"}
      </button>
    </form>
  );
}
