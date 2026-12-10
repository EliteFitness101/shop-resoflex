import { createClient } from "@supabase/supabase-js";

export type OptionalSupabaseIdentity = {
  userId: string | null;
  email: string | null;
};

// Guest checkout remains supported. When a bearer token is supplied, the
// account identity is derived from Supabase claims, never from a client userId.
export async function resolveOptionalSupabaseUser(
  accessToken?: string | null,
): Promise<OptionalSupabaseIdentity> {
  const token = accessToken?.trim();
  if (!token) return { userId: null, email: null };

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("AUTH_VALIDATION_UNAVAILABLE");

  const client = createClient(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getClaims(token);
  const subject = data?.claims?.sub;
  if (error || typeof subject !== "string" || !subject) {
    throw new Error("UNAUTHORIZED");
  }

  return {
    userId: subject,
    email: typeof data.claims.email === "string" ? data.claims.email : null,
  };
}
