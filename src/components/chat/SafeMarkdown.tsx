"use client";

import ReactMarkdown from "react-markdown";
import { sanitizeLinkUrl, stripUnsafeHtml } from "@/lib/security/markdown";

interface SafeMarkdownProps {
  content: string;
  tone?: "light" | "dark";
}

/**
 * XSS-safe Markdown renderer:
 * - Strips raw HTML prior to parsing
 * - Never enables rehype-raw
 * - Strictly allowlists https:, http:, and mailto: link protocols
 */
export function SafeMarkdown({ content, tone = "light" }: SafeMarkdownProps) {
  const cleaned = stripUnsafeHtml(content);
  const codeClass =
    tone === "dark"
      ? "rounded bg-[#1a2428] border border-[#2c3b41] px-1 py-0.5 font-mono text-xs text-[#9de0d8]"
      : "rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800";
  const linkClass =
    tone === "dark"
      ? "font-medium text-[#67c6bc] underline decoration-[#67c6bc]/40 hover:decoration-[#67c6bc]"
      : "font-medium text-[#0f5c4d] underline decoration-[#0f5c4d]/40 hover:decoration-[#0f5c4d]";

  return (
    <div className="space-y-2 text-sm leading-relaxed break-words">
      <ReactMarkdown
        skipHtml
        urlTransform={(url) => sanitizeLinkUrl(url) ?? ""}
        components={{
          p: ({ children }) => <p className="last:mb-0">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-5">{children}</ol>
          ),
          li: ({ children }) => <li>{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold">{children}</strong>
          ),
          code: ({ children }) => <code className={codeClass}>{children}</code>,
          a: ({ href, children }) => {
            const safe = sanitizeLinkUrl(href);
            if (!safe) {
              return <span className="underline decoration-dotted">{children}</span>;
            }
            return (
              <a
                href={safe}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={linkClass}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {cleaned}
      </ReactMarkdown>
    </div>
  );
}
