import { verify } from "@node-rs/argon2";
import { required } from "@/lib/env";

/**
 * Normalise the stored hash. We accept two forms:
 *   1. Raw: `$argon2id$v=19$m=…$…$…` — works only if dotenv-expand's variable
 *      expansion can be avoided (very fragile; each `$word` gets eaten).
 *   2. Base64 of the raw hash — the default from `setup:gate-password`, since
 *      base64 never contains `$` and survives any .env parser intact.
 */
function decodeStoredHash(raw: string): string {
  if (raw.startsWith("$argon2id$")) return raw;
  try {
    const decoded = Buffer.from(raw, "base64").toString("utf8");
    if (decoded.startsWith("$argon2id$")) return decoded;
  } catch {
    // fall through
  }
  throw new Error(
    "Stored gate password hash is not a recognised format. Re-run `npm run setup:gate-password` and paste the emitted MYMUN_GATE_PASSWORD_HASH line."
  );
}

/**
 * Verify a submitted gate password against the stored Argon2id hash.
 *
 * Fails closed: if the hash env var is missing, we throw rather than
 * silently accept. The route handler catches and returns a 503 so
 * misconfiguration cannot be mistaken for a wrong password by an attacker.
 *
 * `@node-rs/argon2.verify` is constant-time for the length of the hash.
 */
export async function verifyGatePassword(submitted: string): Promise<boolean> {
  const stored = decodeStoredHash(required("MYMUN_GATE_PASSWORD_HASH"));
  if (typeof submitted !== "string" || submitted.length === 0) return false;
  try {
    return await verify(stored, submitted);
  } catch {
    throw new Error("Stored gate password hash is invalid. Re-run npm run setup:gate-password.");
  }
}
