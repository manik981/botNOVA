import { readFileSync } from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GET as cleanupGet } from "@/app/api/cron/cleanup/route";
import { buildCsv } from "@/lib/security/csv";
import { sanitizeLinkUrl, stripUnsafeHtml } from "@/lib/security/markdown";
import { extractBearerSecretValid } from "@/lib/security/session";

describe("Gate 6: Widget, XSS & Cron Security", () => {
  it("widget.js contains zero innerHTML/outerHTML/document.write and enforces Shadow DOM + lazy iframe + origin check", () => {
    const widgetPath = path.resolve(process.cwd(), "public/widget.js");
    const source = readFileSync(widgetPath, "utf8");

    expect(source).not.toMatch(/\.innerHTML\b/);
    expect(source).not.toMatch(/\.outerHTML\b/);
    expect(source).not.toMatch(/document\.write\b/);
    expect(source).not.toMatch(/insertAdjacentHTML\b/);
    expect(source).toContain("attachShadow");
    expect(source).toContain("display: none");
    expect(source).toContain("event.origin !== appOrigin");
    expect(source).toContain("BOTNOVA_CLOSE");
    expect(source).toContain("__botnovaWidgetMounted");
    expect(source).toContain('sandbox", "allow-scripts allow-same-origin allow-forms"');
    // Lazy-loads iframe src inside openPanel rather than immediately on mount
    expect(source).toContain("if (!frameLoaded)");
  });

  it("Markdown sanitizer strips <script> tags and dangerous link protocols", () => {
    expect(stripUnsafeHtml('Hello <script>alert("xss")</script><b>world</b>')).toBe(
      "Hello world"
    );
    expect(sanitizeLinkUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeLinkUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeLinkUrl("https://example.com/docs")).toBe(
      "https://example.com/docs"
    );
    expect(sanitizeLinkUrl("mailto:support@example.com")).toBe(
      "mailto:support@example.com"
    );
  });

  it("CSV export neutralizes formula injection", () => {
    const csv = buildCsv(
      ["contact", "question"],
      [["=cmd|' /C calc'!A0", "+1+1"]]
    );
    expect(csv).toContain("'=cmd|' /C calc'!A0");
    expect(csv).toContain("'+1+1");
  });

  it("cron cleanup endpoint strictly rejects missing/invalid CRON_SECRET", async () => {
    const prev = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "super-strong-cron-secret-value-1234";
    try {
      expect(
        extractBearerSecretValid("Bearer wrong-secret", process.env.CRON_SECRET)
      ).toBe(false);
      expect(
        extractBearerSecretValid(
          `Bearer ${process.env.CRON_SECRET}`,
          process.env.CRON_SECRET
        )
      ).toBe(true);

      const noAuthReq = new NextRequest("http://localhost:3000/api/cron/cleanup");
      const noAuthRes = await cleanupGet(noAuthReq);
      expect(noAuthRes.status).toBe(401);

      const wrongAuthReq = new NextRequest("http://localhost:3000/api/cron/cleanup", {
        headers: { authorization: "Bearer definitely-not-valid" },
      });
      const wrongAuthRes = await cleanupGet(wrongAuthReq);
      expect(wrongAuthRes.status).toBe(401);
    } finally {
      if (prev === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = prev;
    }
  });
});
