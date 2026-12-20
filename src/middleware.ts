import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PUBLIC_BOT_ID_REGEX } from "@/lib/constants";
import { buildFrameAncestorsCsp } from "@/lib/security/domains";

async function fetchAllowedDomainsForEmbed(publicBotId: string): Promise<string[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !secretKey) {
    return [];
  }

  try {
    const endpoint = `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/bots?public_bot_id=eq.${encodeURIComponent(publicBotId)}&select=allowed_domains&limit=1`;
    const headers: Record<string, string> = {
      apikey: secretKey,
      Accept: "application/json",
    };
    // Only send Authorization: Bearer for legacy JWT service_role keys;
    // new sb_secret_* keys are non-JWTs and belong strictly in the apikey header.
    if (secretKey.startsWith("eyJ")) {
      headers.Authorization = `Bearer ${secretKey}`;
    }

    const res = await fetch(endpoint, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });

    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ allowed_domains?: unknown }>;
    const first = rows[0];
    if (!first || !Array.isArray(first.allowed_domains)) return [];
    return first.allowed_domains.filter(
      (item): item is string => typeof item === "string"
    );
  } catch {
    // Fail closed to 'self' only if lookup times out or errors
    return [];
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Dynamic CSP frame-ancestors on /embed/[botId]
  if (pathname.startsWith("/embed/")) {
    const botId = pathname.slice("/embed/".length).split("/")[0] ?? "";
    const allowedDomains = PUBLIC_BOT_ID_REGEX.test(botId)
      ? await fetchAllowedDomainsForEmbed(botId)
      : [];

    const response = NextResponse.next();
    response.headers.set(
      "Content-Security-Policy",
      buildFrameAncestorsCsp(allowedDomains)
    );
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    return response;
  }

  // 2. Refresh Supabase SSR session & protect /dashboard routes
  if (pathname.startsWith("/dashboard")) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabasePublicKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabasePublicKey) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("reason", "setup");
      return NextResponse.redirect(loginUrl);
    }

    let response = NextResponse.next({
      request: {
        headers: request.headers,
      },
    });

    const supabase = createServerClient(supabaseUrl, supabasePublicKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>
        ) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/embed/:path*", "/dashboard/:path*"],
};
