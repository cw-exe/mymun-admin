import { z } from "zod";

/**
 * Server-side environment. Validated at module load. Each var is required
 * for its respective subsystem; missing values cause `required()` to throw,
 * which the caller translates into "fail closed" at the HTTP boundary.
 *
 * Next.js loads `KEY=` from .env as the empty string `""`, not undefined,
 * so every optional field is preprocessed to treat empties as absent.
 */
const nonEmpty = (schema: z.ZodType) => z.preprocess(v => (v === "" ? undefined : v), schema.optional());

const schema = z.object({
  // Gate password — Argon2id hash only. Plaintext is NEVER in env or source.
  MYMUN_GATE_PASSWORD_HASH: nonEmpty(z.string().min(1)),
  // 32-byte random for iron-session cookie encryption. Rotate via re-issue.
  MYMUN_GATE_SESSION_SECRET: nonEmpty(z.string().min(32)),

  // Supabase (service_role used only in server routes).
  NEXT_PUBLIC_SUPABASE_URL: nonEmpty(z.string().url()),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: nonEmpty(z.string().min(1)),
  SUPABASE_SERVICE_ROLE_KEY: nonEmpty(z.string().min(1)),

  // Public site link shown on the entrance page.
  NEXT_PUBLIC_PUBLIC_SITE_URL: z.preprocess(
    v => (v === "" || v === undefined ? "https://malaysiayouthmun.com/" : v),
    z.string().url()
  ),

  // Security + runtime
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Secret token for authenticated scheduled sync route.
  MYMUN_SCHEDULED_SYNC_SECRET: nonEmpty(z.string().min(32)),

  // Base64-encoded Google service-account JSON. The service account must have
  // read-only Drive access and must be shared as Viewer on each workbook.
  GOOGLE_SERVICE_ACCOUNT_KEY_B64: nonEmpty(z.string().min(100))
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Don't log the raw issues — they can echo env values. Summarise field names only.
  const missing = parsed.error.issues.map(i => i.path.join(".")).join(", ");
  throw new Error(`Invalid environment configuration: ${missing}`);
}

export const env = parsed.data;

/**
 * Throw a meaningful error if a required var is missing. Use at the HTTP
 * handler level to translate to a 503/500 that logs server-side and tells
 * the user "service misconfigured — contact the administrator" without
 * leaking which variable is missing.
 */
export function required<K extends keyof typeof env>(key: K): NonNullable<(typeof env)[K]> {
  const v = env[key];
  if (v === undefined || v === null || v === "") {
    throw new Error(`Required environment variable is not configured: ${String(key)}`);
  }
  return v as NonNullable<(typeof env)[K]>;
}
