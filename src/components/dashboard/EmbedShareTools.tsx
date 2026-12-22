"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Mail,
  MessageCircle,
} from "lucide-react";

interface EmbedShareToolsProps {
  botName: string;
  publicBotId: string;
  embedSnippet: string;
  standaloneUrl: string;
  allowedDomains?: readonly string[];
}

type PlatformId = "wordpress" | "wix" | "shopify" | "custom";

const PLATFORM_GUIDES: Record<
  PlatformId,
  { label: string; steps: [string, string, string] }
> = {
  wordpress: {
    label: "WordPress",
    steps: [
      "Install the free 'WPCode' plugin (or open Theme File Editor → footer.php).",
      "Paste the 1-line BotNova script inside the Footer Scripts box.",
      "Click Save / Activate — the floating bot appears on every page.",
    ],
  },
  wix: {
    label: "Wix",
    steps: [
      "Open Wix Dashboard → Settings → Custom Code.",
      "Click '+ Add Custom Code', paste the 1-line script, and choose 'Body - end'.",
      "Select 'All pages' and click Apply.",
    ],
  },
  shopify: {
    label: "Shopify",
    steps: [
      "Go to Online Store → Themes → Edit code.",
      "Open layout/theme.liquid and scroll right above the closing </body> tag.",
      "Paste the 1-line BotNova script and click Save.",
    ],
  },
  custom: {
    label: "Custom",
    steps: [
      "Open your site's shared HTML template or layout file.",
      "Paste the 1-line BotNova script right before the closing </body> tag.",
      "Deploy your site — styling updates from BotNova reflect automatically.",
    ],
  },
};

