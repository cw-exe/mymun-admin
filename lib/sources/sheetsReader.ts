import { google } from "googleapis";
import { JWT } from "google-auth-library";
import { required } from "@/lib/env";
import type { ReadResult, SheetGrid } from "./xlsxReader";

/**
 * Native Google Sheets reader. Used when the file's MIME is
 * `application/vnd.google-apps.spreadsheet` — we can't `alt=media` download
 * those, so we use the Sheets API's values.batchGet to pull raw cell values.
 *
 * Returns the same `ReadResult` shape the XLSX reader produces so the
 * sync orchestrator doesn't care which adapter did the work.
 *
 * `valueRenderOption: UNFORMATTED_VALUE` returns raw values (numbers,
 * booleans, serial dates) — no formula execution on the server side.
 * `dateTimeRenderOption: SERIAL_NUMBER` guarantees dates arrive as serials
 * so `cellToCalendarDate` applies the same 1899-12-30 epoch logic.
 */

const WANTED_TABS = {
  configuration: "Configuration",
  taskRegisterDept: "Task Register",
  taskRegisterSec: "SG & DSG Tasks",
  weeklyReports: "Weekly Reports",
  decisionRegister: "Decision Register",
  riskRegister: "Risk Register",
  approvalTracker: "Approval Tracker",
  meetingActions: "Meeting Action Items"
} as const;

let jwtClient: JWT | null = null;
function getAuth(): JWT {
  if (jwtClient) return jwtClient;
  const b64 = required("GOOGLE_SERVICE_ACCOUNT_KEY_B64");
  const creds = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  if (!creds.client_email || !creds.private_key) {
    throw new Error("Service account JSON is missing client_email or private_key.");
  }
  jwtClient = new JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"]
  });
  return jwtClient;
}

export async function readSheetsWorkbook(fileId: string): Promise<ReadResult> {
  const sheets = google.sheets({ version: "v4", auth: getAuth() });
  const warnings: string[] = [];

  // First list the sheet names so we don't ask for tabs that don't exist
  // (the Sheets API returns an error for missing ranges).
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: fileId,
    includeGridData: false,
    fields: "sheets.properties.title"
  });
  const sheetNames = new Set<string>(
    (meta.data.sheets ?? [])
      .map(s => s.properties?.title)
      .filter((t): t is string => !!t)
  );

  // Build a ranges list for all tabs we care about that are actually present.
  // We request A:Z1000 to capture any used cells; the parsers slice down to the
  // specific rows they need.
  const wantedRanges: Array<{ key: keyof typeof WANTED_TABS; range: string }> = [];
  for (const [key, tabName] of Object.entries(WANTED_TABS) as Array<[keyof typeof WANTED_TABS, string]>) {
    if (sheetNames.has(tabName)) {
      wantedRanges.push({ key, range: `'${tabName}'!A1:Z1000` });
    } else if (key === "configuration") {
      warnings.push(`Missing tab "${tabName}"`);
    }
  }

  if (wantedRanges.length === 0) {
    throw new Error("Workbook contains none of the expected tabs.");
  }

  const res = await sheets.spreadsheets.values.batchGet({
    spreadsheetId: fileId,
    ranges: wantedRanges.map(r => r.range),
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER"
  });

  const byKey: Partial<Record<keyof typeof WANTED_TABS, SheetGrid>> = {};
  (res.data.valueRanges ?? []).forEach((vr, i) => {
    const entry = wantedRanges[i];
    if (!entry) return;
    const tabName = WANTED_TABS[entry.key];
    const rows = (vr.values ?? []) as unknown[][];
    byKey[entry.key] = { tabName, rows };
  });

  if (!(sheetNames.has(WANTED_TABS.taskRegisterDept) || sheetNames.has(WANTED_TABS.taskRegisterSec))) {
    warnings.push(`Missing both "${WANTED_TABS.taskRegisterDept}" and "${WANTED_TABS.taskRegisterSec}"`);
  }

  return {
    configuration: byKey.configuration ?? null,
    taskRegister: byKey.taskRegisterDept ?? byKey.taskRegisterSec ?? null,
    weeklyReports: byKey.weeklyReports ?? null,
    decisionRegister: byKey.decisionRegister ?? null,
    riskRegister: byKey.riskRegister ?? null,
    approvalTracker: byKey.approvalTracker ?? null,
    meetingActions: byKey.meetingActions ?? null,
    warnings
  };
}
