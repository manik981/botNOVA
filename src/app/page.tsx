import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Code2,
  Cpu,
  Lock,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import { ABSTENTION_MESSAGE } from "@/lib/constants";
import { getDemoBotPublicId, getPublicAppUrl, isLiveDemoConfigured } from "@/lib/env";
import { BotNovaLogo, BotNovaMark } from "@/components/brand/BotNovaLogo";
import { LiveDemoSandbox } from "@/components/landing/LiveDemoSandbox";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    step: "01",
    tag: "UPLOAD",
    title: "Upload your PDF",
    text: "Drop up to 2 public PDFs (10 MB total, up to 50 pages). BotNova indexes text, tables, and embedded diagrams automatically.",
  },
  {
    step: "02",
    tag: "LOCK",
    title: "Add your website",
    text: "Enter a domain like myclinic.com. Your bot locks to your allowlisted origin so nobody else can embed it.",
  },
  {
    step: "03",
    tag: "EMBED",
    title: "Add it in one line",
    text: "Paste the generated script into WordPress, Wix, Shopify, or any site — or forward it straight to your developer on WhatsApp.",
  },
];

const SAFETY_POINTS = [
  {
    icon: Lock,
    label: "Origin-locked framing",
    tag: "CSP",
    detail: "Only your allowlisted domains can load your bot inside a browser.",
  },
  {
    icon: ShieldCheck,
    label: "No guessing",
    tag: "STRICT",
    detail: "When an answer is missing from your files, the bot stops and asks for a phone or email.",
  },
  {
    icon: Cpu,
    label: "Isolated Shadow DOM",
    tag: "SAFE UI",
    detail: "Lazy-loads on first click, cleans links and text, and never clashes with your site CSS.",
  },
  {
    icon: Zap,
    label: "Built-in trial limits",
    tag: "72H TTL",
    detail: "20 free messages, Q&A speed cache, and auto-cleanup 48 hours after expiry.",
  },
];

const HERO_SPECS = [
  { label: "Limit", value: "2 PDFs · 10 MB" },
  { label: "Search", value: "768d Hybrid" },
  { label: "Embed", value: "Shadow DOM" },
  { label: "Trial", value: "72h · 20 msgs" },
];

const PLATFORM_SNIPPETS = [
  {
    platform: "Plain HTML",
    hint: "Paste before </body> in every .html page (or your shared footer template).",
  },
  {
    platform: "WordPress",
    hint: "Use WPCode (free plugin) → Header & Footer → Footer, or Theme File Editor → footer.php.",
  },
  {
    platform: "Shopify",
    hint: "Online Store → Themes → Edit code → layout/theme.liquid (right above </body>).",
  },
  {
    platform: "Wix",
    hint: "Dashboard → Settings → Custom Code → + Add Custom Code → Body - end → All pages.",
  },
  {
    platform: "Squarespace",
    hint: "Website → Pages → Website Tools → Code Injection → Footer.",
  },
  {
    platform: "Webflow",
    hint: "Site settings → Custom code → Footer code.",
  },
  {
    platform: "Next.js / React",
    hint: 'Add <Script src="..." data-bot-id="..." strategy="afterInteractive" /> in your root layout (or index.html before </body> for Vite/CRA).',
  },
];

const SIMPLE_FAQS = [
  {
    q: "Will the script slow down my website or break my design?",
    a: "No. The widget loads asynchronously inside an isolated Shadow DOM, so it never clashes with your site CSS, and the chat iframe only loads when a visitor clicks the bubble.",
  },
  {
    q: "Do I need to re-paste the script when I update my bot?",
    a: "No. Changes to your bot name, primary color, welcome message, or corner position update automatically from your BotNova dashboard.",
  },
  {
    q: "My chat bubble is not showing up — what should I check?",
    a: "Check three things: (1) your exact live domain is saved under Allowed Websites (click Save Settings), (2) your bot is still active within its 72-hour trial window and 20-message limit, and (3) your site cache is cleared (try Ctrl + Shift + R / Cmd + Shift + R).",
  },
  {
    q: "What if I don't want to paste code myself?",
    a: "In Customize & Embed, use the 1-click Send to My Developer buttons (WhatsApp, Email, or Copy message) to forward the ready-made setup note straight to your freelancer or agency. You can also share or print the downloadable QR code.",
  },
];

