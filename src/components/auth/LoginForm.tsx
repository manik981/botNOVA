"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface LoginFormProps {
  nextPath: string;
  setupWarning: boolean;
}

export function LoginForm({ nextPath, setupWarning }: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || password.length < 6) {
      setError("Enter a valid email and a password of at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.push(nextPath.startsWith("/") ? nextPath : "/dashboard");
        router.refresh();
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          router.push(nextPath.startsWith("/") ? nextPath : "/dashboard");
          router.refresh();
        } else {
          setInfo(
            "Account created! Check your email inbox to confirm your email address, then return here to sign in."
          );
          setMode("signin");
        }
      }
    } catch {
      setError(
        "Supabase auth is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-[var(--line-strong)] bg-white p-6 sm:p-8">
      {setupWarning && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#e7d4ad] bg-[var(--amber-tint)] p-3 text-xs text-[var(--amber-ink)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Supabase environment variables are missing. Configure them in your
            environment settings.
          </span>
        </div>
      )}

      {/* Accessible tab toggle */}
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="mb-6 grid grid-cols-2 rounded-lg bg-[var(--surface-warm)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signin"}
          onClick={() => {
            setMode("signin");
            setError(null);
          }}
          className={`rounded-md py-2 text-sm font-medium transition ${
            mode === "signin"
              ? "bg-white text-[var(--ink)] shadow-xs"
              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          onClick={() => {
            setMode("signup");
            setError(null);
          }}
          className={`rounded-md py-2 text-sm font-medium transition ${
            mode === "signup"
              ? "bg-white text-[var(--ink)] shadow-xs"
              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          Create account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="auth-email"
            className="mb-1 block text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]"
          >
            Work email
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full rounded-lg border border-[var(--line-strong)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[#8c897f] focus:border-[var(--pine)] focus:outline-none focus:ring-2 focus:ring-[var(--pine)]/15"
          />
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="mb-1 block text-xs font-medium uppercase tracking-wider text-[var(--ink-muted)]"
          >
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="w-full rounded-lg border border-[var(--line-strong)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[#8c897f] focus:border-[var(--pine)] focus:outline-none focus:ring-2 focus:ring-[var(--pine)]/15"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{info}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="bn-btn bn-btn-shimmer inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--pine)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--pine-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === "signin" ? "Sign in to Studio" : "Create Free Trial Account"}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-[var(--ink-muted)]">
        Sign in safely with your email and password.
      </p>
    </div>
  );
}
