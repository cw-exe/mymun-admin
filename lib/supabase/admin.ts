import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { required } from "@/lib/env";

/**
 * Service-role Supabase client. Bypasses RLS — use only in server code
 * (route handlers, server actions, server components, cron). Never import
 * from a client component.
 *
 * Singleton to avoid re-creating connection pools on every request.
 */
let client: SupabaseClient | null = null;

export function supabaseAdmin(): SupabaseClient {
  if (client) return client;
  const url = required("NEXT_PUBLIC_SUPABASE_URL");
  const key = required("SUPABASE_SERVICE_ROLE_KEY");
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-mymun-client": "admin" } }
  });
  return client;
}
