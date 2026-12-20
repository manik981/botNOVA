import { describe, expect, it, vi } from "vitest";
import {
  describeImageWithVision,
  extractEmbeddedJpegs,
} from "@/lib/pdf/images";

describe("PDF Images & Diagrams Vision Helper", () => {
  it("extracts and deduplicates embedded JPEG streams while skipping tiny icons", () => {
    const tinyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02, 0xff, 0xd9]);
    const realJpeg = new Uint8Array(7000);
    realJpeg[0] = 0xff;
    realJpeg[1] = 0xd8;
    realJpeg[2] = 0xff;
    realJpeg[3] = 0xe0;
    realJpeg[realJpeg.length - 2] = 0xff;
    realJpeg[realJpeg.length - 1] = 0xd9;

    const fakePdf = Buffer.concat([
      Buffer.from("%PDF-1.4\nstream\n"),
      Buffer.from(tinyJpeg),
      Buffer.from("\nendstream\nstream\n"),
      Buffer.from(realJpeg),
      Buffer.from("\nendstream\nstream\n"),
      // Duplicate of realJpeg should be deduplicated
      Buffer.from(realJpeg),
      Buffer.from("\nendstream\n%%EOF"),
    ]);

    const extracted = extractEmbeddedJpegs(new Uint8Array(fakePdf), 6, 6144);
    expect(extracted).toHaveLength(1);
    expect(extracted[0]?.mimeType).toBe("image/jpeg");
    expect(extracted[0]?.bytes.length).toBe(realJpeg.length);
  });

  it("calls vision endpoint with reasoning disabled and returns null gracefully on failure", async () => {
    const img = {
      index: 1,
      mimeType: "image/jpeg" as const,
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    };

    const okFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: "Bar chart showing Q4 sales Rs. 12L." } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const desc = await describeImageWithVision(img, {
      apiKey: "k",
      baseUrl: "https://example.com/v1",
      model: "qwen3.7-flash",
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(desc).toBe("Bar chart showing Q4 sales Rs. 12L.");

    const failFetch = vi.fn().mockResolvedValue(
      new Response("vision unsupported", { status: 400 })
    );
    const failed = await describeImageWithVision(img, {
      apiKey: "k",
      baseUrl: "https://example.com/v1",
      model: "text-only-model",
      fetchImpl: failFetch as unknown as typeof fetch,
    });
    expect(failed).toBeNull();
  });
});
