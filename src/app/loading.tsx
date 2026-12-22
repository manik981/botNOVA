import { BotNovaMark } from "@/components/brand/BotNovaLogo";

export default function Loading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4">
      <BotNovaMark size={48} animated />
      <div className="mt-4 flex items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
        <span className="bn-typing-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span>Loading BotNova...</span>
      </div>
    </div>
  );
}
