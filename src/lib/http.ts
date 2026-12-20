import { NextResponse } from "next/server";
import { EnvConfigError } from "@/lib/env";

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json(
    { error: message, ...(extra ?? {}) },
    { status }
  );
}

export function handleUnexpectedRouteError(err: unknown, fallbackMessage = "Internal server error.") {
  if (err instanceof EnvConfigError) {
    return jsonError("Server configuration incomplete. Check environment variables.", 503);
  }
  // Never leak raw error stacks, SQL details, or upstream keys to clients
  console.error("[BotNova API Error]", err instanceof Error ? err.name : "UnknownError");
  return jsonError(fallbackMessage, 500);
}

export function safeFileName(original: string): string {
  const base = original.split(/[\\/]/).pop() ?? "document.pdf";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_");
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "document.pdf";
}

export function withCorsHeaders(response: NextResponse, allowedOrigin: string | null): NextResponse {
  if (allowedOrigin) {
    response.headers.set("Access-Control-Allow-Origin", allowedOrigin);
    response.headers.set("Vary", "Origin");
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type");
  }
  return response;
}
