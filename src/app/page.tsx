import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { ABSTENTION_MESSAGE } from "@/lib/constants";
import { getDemoBotPublicId, isLiveDemoConfigured } from "@/lib/env";
import { BotNovaLogo, BotNovaMark } from "@/components/brand/BotNovaLogo";
import { LiveDemoSandbox } from "@/components/landing/LiveDemoSandbox";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    step: "1",
    title: "Upload your PDF",
    text: "Pick a public brochure, FAQ, menu, or price list (up to 10 MB and 50 pages). BotNova builds a bot that reads text, tables, and embedded diagrams.",
  },
  {
    step: "2",
    title: "Add your website",
    text: "Type your domain like myclinic.com. Your bot stays locked so it only opens on your own website.",
  },
  {
    step: "3",
    title: "Add your bot in one line",
    text: "Paste the generated code into WordPress, Wix, Shopify, or any site — or send it straight to your developer on WhatsApp.",
  },
];

const SAFETY_POINTS = [
  {
    label: "Only your website",
    detail: "Nobody else can copy your bot onto their domain.",
  },
  {
    label: "No guessing",
    detail: "If the answer is not in your PDF, it says so and asks for a phone or email.",
  },
  {
    label: "Safe on every page",
    detail: "Links and text are cleaned automatically and never break your site style.",
  },
  {
    label: "Clear trial limits",
    detail: "72 hours, 20 messages, and automatic cleanup 48 hours after expiry.",
  },
];

