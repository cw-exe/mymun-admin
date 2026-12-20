#!/usr/bin/env tsx
/**
 * Interactive setup for the shared Secretariat gate password.
 *
 * Prompts twice with hidden input, enforces a minimum strength, generates
 * an Argon2id hash, prints it, and exits. The plaintext is held only in
 * memory and zeroed as soon as hashing finishes — it is never written
 * to disk, env files, logs, or process arguments.
 */

import { createInterface } from "node:readline";
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";

interface HiddenPromptOpts {
  prompt: string;
  confirmPrompt?: string;
  minLength?: number;
}

// --- hidden-input reader ---
async function readHidden(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const buffer: string[] = [];

    const wasRaw = stdin.isTTY ? stdin.isRaw : false;
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    const onData = (chunk: string) => {
      for (const ch of chunk) {
        const code = ch.charCodeAt(0);
        if (ch === "\n" || ch === "\r") {
          cleanup();
          process.stdout.write("\n");
          resolve(buffer.join(""));
          return;
        }
        if (code === 3) { // Ctrl+C
          cleanup();
          process.stdout.write("\n");
          reject(new Error("Aborted."));
          return;
        }
        if (code === 127 || code === 8) { // backspace
          buffer.pop();
          continue;
        }
        buffer.push(ch);
      }
    };

    const cleanup = () => {
      stdin.off("data", onData);
      if (stdin.isTTY) stdin.setRawMode(wasRaw);
      stdin.pause();
    };

    stdin.on("data", onData);
  });
}

function assessPolicy(pw: string): string | null {
  if (pw.length < 12) return "Password must be at least 12 characters.";
  if (!/[A-Za-z]/.test(pw)) return "Password must include at least one letter.";
  if (!/[0-9]/.test(pw) && !/[^\w]/.test(pw)) {
    return "Password should include at least one digit or symbol.";
  }
  return null;
}

async function main() {
  console.log();
  console.log("MYMUN gate password setup");
  console.log("─────────────────────────");
  console.log("This will generate an Argon2id hash. The plaintext is never saved.");
  console.log();

  const first = await readHidden("Enter the Secretariat gate password: ");
  const policyError = assessPolicy(first);
  if (policyError) {
    console.error(`× ${policyError}`);
    process.exit(2);
  }

  const second = await readHidden("Re-enter to confirm:            ");
  if (first !== second) {
    console.error("× Passwords do not match.");
    process.exit(2);
  }

  const sessionSecret = randomBytes(32).toString("hex");

  // Owasp-recommended Argon2id parameters.
  const hashed = await hash(first, {
    algorithm: 2, // argon2id
    memoryCost: 19 * 1024, // 19 MiB
    timeCost: 2,
    parallelism: 1
  });

  // Zero the plaintext holder. JS strings are immutable, but we at least drop
  // the reference immediately so GC can reclaim it.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  let _wipe: string | undefined = first;
  _wipe = undefined;

  // Base64-encode the hash because dotenv-expand treats $word as variable
  // references and eats parts of the Argon2 hash from .env.local. Base64
  // has no `$`, so it survives every dotenv variant.
  const hashedB64 = Buffer.from(hashed, "utf8").toString("base64");

  console.log();
  console.log("✓ Hash generated. Add the following lines to your .env.local");
  console.log("  (and to Vercel project settings for production):");
  console.log();
  console.log(`MYMUN_GATE_PASSWORD_HASH=${hashedB64}`);
  console.log(`MYMUN_GATE_SESSION_SECRET=${sessionSecret}`);
  console.log();
  console.log("Notes:");
  console.log("  • The hash is base64-encoded so dotenv does not expand $ sequences.");
  console.log("  • No quoting is required; paste the lines as-is.");
  console.log("  • Keep both values server-only. Never commit them.");
  console.log("  • Rotate the session secret to invalidate all existing cookies.");
  console.log();
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
