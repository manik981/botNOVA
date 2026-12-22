import Link from "next/link";
import { BotNovaLogo } from "@/components/brand/BotNovaLogo";
import { LoginForm } from "@/components/auth/LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    typeof params.next === "string" && params.next.startsWith("/")
      ? params.next
      : "/dashboard";
  const setupWarning = params.reason === "setup";

  return (
    <div className="bn-tech relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-12 bn-hero-bg">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bn-dot-bg opacity-55 [mask-image:radial-gradient(ellipse_at_center,black_32%,transparent_78%)]"
      />
      <div className="relative z-10 flex w-full flex-col items-center">
        <Link href="/" className="mb-7">
          <BotNovaLogo size="lg" showTagline animated tone="light" />
        </Link>
        <LoginForm nextPath={nextPath} setupWarning={setupWarning} />
        <Link
          href="/"
          className="mt-6 font-mono text-xs font-medium text-[var(--t-ink-muted)] transition hover:text-[var(--t-accent)]"
        >
          ← Back to BotNova
        </Link>
      </div>
    </div>
  );
}
