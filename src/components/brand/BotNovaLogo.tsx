import { useId } from "react";

interface BotNovaMarkProps {
  size?: number;
  color?: string;
  animated?: boolean;
  glow?: boolean;
  className?: string;
}

/**
 * Custom BotNova mascot mark:
 * rounded soft-sage 3D-inspired shell, glossy obsidian visor screen,
 * happy arched eyes (^ ^), and floating side orbs.
 */
export function BotNovaMark({
  size = 32,
  animated = false,
  glow = false,
  className,
}: BotNovaMarkProps) {
  const uid = useId().replace(/:/g, "");
  const shellGradId = `bn-shell-${uid}`;
  const screenGradId = `bn-screen-${uid}`;
  const orbGradId = `bn-orb-${uid}`;
  const glowGradId = `bn-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${animated ? "bn-float " : ""}${className ?? ""}`}
    >
      <defs>
        <linearGradient
          id={shellGradId}
          x1="12"
          y1="6"
          x2="52"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#B8CECE" />
          <stop offset="52%" stopColor="#7C9697" />
          <stop offset="100%" stopColor="#485E60" />
        </linearGradient>
        <linearGradient
          id={screenGradId}
          x1="32"
          y1="14"
          x2="32"
          y2="43"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#2B3436" />
          <stop offset="38%" stopColor="#121718" />
          <stop offset="100%" stopColor="#070909" />
        </linearGradient>
        <radialGradient id={orbGradId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#CBE0DF" />
          <stop offset="60%" stopColor="#748D8E" />
          <stop offset="100%" stopColor="#3E5254" />
        </radialGradient>
        {glow && (
          <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#67C6BC" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#67C6BC" stopOpacity="0" />
          </radialGradient>
        )}
      </defs>

      {glow && (
        <ellipse cx="32" cy="28" rx="30" ry="24" fill={`url(#${glowGradId})`} />
      )}

      {/* Subtle grounded shadow when animated */}
      {animated && (
        <ellipse
          cx="32"
          cy="52"
          rx="16"
          ry="2.6"
          fill="#67C6BC"
          fillOpacity="0.22"
          className="bn-shadow"
        />
      )}

      {/* Floating side orbs */}
      <ellipse cx="7.5" cy="31.5" rx="4" ry="5.6" fill={`url(#${orbGradId})`} />
      <ellipse cx="56.5" cy="29.5" rx="4" ry="5.6" fill={`url(#${orbGradId})`} />

      {/* 3D depth edge on back of shell */}
      <rect x="14.5" y="9" width="38" height="36" rx="12.5" fill="#3A4E50" />

      {/* Main rounded sage bezel */}
      <rect
        x="12"
        y="9"
        width="38.5"
        height="36"
        rx="12.5"
        fill={`url(#${shellGradId})`}
      />

      {/* Glossy inner dark screen */}
      <rect
        x="17.2"
        y="14.2"
        width="28.1"
        height="25.6"
        rx="8.5"
        fill={`url(#${screenGradId})`}
        stroke="#4B6062"
        strokeOpacity="0.45"
        strokeWidth="0.8"
      />

      {/* Subtle curved visor sheen */}
      <ellipse
        cx="31.2"
        cy="18.6"
        rx="10.2"
        ry="3.6"
        fill="#FFFFFF"
        fillOpacity="0.14"
      />

      {/* Happy arched eyes ^ ^ */}
      <g className={animated ? "bn-eyes" : undefined}>
        <path
          d="M22.6 29.8C24 26.2 26.6 26.2 28 29.8"
          stroke="#F4FBFB"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M34.6 29.8C36 26.2 38.6 26.2 40 29.8"
          stroke="#F4FBFB"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

interface BotNovaLogoProps {
  size?: "sm" | "md" | "lg";
  color?: string;
  showTagline?: boolean;
  animated?: boolean;
  tone?: "dark" | "light";
}

export function BotNovaLogo({
  size = "md",
  color,
  showTagline = false,
  animated = false,
  tone = "light",
}: BotNovaLogoProps) {
  const iconSize = size === "sm" ? 28 : size === "lg" ? 46 : 34;
  const textSize =
    size === "sm" ? "text-[15px]" : size === "lg" ? "text-[23px]" : "text-[18px]";
  const accentColor = color ?? (tone === "dark" ? "#75CCC3" : "#246662");
  const primaryTextClass = tone === "dark" ? "text-[#F1F5F5]" : "text-[#141B1C]";
  const taglineTextClass = tone === "dark" ? "text-[#9FB0B2]" : "text-[#516062]";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <BotNovaMark
        size={iconSize}
        color={accentColor}
        animated={animated}
        glow={false}
        className="shrink-0"
      />
      <span className="flex flex-col leading-none">
        <span
          className={`${textSize} font-bold tracking-[-0.03em] ${primaryTextClass}`}
        >
          Bot<span style={{ color: accentColor }}>Nova</span>
        </span>
        {showTagline && (
          <span
            className={`mt-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] ${taglineTextClass}`}
          >
            Chatbot builder
          </span>
        )}
      </span>
    </span>
  );
}