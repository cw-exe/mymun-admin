/**
 * Only accept same-origin, relative paths that start with "/" and don't
 * try to escape via "//" (protocol-relative) or "/..". Anything else
 * falls back to the default private destination.
 */
export const DEFAULT_PRIVATE_DESTINATION = "/dashboard";

export function sanitizeReturnTo(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_PRIVATE_DESTINATION;
  const s = raw.trim();
  if (!s.startsWith("/")) return DEFAULT_PRIVATE_DESTINATION;
  if (s.startsWith("//")) return DEFAULT_PRIVATE_DESTINATION;
  if (s.includes("/../") || s.endsWith("/..")) return DEFAULT_PRIVATE_DESTINATION;
  if (s === "/") return DEFAULT_PRIVATE_DESTINATION;
  // Reject the entrance route — avoid loops.
  if (s === "/login" || s === "/logout") return DEFAULT_PRIVATE_DESTINATION;
  return s;
}
