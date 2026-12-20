import { createClient } from "@supabase/supabase-js";
import { required } from "@/lib/env";

/**
 * Supabase-backed attempt tracker so the limit holds across serverless
 * instances. Falls back to a strict in-memory limiter when Supabase isn't
 * configured yet, so local dev works before the DB is provisioned.
 */

const WINDOW_SECONDS = 15 * 60;   // 15-minute sliding window
const MAX_ATTEMPTS = 5;           // after this, cool down
const COOLDOWN_SECONDS = 10 * 60; // 10-minute cooldown

interface AttemptResult {
  allowed: boolean;
  retryAfterSeconds: number;
  recentFailures: number;
}

// --- in-memory fallback ---
type Memo = { failures: number[]; cooldownUntil: number };
const memo = new Map<string, Memo>();

function memoryCheck(now: number, ip: string): AttemptResult {
  const m = memo.get(ip) ?? { failures: [], cooldownUntil: 0 };
  if (now < m.cooldownUntil) {
    return { allowed: false, retryAfterSeconds: Math.ceil((m.cooldownUntil - now) / 1000), recentFailures: m.failures.length };
  }
  const since = now - WINDOW_SECONDS * 1000;
  m.failures = m.failures.filter(t => t >= since);
  memo.set(ip, m);
  return { allowed: m.failures.length < MAX_ATTEMPTS, retryAfterSeconds: 0, recentFailures: m.failures.length };
}

function memoryRecord(now: number, ip: string, success: boolean) {
  const m = memo.get(ip) ?? { failures: [], cooldownUntil: 0 };
  if (success) {
    memo.delete(ip);
    return;
  }
  m.failures.push(now);
  if (m.failures.length >= MAX_ATTEMPTS) {
    m.cooldownUntil = now + COOLDOWN_SECONDS * 1000;
  }
  memo.set(ip, m);
}

// --- Supabase-backed ---
function supabaseAdmin() {
  try {
    const url = required("NEXT_PUBLIC_SUPABASE_URL");
    const key = required("SUPABASE_SERVICE_ROLE_KEY");
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  } catch {
    return null;
  }
}

export async function checkRateLimit(ip: string): Promise<AttemptResult> {
  const now = Date.now();
  const client = supabaseAdmin();
  if (!client) return memoryCheck(now, ip);

  const windowStart = new Date(now - WINDOW_SECONDS * 1000).toISOString();
  const { data, error } = await client
    .from("gate_attempts")
    .select("created_at, succeeded")
    .eq("ip", ip)
    .gte("created_at", windowStart)
    .order("created_at", { ascending: false });

  if (error) {
    // Degrade safely: if the DB call fails, fall back to in-memory limits for this instance.
    return memoryCheck(now, ip);
  }

  const failures = (data ?? []).filter(r => r.succeeded === false);
  const recent = failures.length;

  // Cooldown calculation: if the most recent MAX_ATTEMPTS calls were failures
  // and the oldest of those is within COOLDOWN_SECONDS, deny until it ages out.
  if (recent >= MAX_ATTEMPTS) {
    const nth = failures[MAX_ATTEMPTS - 1];
    const expires = nth ? new Date(nth.created_at).getTime() + COOLDOWN_SECONDS * 1000 : now;
    if (expires > now) {
      return { allowed: false, retryAfterSeconds: Math.ceil((expires - now) / 1000), recentFailures: recent };
    }
  }

  return { allowed: true, retryAfterSeconds: 0, recentFailures: recent };
}

export async function recordAttempt(ip: string, succeeded: boolean) {
  const now = Date.now();
  const client = supabaseAdmin();
  if (!client) {
    memoryRecord(now, ip, succeeded);
    return;
  }
  await client.from("gate_attempts").insert({ ip, succeeded });
}

export const gateLimits = { WINDOW_SECONDS, MAX_ATTEMPTS, COOLDOWN_SECONDS };
