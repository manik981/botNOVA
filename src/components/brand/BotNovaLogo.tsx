import { useId } from "react";

interface BotNovaMarkProps {
  size?: number;
  color?: string;
  animated?: boolean;
  className?: string;
}

/**
 * Custom BotNova mascot mark:
 * rounded soft-sage 3D-inspired shell, glossy charcoal visor screen,
 * happy arched eyes (^ ^), and floating side orbs.
 */
export function BotNovaMark({
  size = 32,
  animated = false,
  className,
}: BotNovaMarkProps) {
  const uid = useId().replace(/:/g, "");
  const shellGradId = `bn-shell-${uid}`;
  const screenGradId = `bn-screen-${uid}`;
  const orbGradId = `bn-orb-${uid}`;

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
          <stop offset="0%" stopColor="#A5B8B8" />
          <stop offset="52%" stopColor="#7A9091" />
          <stop offset="100%" stopColor="#4F6365" />
        </linearGradient>
        <linearGradient
          id={screenGradId}
          x1="32"
          y1="14"
          x2="32"
          y2="43"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#353B3C" />
          <stop offset="38%" stopColor="#16191A" />
          <stop offset="100%" stopColor="#090B0B" />
        </linearGradient>
        <radialGradient id={orbGradId} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#B8C9C9" />
          <stop offset="60%" stopColor="#748A8B" />
          <stop offset="100%" stopColor="#435658" />
        </radialGradient>
      </defs>

      {/* Subtle grounded shadow when animated */}
      {animated && (
        <ellipse
          cx="32"
          cy="52"
          rx="16"
          ry="2.6"
          fill="#121210"
          fillOpacity="0.12"
          className="bn-shadow"
        />
      )}

      {/* Floating side orbs */}
      <ellipse cx="7.5" cy="31.5" rx="4" ry="5.6" fill={`url(#${orbGradId})`} />
      <ellipse cx="56.5" cy="29.5" rx="4" ry="5.6" fill={`url(#${orbGradId})`} />

      {/* 3D depth edge on back of shell */}
      <rect x="14.5" y="9" width="38" height="36" rx="12.5" fill="#46595B" />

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
      />

      {/* Subtle curved visor sheen */}
      <ellipse
        cx="31.2"
        cy="18.6"
        rx="10.2"
        ry="3.6"
        fill="#FFFFFF"
        fillOpacity="0.13"
      />

      {/* Happy arched eyes ^ ^ */}
      <g className={animated ? "bn-eyes" : undefined}>
        <path
          d="M22.6 29.8C24 26.2 26.6 26.2 28 29.8"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M34.6 29.8C36 26.2 38.6 26.2 40 29.8"
          stroke="#FFFFFF"
          strokeWidth="2.4"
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
}

export function BotNovaLogo({
  size = "md",
  color = "#0F5C4D",
  showTagline = false,
  animated = false,
}: BotNovaLogoProps) {
  const iconSize = size === "sm" ? 28 : size === "lg" ? 44 : 34;
  const textSize =
    size === "sm" ? "text-[15px]" : size === "lg" ? "text-[23px]" : "text-[18px]";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <BotNovaMark
        size={iconSize}
        color={color}
        animated={animated}
        className="shrink-0"
      />
      <span className="flex flex-col leading-none">
        <span
          className={`${textSize} font-semibold tracking-[-0.03em] text-[#121210]`}
        >
          Bot<span style={{ color }}>Nova</span>
        </span>
        {showTagline && (
          <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#66635A]">
            Cited RAG Studio
          </span>
        )}
      </span>
    </span>
  );
}
