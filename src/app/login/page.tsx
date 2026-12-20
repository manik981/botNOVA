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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--paper)] px-4 py-12">
      <Link href="/" className="mb-7">
        <BotNovaLogo size="lg" showTagline animated />
      </Link>
      <LoginForm nextPath={nextPath} setupWarning={setupWarning} />
      <Link
        href="/"
        className="mt-6 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
      >
        ← Back to BotNova
      </Link>
    </div>
  );
}
