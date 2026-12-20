import Link from "next/link";
import { Bot } from "lucide-react";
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <Link href="/" className="mb-6 flex items-center gap-2 font-bold text-slate-900">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
          <Bot className="h-5 w-5" />
        </span>
        <span className="text-xl tracking-tight">BotNova</span>
      </Link>
      <LoginForm nextPath={nextPath} setupWarning={setupWarning} />
      <Link
        href="/"
        className="mt-6 text-xs font-medium text-slate-500 hover:text-slate-800"
      >
        ← Back to BotNova home
      </Link>
    </div>
  );
}
