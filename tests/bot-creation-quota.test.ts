import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({
  requireUser: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

import { requireUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { summarizeCreationQuota } from "@/lib/bots/creation-quota";
import { POST } from "@/app/api/bots/route";

describe("Rolling 29-day bot creation quota (3 bots max)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts creations inside 29 days and resets slots older than 29 days", () => {
    const now = Date.parse("2026-12-22T12:00:00.000Z");
    const dayMs = 24 * 60 * 60 * 1000;

    // 1 creation 30 days ago (expired) + 2 within last 29 days => 2 used, 1 remaining
    const events = [
      new Date(now - 30 * dayMs).toISOString(),
      new Date(now - 20 * dayMs).toISOString(),
      new Date(now - 5 * dayMs).toISOString(),
    ];

    const quota = summarizeCreationQuota(events, now, 3, 29);
    expect(quota.used).toBe(2);
    expect(quota.remaining).toBe(1);
    expect(quota.windowDays).toBe(29);
    expect(quota.resetAt).toBe(new Date(now - 20 * dayMs + 29 * dayMs).toISOString());

    // Exact 29d boundary is expired (window uses strict > cutoff)
    const exactBoundary = [new Date(now - 29 * dayMs).toISOString()];
    const afterReset = summarizeCreationQuota(exactBoundary, now, 3, 29);
    expect(afterReset.used).toBe(0);
    expect(afterReset.remaining).toBe(3);
    expect(afterReset.resetAt).toBeNull();
  });

  it("blocks 4th bot creation with 403 even when active bots count is 0 (create-then-delete)", async () => {
    vi.mocked(requireUser).mockResolvedValue({
      user: { id: "user-123" } as never,
      error: null,
    });

    // Active bots count = 0 (user deleted all previous bots)
    const headEq2 = vi.fn().mockResolvedValue({ count: 0, error: null });
    const headEq1 = vi.fn().mockReturnValue({ eq: headEq2 });
    const selectHead = vi.fn().mockReturnValue({ eq: headEq1 });
    vi.mocked(createSupabaseServerClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: selectHead }),
    } as never);

    // Postgres RPC says 3/3 already created in the last 29 days
    const resetIso = "2027-01-10T12:00:00.000Z";
    vi.mocked(createSupabaseAdminClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: [
          {
            allowed: false,
            event_id: null,
            used: 3,
            quota_limit: 3,
            remaining: 0,
            reset_at: resetIso,
          },
        ],
        error: null,
      }),
    } as never);

    const req = new NextRequest("http://localhost:3000/api/bots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Fourth Attempt Bot" }),
    });

    const res = await POST(req);
    const json = (await res.json()) as { error?: string };
    expect(res.status).toBe(403);
    expect(json.error).toContain("3 bots every 29 days");
  });

  it("refunds reserved creation event if bot insert fails", async () => {
    vi.mocked(requireUser).mockResolvedValue({
      user: { id: "user-456" } as never,
      error: null,
    });

    const headEq2 = vi.fn().mockResolvedValue({ count: 0, error: null });
    const headEq1 = vi.fn().mockReturnValue({ eq: headEq2 });
    const selectHead = vi.fn().mockReturnValue({ eq: headEq1 });

    const single = vi.fn().mockResolvedValue({ data: null, error: { message: "insert failed" } });
    const insertSelect = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select: insertSelect });

    vi.mocked(createSupabaseServerClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: selectHead, insert }),
    } as never);

    const deleteEq = vi.fn().mockResolvedValue({ error: null });
    const deleteFn = vi.fn().mockReturnValue({ eq: deleteEq });

    vi.mocked(createSupabaseAdminClient).mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: [
          {
            allowed: true,
            event_id: "evt-temp-1",
            used: 1,
            quota_limit: 3,
            remaining: 2,
            reset_at: "2027-01-20T12:00:00.000Z",
          },
        ],
        error: null,
      }),
      from: vi.fn().mockReturnValue({ delete: deleteFn }),
    } as never);

    const req = new NextRequest("http://localhost:3000/api/bots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Failing Bot" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
    expect(deleteEq).toHaveBeenCalledWith("id", "evt-temp-1");
  });
});
