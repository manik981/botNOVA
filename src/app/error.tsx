"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BotNovaMark } from "@/components/brand/BotNovaLogo";

export default function GlobalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[BotNova UI Error]", error.message, error.digest ?? "");
  }, [error]);

  return (
    <div className="bn-tech flex min-h-screen flex-col items-center justify-center px-5 text-center bn-hero-bg">
      <BotNovaMark size={52} />
      <h1 className="mt-5 text-2xl font-bold tracking-[-0.02em] text-[var(--t-ink)]">
        Something went wrong on this page.
      </h1>
      <p className="mt-2 max-w-md text-sm text-[var(--t-ink-muted)]">
        Try reloading this view. If the problem keeps happening, share the error
        digest below.
      </p>
      {error.digest && (
        <p className="mt-2 rounded border border-[var(--t-line)] bg-white px-2.5 py-1 font-mono text-xs text-[var(--t-ink-muted)]">
          digest: {error.digest}
        </p>
      )}
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="bn-btn bn-btn-shimmer rounded-lg bg-[var(--t-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--t-accent-hover)]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="bn-btn rounded-lg border border-[var(--t-line-strong)] bg-white px-4 py-2 text-sm font-medium text-[var(--t-ink)] hover:bg-[var(--t-surface-2)]"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
