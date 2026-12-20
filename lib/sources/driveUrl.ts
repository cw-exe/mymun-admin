/**
 * Extract a Google Drive / Sheets file ID from a user-provided URL or raw ID.
 *
 * Only accepts fixed Google hostnames and the long-opaque file ID format.
 * Rejects anything else so pasted phishing links can't be registered as a
 * "source" and cause the sync engine to make unexpected HTTP calls.
 */

const ALLOWED_HOSTS = new Set([
  "docs.google.com",
  "drive.google.com",
  "sheets.google.com"
]);

const ID_RE = /^[A-Za-z0-9_-]{25,}$/;

export interface DriveRef {
  fileId: string;
  rawInput: string;
}

export function parseDriveInput(input: string): { ok: true; ref: DriveRef } | { ok: false; error: string } {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, error: "Paste the workbook's Drive URL or file ID." };

  // Raw file ID?
  if (ID_RE.test(raw)) return { ok: true, ref: { fileId: raw, rawInput: raw } };

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "Not a valid URL or file ID." };
  }

  if (url.protocol !== "https:") return { ok: false, error: "Only https:// Google links are accepted." };
  if (!ALLOWED_HOSTS.has(url.hostname)) {
    return { ok: false, error: `Host "${url.hostname}" is not a Google Drive/Sheets host.` };
  }

  // Patterns:
  //   https://docs.google.com/spreadsheets/d/<ID>/edit
  //   https://drive.google.com/file/d/<ID>/view
  //   https://drive.google.com/open?id=<ID>
  const parts = url.pathname.split("/");
  const dIdx = parts.indexOf("d");
  if (dIdx !== -1 && parts[dIdx + 1]) {
    const candidate = parts[dIdx + 1]!;
    if (ID_RE.test(candidate)) return { ok: true, ref: { fileId: candidate, rawInput: raw } };
  }
  const openId = url.searchParams.get("id");
  if (openId && ID_RE.test(openId)) return { ok: true, ref: { fileId: openId, rawInput: raw } };

  return { ok: false, error: "Could not find a Drive file ID in that URL." };
}
