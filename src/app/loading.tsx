import { BotNovaMark } from "@/components/brand/BotNovaLogo";

export default function Loading() {
  return (
    <div className="bn-tech flex min-h-screen flex-col items-center justify-center px-4 bn-hero-bg">
      <BotNovaMark size={52} animated />
      <div className="mt-4 flex items-center gap-2 font-mono text-xs font-medium text-[var(--t-ink-muted)]">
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
