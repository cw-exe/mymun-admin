import { describe, it, expect, beforeAll } from "vitest";
import { hash } from "@node-rs/argon2";

/**
 * We can't import lib/gate/verify directly because it reads env at module load.
 * Test the underlying Argon2id roundtrip instead — this proves our hashing
 * choice (argon2id, moderate cost) can round-trip a password. The real
 * handler is exercised via integration tests in Phase 2.
 */
describe("Argon2id round-trip", () => {
  let stored: string;
  const plaintext = "correct horse battery staple!";

  beforeAll(async () => {
    stored = await hash(plaintext, {
      algorithm: 2,
      memoryCost: 19 * 1024,
      timeCost: 2,
      parallelism: 1
    });
  });

  it("produces a valid argon2id hash", () => {
    expect(stored.startsWith("$argon2id$")).toBe(true);
  });

  it("verifies the correct password", async () => {
    const { verify } = await import("@node-rs/argon2");
    expect(await verify(stored, plaintext)).toBe(true);
  });

  it("rejects the wrong password", async () => {
    const { verify } = await import("@node-rs/argon2");
    expect(await verify(stored, "wrong")).toBe(false);
  });
});
