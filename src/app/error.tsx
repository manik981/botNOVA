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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--paper)] px-5 text-center">
      <BotNovaMark size={48} />
      <h1 className="mt-5 font-[family-name:var(--font-newsreader)] text-2xl font-normal text-[var(--ink)]">
        Something went wrong on this page.
      </h1>
      <p className="mt-2 max-w-md text-sm text-[var(--ink-muted)]">
        Try reloading this view. If the problem keeps happening, share the error
        digest below.
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-xs text-[var(--ink-muted)]">
          digest: {error.digest}
        </p>
      )}
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-[var(--pine)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--pine-hover)]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg border border-[var(--line-strong)] bg-white px-4 py-2 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--surface-warm)]"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
