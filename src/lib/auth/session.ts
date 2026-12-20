import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

/**
 * Isolated auth boundary so Phase 2 Google OAuth can plug in
 * without modifying route handlers, database schema, or RLS policies.
 */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<
  { user: User; error: null } | { user: null; error: "unauthorized" }
> {
  const user = await getCurrentUser();
  if (!user) {
    return { user: null, error: "unauthorized" };
  }
  return { user, error: null };
}