export default function HomePage() {
  const liveBotId = isLiveDemoConfigured() ? getDemoBotPublicId() : null;

  return (
    <div className="min-h-screen bg-white text-[var(--ink)]">
      {/* Simple header */}
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link href="/" className="shrink-0">
            <BotNovaLogo size="md" />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-[var(--ink-muted)] md:flex"
          >
            <a href="#demo" className="transition hover:text-[var(--ink)]">
              Demo
            </a>
            <a href="#how" className="transition hover:text-[var(--ink)]">
              How it works
            </a>
            <a href="#safety" className="transition hover:text-[var(--ink)]">
              Safety
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-warm)] hover:text-[var(--ink)]"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="bn-btn inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white hover:bg-[#262d2e]"
            >
              Try free
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Clean product-first hero */}
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 pb-16 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="bn-enter mb-5 inline-flex items-center gap-3 rounded-2xl bg-[var(--ink)] px-3.5 py-2.5 shadow-sm">
              <BotNovaMark size={38} animated />
              <div className="pr-1 leading-tight">
                <p className="text-xs font-semibold text-white">BotNova Builder</p>
                <p className="text-[11px] text-[#aeb8b8]">
                  Creates custom bots for your business
                </p>
              </div>
            </div>

            <h1 className="bn-enter-delay-1 text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-[var(--ink)] sm:text-[3.25rem]">
              Build custom chatbots from your PDFs.
            </h1>

            <p className="bn-enter-delay-1 mt-4 max-w-lg text-[1.05rem] leading-relaxed text-[var(--ink-muted)]">
              BotNova helps you create your own support bots from brochures,
              FAQs, or price lists. Every bot you build answers only from your
              PDF with page numbers — and asks for email or phone when something
              is missing.
            </p>

            <div className="bn-enter-delay-2 mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="bn-btn bn-btn-shimmer group inline-flex items-center gap-2 rounded-xl bg-[var(--pine)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--pine-hover)]"
              >
                Build your free bot
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <a
                href="#demo"
                className="bn-btn inline-flex items-center gap-2 rounded-xl border border-[var(--line-strong)] bg-white px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-warm)]"
              >
                See a sample bot
              </a>
            </div>

            <p className="mt-6 text-xs text-[var(--ink-muted)]">
              No credit card · 20 free messages · Works on WordPress, Wix,
              Shopify &amp; custom sites
            </p>
          </div>

          {/* Realistic mini website mockup showing the floating widget in context */}
          <div className="bn-enter-delay-3 lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[var(--line-strong)] bg-[var(--surface-warm)] shadow-[0_20px_60px_-24px_rgba(17,21,22,0.18)]">
              {/* Browser top bar */}
              <div className="flex items-center gap-2 border-b border-[var(--line)] bg-white px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#d8dddd]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d8dddd]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#d8dddd]" />
                <span className="ml-2 rounded-md bg-[var(--surface-warm)] px-3 py-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                  yourwebsite.com
                </span>
              </div>

              {/* Chat window preview */}
              <div className="p-4 sm:p-5">
                <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm">
                  <div className="flex items-center gap-2.5 bg-[var(--ink)] px-4 py-3 text-white">
                    <BotNovaMark size={26} />
                    <div className="leading-tight">
                      <p className="text-sm font-semibold">SolarCare Helper</p>
                      <p className="text-[11px] text-[#b4bebe]">
                        Online · Ready to help
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 bg-[#f7f9f9] p-4">
                    <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--pine)] px-3.5 py-2 text-xs font-medium text-white">
                      How much is the yearly maintenance plan?
                    </div>

                    <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-[var(--line)] bg-white px-3.5 py-2.5">
                      <p className="text-xs leading-relaxed text-[var(--ink)]">
                        The yearly plan (SC-AMC-01) is{" "}
                        <strong>Rs. 4,999/year</strong> for systems up to 5 kW.
                        It includes 2 cleaning visits and 48-hour service.
                      </p>
                      <span className="mt-2 inline-block rounded bg-[var(--pine-tint)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--pine)]">
                        solarcare.pdf · Page 1
                      </span>
                    </div>

                    <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--pine)] px-3.5 py-2 text-xs font-medium text-white">
                      Do you ship to London?
                    </div>

                    <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-[#e7d4ad] bg-[var(--amber-tint)] px-3.5 py-2.5">
                      <p className="text-xs leading-relaxed text-[#4f3006]">
                        {ABSTENTION_MESSAGE}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Demo */}
        <section
          id="demo"
          className="scroll-mt-20 border-y border-[var(--line)] bg-[var(--surface-warm)] py-16"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="mb-6 max-w-xl">
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-3xl">
                Try a sample bot built with BotNova
              </h2>
              <p className="mt-2 text-sm text-[var(--ink-muted)]">
                See what your own customers will experience: ask from the sample
                brochure, or ask something outside it.
              </p>
            </div>
            <LiveDemoSandbox liveBotId={liveBotId} />
          </div>
        </section>

        {/* Simple 3 steps */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-3xl">
            How it works
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="bn-card-hover rounded-2xl border border-[var(--line)] bg-[var(--surface-warm)]/60 p-6"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ink)] text-sm font-bold text-white">
                  {item.step}
                </span>
                <h3 className="mt-4 text-base font-semibold text-[var(--ink)]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Simple Safety List */}
        <section
          id="safety"
          className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-16 sm:px-8"
        >
          <div className="rounded-2xl border border-[var(--line)] bg-white p-6 sm:p-8">
            <h2 className="text-xl font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-2xl">
              Built to stay safe and honest
            </h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {SAFETY_POINTS.map((point) => (
                <div key={point.label} className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--pine-tint)] text-[var(--pine)]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--ink)]">
                      {point.label}
                    </h3>
                    <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
                      {point.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Simple closing CTA */}
        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-[var(--ink)] px-6 py-10 text-white sm:flex-row sm:items-center sm:px-10">
            <div className="flex items-center gap-4">
              <BotNovaMark size={48} animated className="hidden shrink-0 sm:block" />
              <div>
                <h2 className="text-2xl font-bold tracking-[-0.02em]">
                  Ready to build your first bot?
                </h2>
                <p className="mt-1 text-sm text-[#bcc5c5]">
                  Free for 72 hours. Build and launch your bot in about two minutes.
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="bn-btn group inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[var(--ink)] hover:bg-[#edf1f1]"
            >
              Create free bot
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--surface-warm)]/60 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 sm:px-8">
          <BotNovaLogo size="sm" />
          <p className="text-xs text-[var(--ink-muted)]">
            Free trial: 1 bot · 10 MB PDF · 50 pages · 20 messages · 72 hours
          </p>
        </div>
      </footer>
    </div>
  );
}
