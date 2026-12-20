import { describe, it, expect } from "vitest";
import { sanitizeReturnTo, DEFAULT_PRIVATE_DESTINATION } from "@/lib/gate/returnTo";

describe("sanitizeReturnTo", () => {
  it("accepts a safe relative path", () => {
    expect(sanitizeReturnTo("/dashboard")).toBe("/dashboard");
    expect(sanitizeReturnTo("/departments/ACD")).toBe("/departments/ACD");
  });
  it("rejects protocol-relative URLs", () => {
    expect(sanitizeReturnTo("//evil.example")).toBe(DEFAULT_PRIVATE_DESTINATION);
  });
  it("rejects absolute URLs", () => {
    expect(sanitizeReturnTo("https://evil.example/")).toBe(DEFAULT_PRIVATE_DESTINATION);
  });
  it("rejects path traversal", () => {
    expect(sanitizeReturnTo("/dashboard/../../etc/passwd")).toBe(DEFAULT_PRIVATE_DESTINATION);
  });
  it("rejects non-string input", () => {
    expect(sanitizeReturnTo(undefined)).toBe(DEFAULT_PRIVATE_DESTINATION);
    expect(sanitizeReturnTo(42)).toBe(DEFAULT_PRIVATE_DESTINATION);
  });
  it("rejects the entrance route to avoid loops", () => {
    expect(sanitizeReturnTo("/")).toBe(DEFAULT_PRIVATE_DESTINATION);
    expect(sanitizeReturnTo("/login")).toBe(DEFAULT_PRIVATE_DESTINATION);
  });
});