export function EmbedShareTools({
  botName,
  publicBotId,
  embedSnippet,
  standaloneUrl,
  allowedDomains = [],
}: EmbedShareToolsProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedDevMsg, setCopiedDevMsg] = useState(false);
  const [showDevPreview, setShowDevPreview] = useState(false);
  const [platformOpen, setPlatformOpen] = useState(false);
  const [platform, setPlatform] = useState<PlatformId>("wordpress");

  const hasNoDomains = allowedDomains.length === 0;
  const onlyLocalDomains =
    allowedDomains.length > 0 &&
    allowedDomains.every((d) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(d));

  const domainsNote = hasNoDomains
    ? "NONE ADDED YET — add our website domain in BotNova → Allowed Websites and click Save Settings first"
    : allowedDomains.join(", ");

  const devMessage = [
    `Hi! Please add our BotNova chat widget ("${botName}") to our website.`,
    "",
    "1. Paste this 1 line right before </body> on all pages (or site footer):",
    embedSnippet,
    "",
    "2. Safe setup: loads on first click inside Shadow DOM (no CSS conflicts or page slowdown).",
    `3. Allowed websites: ${domainsNote}.`,
    "",
    `Live preview link: ${standaloneUrl}`,
  ].join("\n");

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(devMessage)}`;
  const mailtoHref = `mailto:?subject=${encodeURIComponent(
    `Install BotNova chat widget (${botName})`
  )}&body=${encodeURIComponent(devMessage)}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(standaloneUrl, {
      // ISO/IEC 18004 quiet zone (margin: 4) + high resolution ensures instant lock-on
      // across iOS Camera, Android Google Lens, WhatsApp, and printed flyers.
      width: 512,
      margin: 4,
      errorCorrectionLevel: "M",
      color: { dark: "#121210", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [standaloneUrl]);

  async function handleCopyDevMessage() {
    try {
      await navigator.clipboard.writeText(devMessage);
      setCopiedDevMsg(true);
      setTimeout(() => setCopiedDevMsg(false), 1800);
    } catch {
      // Clipboard blocked silently
    }
  }

  function handleDownloadQr() {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `botnova-qr-${publicBotId}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const activeGuide = PLATFORM_GUIDES[platform];

  return (
    <div className="space-y-4">
      {/* 1-Click Send to My Developer */}
      <div className="rounded-xl border border-[var(--t-line)] bg-[var(--t-surface-2)] p-3.5">
        <p className="text-xs font-semibold text-[var(--t-ink)]">
          Send to My Developer (1-Click)
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--t-ink-muted)]">
          Forward the pre-written install message straight to your freelancer or
          agency.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="bn-btn bn-btn-shimmer inline-flex items-center gap-1.5 rounded-lg bg-[var(--t-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--t-accent-hover)]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp
          </a>
          <a
            href={mailtoHref}
            className="bn-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--t-line-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-3)]"
          >
            <Mail className="h-3.5 w-3.5" />
            Email
          </a>
          <button
            type="button"
            onClick={() => void handleCopyDevMessage()}
            className="bn-btn inline-flex items-center gap-1.5 rounded-lg border border-[var(--t-line-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-3)]"
          >
            {copiedDevMsg ? (
              <Check className="h-3.5 w-3.5 text-[var(--t-accent)]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedDevMsg ? "Copied!" : "Copy message"}
          </button>
          <button
            type="button"
            aria-expanded={showDevPreview}
            onClick={() => setShowDevPreview((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]"
          >
            {showDevPreview ? "Hide note" : "Preview note"}
          </button>
        </div>
        {hasNoDomains && (
          <p className="mt-2 rounded-md border border-[var(--t-amber-border)] bg-[var(--t-amber-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--t-amber)]">
            No website added yet. Add your site under{" "}
            <strong>Allowed Websites</strong> first, or the widget will stay
            blocked when your developer installs it.
          </p>
        )}
        {!hasNoDomains && onlyLocalDomains && (
          <p className="mt-2 rounded-md border border-[var(--t-amber-border)] bg-[var(--t-amber-bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--t-amber)]">
            Only local test URLs are saved right now. Add your real website
            domain before forwarding to your developer.
          </p>
        )}

        {showDevPreview && (
          <div className="mt-2.5 space-y-2 rounded-lg border border-[var(--t-line)] bg-white p-3 text-xs leading-relaxed text-[var(--t-ink-soft)]">
            <p>
              Hi! Please add our BotNova chat widget (
              <strong className="text-[var(--t-ink)]">&quot;{botName}&quot;</strong>) to our website.
            </p>
            <div>
              <p className="font-medium text-[var(--t-ink)]">
                1. Paste this 1 line right before{" "}
                <code className="rounded bg-[var(--t-surface-3)] px-1 font-mono text-[11px]">
                  &lt;/body&gt;
                </code>{" "}
                on all pages (or site footer):
              </p>
              <code className="mt-1.5 block overflow-x-auto rounded-md border border-[var(--t-accent-border)] bg-[var(--t-accent-tint)] px-2.5 py-2 font-mono text-[11px] font-semibold text-[#184845]">
                {embedSnippet}
              </code>
            </div>
            <p className="text-[var(--t-ink-muted)]">
              2. Safe setup: loads on first click inside Shadow DOM (no CSS
              conflicts or page slowdown).
            </p>
            <p className={hasNoDomains || onlyLocalDomains ? "font-medium text-[var(--t-amber)]" : "text-[var(--t-ink-muted)]"}>
              3. Allowed websites: {domainsNote}.
            </p>
            <p className="break-all text-[var(--t-ink-muted)]">
              Live preview link: <span className="font-mono text-[11px] text-[var(--t-ink-soft)]">{standaloneUrl}</span>
            </p>
          </div>
        )}
      </div>

      {/* Instant Downloadable QR Code for Hosted Link */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--t-line)] bg-white p-3.5">
        <div className="flex min-w-0 items-center gap-3">
          {qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt={`QR code for ${botName}`}
              className="h-16 w-16 shrink-0 rounded-lg border border-[var(--t-line)] bg-white p-1"
            />
          ) : (
            <div className="h-16 w-16 shrink-0 rounded-lg border border-[var(--t-line)] bg-[var(--t-surface-2)]" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--t-ink)]">
              Hosted Chat QR Code
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--t-ink-muted)]">
              {standaloneUrl}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--t-ink-muted)]">
              Print on flyers, counters, or brochures.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={!qrDataUrl}
          onClick={handleDownloadQr}
          className="bn-btn inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--t-line-strong)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-2)] disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Download QR
        </button>
      </div>

      {/* Collapsible 3-line platform install guide */}
      <div className="rounded-xl border border-[var(--t-line)] bg-white">
        <button
          type="button"
          aria-expanded={platformOpen}
          onClick={() => setPlatformOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--t-ink)]"
        >
          <span>Install steps: WordPress · Wix · Shopify · Custom</span>
          <ChevronDown
            className={`h-4 w-4 text-[var(--t-ink-muted)] transition-transform ${
              platformOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {platformOpen && (
          <div className="border-t border-[var(--t-line)] p-3.5">
            <div
              role="tablist"
              aria-label="Website platform"
              className="mb-3 flex flex-wrap gap-1.5"
            >
              {(Object.keys(PLATFORM_GUIDES) as PlatformId[]).map((pid) => {
                const selected = pid === platform;
                return (
                  <button
                    key={pid}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setPlatform(pid)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      selected
                        ? "border-[var(--t-hardware)] bg-[var(--t-hardware)] text-white"
                        : "border-[var(--t-line)] bg-[var(--t-surface-2)] text-[var(--t-ink-muted)] hover:text-[var(--t-ink)]"
                    }`}
                  >
                    {PLATFORM_GUIDES[pid].label}
                  </button>
                );
              })}
            </div>

            <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[var(--t-ink-muted)]">
              {activeGuide.steps.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
