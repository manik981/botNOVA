import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Code2,
  FileUp,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { getDemoBotPublicId, isLiveDemoConfigured } from "@/lib/env";
import { LiveDemoSandbox } from "@/components/landing/LiveDemoSandbox";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const liveBotId = isLiveDemoConfigured() ? getDemoBotPublicId() : null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Bot className="h-5 w-5" />
            </span>
            <span className="text-lg tracking-tight">BotNova</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Launch Free Trial
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <Sparkles className="h-3.5 w-3.5" />
            V1 Free Trial · 72 Hours · 100 Messages · Zero Credit Card
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Document-only AI chatbots that refuse to hallucinate.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">
            Upload your public brochure or FAQ PDF. BotNova answers strictly from
            your pages with clickable citations, captures leads when a question
            isn&apos;t covered, and embeds on any site with one safe{" "}
            <code className="rounded bg-slate-200/70 px-1.5 py-0.5 text-sm font-medium text-slate-800">
              &lt;script&gt;
            </code>{" "}
            tag.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              Create Your Free Trial Bot
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#demo"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Try the Sandbox
            </a>
          </div>
        </section>

        {/* Interactive Demo Sandbox */}
        <section id="demo" className="mt-14 scroll-mt-24">
          <LiveDemoSandbox liveBotId={liveBotId} />
        </section>

        {/* How It Works */}
        <section className="mt-20">
          <h2 className="text-center text-2xl font-bold tracking-tight text-slate-900">
            How BotNova works in 3 steps
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {[
              {
                icon: FileUp,
                step: "1. Upload PDF",
                desc: "Direct-to-Storage signed upload for public PDFs up to 10 MB and 50 pages. Automatic page-preserving, table-aware chunking.",
              },
              {
                icon: ShieldCheck,
                step: "2. Strict Hybrid RAG",
                desc: "Combines pgvector cosine similarity with PostgreSQL 'simple' full-text search so Hinglish words, SKUs, and error codes hit every time.",
              },
              {
                icon: Code2,
                step: "3. Paste 1-Line Embed",
                desc: "Allowlist your website origin and copy a Shadow DOM floating widget script that lazy-loads securely with zero CSS conflicts.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <item.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {item.step}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Security Pillars */}
        <section className="mt-20 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Built with layered security from day one
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Lock,
                title: "CSP frame-ancestors",
                desc: "External framing blocked by default until you explicitly allowlist your domain.",
              },
              {
                icon: ShieldCheck,
                title: "HMAC Session Tokens",
                desc: "15-minute signed tokens bound to bot ID and hashed IP, verified timing-safely.",
              },
              {
                icon: UserCheck,
                title: "Deterministic Refusal",
                desc: "Low-similarity queries skip the LLM completely, log to Unanswered Logs, and capture leads.",
              },
              {
                icon: Code2,
                title: "XSS-Safe Shadow DOM",
                desc: "Zero innerHTML in widget.js, sanitized Markdown, and atomic DB-backed rate limits.",
              },
            ].map((pillar) => (
              <div key={pillar.title} className="space-y-2">
                <pillar.icon className="h-5 w-5 text-blue-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  {pillar.title}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  {pillar.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6">
          <span>BotNova V1 — Strict Document-Only Chatbot Factory</span>
          <span>Free trial: 1 bot · 10 MB PDF · 50 pages · 100 messages · 72 hours</span>
        </div>
      </footer>
    </div>
  );
}
