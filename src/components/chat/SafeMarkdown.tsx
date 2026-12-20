"use client";

import ReactMarkdown from "react-markdown";
import { sanitizeLinkUrl, stripUnsafeHtml } from "@/lib/security/markdown";

interface SafeMarkdownProps {
  content: string;
}

/**
 * XSS-safe Markdown renderer:
 * - Strips raw HTML prior to parsing
 * - Never enables rehype-raw
 * - Strictly allowlists https:, http:, and mailto: link protocols
 */
export function SafeMarkdown({ content }: SafeMarkdownProps) {
  const cleaned = stripUnsafeHtml(content);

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
          code: ({ children }) => (
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800">
              {children}
            </code>
          ),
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
                className="font-medium text-[#0f5c4d] underline decoration-[#0f5c4d]/40 hover:decoration-[#0f5c4d]"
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
