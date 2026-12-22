import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({
  requireUser: vi.fn(),
}));

import { requireUser } from "@/lib/auth/session";
import { DELETE } from "@/app/api/bots/[id]/route";

describe("DELETE /api/bots/[id] guards", () => {
  it("returns 401 when unauthenticated", async () => {
    vi.mocked(requireUser).mockResolvedValue({ user: null, error: "unauthorized" });
    const req = new NextRequest("http://localhost:3000/api/bots/00000000-0000-0000-0000-000000000001", {
      method: "DELETE",
    });
    const res = await DELETE(req, {
      params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000001" }),
    });
    expect(res.status).toBe(401);
  });

  it("returns 400 for invalid UUID", async () => {
    vi.mocked(requireUser).mockResolvedValue({
      user: { id: "user-1" } as never,
      error: null,
    });
    const req = new NextRequest("http://localhost:3000/api/bots/not-a-uuid", {
      method: "DELETE",
    });
    const res = await DELETE(req, {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });
    expect(res.status).toBe(400);
  });
});