export default function HomePage() {
  const liveBotId = isLiveDemoConfigured() ? getDemoBotPublicId() : null;
  const appOrigin = getPublicAppUrl() || "https://bot-nova-ivory.vercel.app";
  const sampleScript = `<script src="${appOrigin}/widget.js" data-bot-id="pub_your_bot" async></script>`;

  return (
    <div className="bn-tech min-h-screen overflow-x-clip">
      {/* Crisp frosted titanium header */}
      <header className="sticky top-0 z-30 border-b border-[var(--t-line)] bg-[#eef2f2]/88 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link href="/" className="shrink-0">
            <BotNovaLogo size="md" tone="light" />
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-[var(--t-ink-muted)] md:flex"
          >
            <a href="#demo" className="transition hover:text-[var(--t-ink)]">
              Demo
            </a>
            <a href="#how" className="transition hover:text-[var(--t-ink)]">
              How it works
            </a>
            <a href="#safety" className="transition hover:text-[var(--t-ink)]">
              Security
            </a>
            <a href="#faq" className="transition hover:text-[var(--t-ink)]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--t-ink-soft)] transition hover:bg-white/80 hover:text-[var(--t-ink)]"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="bn-btn bn-btn-shimmer inline-flex items-center gap-1.5 rounded-lg bg-[var(--t-hardware)] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2a363a]"
            >
              Launch builder
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Light titanium blueprint hero with graphite hardware preview */}
        <section className="relative overflow-hidden border-b border-[var(--t-line)] bn-hero-bg">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bn-grid-bg [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_88%)]"
          />

          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h1 className="bn-enter text-4xl font-bold leading-[1.07] tracking-[-0.032em] text-[var(--t-ink)] sm:text-[3.3rem]">
                Build custom{" "}
                <span className="text-[var(--t-accent)]">chatbots</span> from
                your PDFs.
              </h1>

              <p className="bn-enter-delay-1 mt-5 max-w-lg text-[1.02rem] leading-relaxed text-[var(--t-ink-muted)]">
                BotNova turns your brochures, FAQs, and price lists into
                embeddable website bots. Every bot answers strictly from your
                files — and asks for an email or phone number when something
                isn&apos;t covered.
              </p>

              <div className="bn-enter-delay-2 mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/login"
                  className="bn-btn bn-btn-shimmer group inline-flex items-center gap-2 rounded-xl bg-[var(--t-accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--t-accent-hover)]"
                >
                  Build your free bot
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <a
                  href="#demo"
                  className="bn-btn inline-flex items-center gap-2 rounded-xl border border-[var(--t-line-strong)] bg-white px-5 py-3 text-sm font-semibold text-[var(--t-ink)] hover:bg-[var(--t-surface-2)]"
                >
                  <Terminal className="h-4 w-4 text-[var(--t-accent)]" />
                  Try sample bot
                </a>
              </div>

              {/* Clean technical spec strip */}
              <div className="bn-enter-delay-3 mt-9 grid grid-cols-2 gap-3 border-t border-[var(--t-line)] pt-6 sm:grid-cols-4">
                {HERO_SPECS.map((spec) => (
                  <div key={spec.label}>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--t-ink-muted)]">
                      {spec.label}
                    </p>
                    <p className="mt-1 font-mono text-xs font-semibold text-[var(--t-ink)]">
                      {spec.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Brushed graphite hardware preview frame + 1-line script strip */}
            <div className="bn-enter-delay-3 space-y-3 lg:col-span-6">
              <div className="bn-hardware-frame overflow-hidden rounded-2xl">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--t-hardware-line)] bg-[#141a1c] px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#39484d]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#39484d]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#39484d]" />
                    <span className="ml-2 rounded-md border border-[#2c383c] bg-[#1b2325] px-2.5 py-0.5 font-mono text-[11px] text-[#b4c4c6]">
                      yourwebsite.com
                    </span>
                  </div>
                  <span className="hidden rounded border border-[#3a6c68] bg-[#183432] px-2 py-0.5 font-mono text-[10px] font-medium text-[#8ad6ce] sm:inline">
                    CSP LOCKED
                  </span>
                </div>

                {/* Inner neutral-light widget preview (matches what customers actually see!) */}
                <div className="bg-[#232c2f] p-4 sm:p-6">
                  <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-[#d7e0e0] bg-white shadow-[0_18px_40px_-18px_rgba(0,0,0,0.5)]">
                    <div className="flex items-center justify-between bg-[#1b2325] px-4 py-3 text-white">
                      <div className="flex items-center gap-2.5">
                        <BotNovaMark size={28} animated />
                        <div className="leading-tight">
                          <p className="text-sm font-semibold">SolarCare Helper</p>
                          <p className="flex items-center gap-1.5 text-[11px] text-[#a9bbbd]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#75ccc3]" />
                            Online · Ready to help
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-[#8ea1a3]">
                        pub_8f3a…
                      </span>
                    </div>

                    <div className="space-y-3 bg-[#f5f8f8] p-4">
                      <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--t-accent)] px-3.5 py-2 text-xs font-medium text-white">
                        How much is the yearly maintenance plan?
                      </div>

                      <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-[#d9e2e2] bg-white px-3.5 py-2.5">
                        <p className="text-xs leading-relaxed text-[#141b1c]">
                          The yearly plan (SC-AMC-01) is{" "}
                          <strong>Rs. 4,999/year</strong> for systems up to 5 kW.
                          It includes 2 cleaning visits and 48-hour technician
                          service.
                        </p>
                      </div>

                      <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--t-accent)] px-3.5 py-2 text-xs font-medium text-white">
                        Do you ship to London?
                      </div>

                      <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-[#e5c690] bg-[#fbf2e3] px-3.5 py-2.5">
                        <p className="text-xs leading-relaxed text-[#5c3608]">
                          {ABSTENTION_MESSAGE}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Graphite 1-line embed bar */}
              <div className="bn-hardware-frame flex items-center gap-3 overflow-hidden rounded-xl px-4 py-2.5">
                <Code2 className="h-4 w-4 shrink-0 text-[#75ccc3]" />
                <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#d9e5e5]">
                  {sampleScript}
                </code>
                <span className="hidden shrink-0 rounded bg-[#2a363a] px-2 py-0.5 font-mono text-[10px] text-[#b4c4c6] sm:inline">
                  1 line
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Demo Console */}
        <section
          id="demo"
          className="relative scroll-mt-20 border-b border-[var(--t-line)] bg-[var(--t-bg-alt)] py-16"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bn-dot-bg opacity-55 [mask-image:linear-gradient(to_bottom,black,transparent_90%)]"
          />
          <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
            <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div className="max-w-xl">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--t-accent)]">
                  Live Sandbox
                </p>
                <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.025em] text-[var(--t-ink)] sm:text-3xl">
                  Try a sample bot built with BotNova
                </h2>
                <p className="mt-2 text-sm text-[var(--t-ink-muted)]">
                  Ask from the sample brochure, test an out-of-scope question,
                  or try a trick prompt to see the refusal and lead capture.
                </p>
              </div>
              <span className="w-fit rounded-full border border-[var(--t-line-strong)] bg-white px-3 py-1 font-mono text-[11px] font-medium text-[var(--t-ink-soft)]">
                strict-mode: ON
              </span>
            </div>
            <LiveDemoSandbox liveBotId={liveBotId} />
          </div>
        </section>

        {/* 3-Step Workflow */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8 sm:py-20">
          <div className="max-w-lg">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--t-accent)]">
              Workflow
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.025em] text-[var(--t-ink)] sm:text-3xl">
              From PDF to live widget in three steps
            </h2>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="bn-panel bn-card-hover rounded-2xl p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--t-hardware)] font-mono text-xs font-bold text-[#8ad6ce]">
                    {item.step}
                  </span>
                  <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-[var(--t-ink-muted)]">
                    {item.tag}
                  </span>
                </div>
                <h3 className="mt-5 text-base font-semibold text-[var(--t-ink)]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--t-ink-muted)]">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Security & Guardrails */}
        <section
          id="safety"
          className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-16 sm:px-8 sm:pb-20"
        >
          <div className="bn-panel rounded-2xl p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--t-line)] pb-6">
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--t-accent)]">
                  Security
                </p>
                <h2 className="mt-1.5 text-xl font-bold tracking-[-0.02em] text-[var(--t-ink)] sm:text-2xl">
                  Built to stay locked down and honest
                </h2>
              </div>
              <span className="rounded-md border border-[var(--t-line)] bg-[var(--t-surface-2)] px-2.5 py-1 font-mono text-[11px] text-[var(--t-ink-muted)]">
                zero-leak design
              </span>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {SAFETY_POINTS.map((point) => (
                <div
                  key={point.label}
                  className="flex items-start gap-3.5 rounded-xl border border-[var(--t-line)] bg-[var(--t-surface-2)] p-4"
                >
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--t-accent-border)] bg-[var(--t-accent-tint)] text-[var(--t-accent)]">
                    <point.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--t-ink)]">
                        {point.label}
                      </h3>
                      <span className="rounded bg-white border border-[var(--t-line)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--t-ink-muted)]">
                        {point.tag}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--t-ink-muted)]">
                      {point.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Q&A: Universal Setup Instructions & Good to Know */}
        <section
          id="faq"
          className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-16 sm:px-8 sm:pb-20"
        >
          <div className="mb-7 max-w-xl">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--t-accent)]">
              Q&amp;A
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.025em] text-[var(--t-ink)] sm:text-3xl">
              Setup instructions &amp; good to know
            </h2>
            <p className="mt-2 text-sm text-[var(--t-ink-muted)]">
              Quick answers for adding your BotNova bot to any website.
            </p>
          </div>

          <div className="space-y-3">
            {/* Expanded-by-default universal install Q&A */}
            <details
              open
              className="group bn-panel overflow-hidden rounded-2xl"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--t-ink)] sm:px-6 [&::-webkit-details-marker]:hidden">
                <span>How do I add my BotNova bot to any website?</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-[var(--t-ink-muted)] transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <div className="space-y-4 border-t border-[var(--t-line)] bg-[var(--t-surface-2)] px-5 py-5 text-sm leading-relaxed text-[var(--t-ink-soft)] sm:px-6">
                <ol className="list-decimal space-y-2 pl-5">
                  <li>
                    <strong className="text-[var(--t-ink)]">
                      Allow your website in BotNova:
                    </strong>{" "}
                    Open <strong>Dashboard → Customize &amp; Embed → Allowed Websites</strong>,
                    type your domain (for example{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs text-[var(--t-accent)]">
                      yourwebsite.com
                    </code>
                    ), click <strong>Add</strong>, and hit{" "}
                    <strong>Save Settings</strong>. Both{" "}
                    <code className="font-mono text-xs">https://</code> and{" "}
                    <code className="font-mono text-xs">www.</code> are allowed
                    automatically.
                  </li>
                  <li>
                    <strong className="text-[var(--t-ink)]">
                      Copy your 1-line script:
                    </strong>{" "}
                    Grab the snippet from <strong>1-Line Embed Snippet</strong>{" "}
                    in your dashboard:
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-[var(--t-hardware)] p-3 font-mono text-[11px] text-[#d6ece9]">
                      <code>{sampleScript}</code>
                    </pre>
                  </li>
                  <li>
                    <strong className="text-[var(--t-ink)]">
                      Paste it right before{" "}
                      <code className="font-mono text-xs">&lt;/body&gt;</code>{" "}
                      (global footer):
                    </strong>
                    <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                      {PLATFORM_SNIPPETS.map((item) => (
                        <div
                          key={item.platform}
                          className="rounded-lg border border-[var(--t-line)] bg-white px-3 py-2 text-xs leading-relaxed"
                        >
                          <p className="font-semibold text-[var(--t-ink)]">
                            {item.platform}
                          </p>
                          <p className="mt-0.5 text-[var(--t-ink-muted)]">
                            {item.hint}
                          </p>
                        </div>
                      ))}
                    </div>
                  </li>
                  <li>
                    <strong className="text-[var(--t-ink)]">
                      Save &amp; hard-refresh:
                    </strong>{" "}
                    Publish your site and press{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">
                      Ctrl + Shift + R
                    </code>{" "}
                    (or{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">
                      Cmd + Shift + R
                    </code>
                    ) to see the floating chat bubble.
                  </li>
                </ol>
              </div>
            </details>

            {SIMPLE_FAQS.map((item) => (
              <details
                key={item.q}
                className="group bn-panel overflow-hidden rounded-2xl"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--t-ink)] sm:px-6 [&::-webkit-details-marker]:hidden">
                  <span>{item.q}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--t-ink-muted)] transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <div className="border-t border-[var(--t-line)] bg-[var(--t-surface-2)] px-5 py-4 text-sm leading-relaxed text-[var(--t-ink-muted)] sm:px-6">
                  {item.a}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* Graphite hardware CTA banner */}
        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 sm:pb-20">
          <div className="bn-hardware-frame rounded-2xl px-6 py-10 text-white sm:px-10">
            <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <BotNovaMark
                  size={50}
                  animated
                  className="hidden shrink-0 sm:block"
                />
                <div>
                  <h2 className="text-2xl font-bold tracking-[-0.025em] text-white">
                    Ready to launch your first bot?
                  </h2>
                  <p className="mt-1 text-sm text-[#b2c2c4]">
                    Free 72-hour trial. Build, lock, and embed in about two minutes.
                  </p>
                </div>
              </div>
              <Link
                href="/login"
                className="bn-btn bn-btn-shimmer group inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#75ccc3] px-5 py-3 text-sm font-semibold text-[#0d1919] hover:bg-[#8ad7cf]"
              >
                Create free bot
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--t-line)] bg-[var(--t-bg-alt)] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 sm:px-8">
          <BotNovaLogo size="sm" tone="light" />
          <p className="font-mono text-[11px] text-[var(--t-ink-muted)]">
            Free trial: 1 bot · 2 PDFs (10 MB) · 50 pages · 20 messages · 72h
          </p>
        </div>
      </footer>
    </div>
  );
}
