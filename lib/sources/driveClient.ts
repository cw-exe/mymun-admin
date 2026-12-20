import { google } from "googleapis";
import { JWT } from "google-auth-library";
import { required } from "@/lib/env";

/**
 * Google Drive client used to read workbooks the service account has been
 * shared on as Viewer. Scope is deliberately `drive.readonly` only — we
 * cannot write back to Drive from this app.
 */

let jwtClient: JWT | null = null;

function getAuth(): JWT {
  if (jwtClient) return jwtClient;
  const b64 = required("GOOGLE_SERVICE_ACCOUNT_KEY_B64");
  let credentials: { client_email?: string; private_key?: string };
  try {
    credentials = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY_B64 is not valid base64 JSON. Re-run the GCP setup steps.");
  }
  if (!credentials.client_email || !credentials.private_key) {
    throw new Error("Service account JSON is missing client_email or private_key.");
  }
  jwtClient = new JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: [
      "https://www.googleapis.com/auth/drive.readonly",
      "https://www.googleapis.com/auth/spreadsheets.readonly"
    ]
  });
  return jwtClient;
}

/** Service account email, surfaced so Settings can display "share with:". */
export function serviceAccountEmail(): string | null {
  try {
    const b64 = required("GOOGLE_SERVICE_ACCOUNT_KEY_B64");
    const creds = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
    return creds.client_email ?? null;
  } catch {
    return null;
  }
}

export interface DriveFileMetadata {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  modifiedTime: string;
}

export async function getFileMetadata(fileId: string): Promise<DriveFileMetadata> {
  const drive = google.drive({ version: "v3", auth: getAuth() });
  const res = await drive.files.get({
    fileId,
    fields: "id,name,mimeType,size,modifiedTime"
  });
  const d = res.data;
  if (!d.id || !d.name || !d.mimeType) {
    throw new Error("Drive returned an incomplete metadata response.");
  }
  return {
    id: d.id,
    name: d.name,
    mimeType: d.mimeType,
    size: d.size ? Number(d.size) : null,
    modifiedTime: d.modifiedTime ?? new Date().toISOString()
  };
}

/** Maximum XLSX download size. Guards against memory exhaustion. */
export const MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024; // 20 MiB

export async function downloadXlsx(fileId: string, declaredSize: number | null): Promise<Buffer> {
  if (declaredSize !== null && declaredSize > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Workbook is ${Math.round(declaredSize / 1024 / 1024)} MiB, exceeds the ${Math.round(MAX_DOWNLOAD_BYTES / 1024 / 1024)} MiB sync limit.`);
  }
  const drive = google.drive({ version: "v3", auth: getAuth() });
  const res = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "arraybuffer" }
  );
  const buf = Buffer.from(res.data as ArrayBuffer);
  if (buf.byteLength > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Workbook exceeds ${Math.round(MAX_DOWNLOAD_BYTES / 1024 / 1024)} MiB download limit.`);
  }
  return buf;
}

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const NATIVE_SHEETS_MIME = "application/vnd.google-apps.spreadsheet";
export const XLSM_MIME = "application/vnd.ms-excel.sheet.macroenabled.12";
