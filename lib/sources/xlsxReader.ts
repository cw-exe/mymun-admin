import * as XLSX from "xlsx";

/**
 * Safe XLSX reader. Uses SheetJS (xlsx) because ExcelJS trips on XLSX files
 * produced by Google Sheets' downloader and Mac Numbers.
 *
 * The brief requires we ignore cached formula results and never execute
 * formulas. SheetJS's `read()` with `cellFormula: false` discards formulas
 * entirely; combined with `cellDates: true` for native Date objects and
 * `cellStyles: false` to avoid parsing styles, we get only the raw cell
 * values we rely on.
 */

export interface SheetGrid {
  tabName: string;
  rows: ReadonlyArray<ReadonlyArray<unknown>>;
}

export interface ReadResult {
  configuration: SheetGrid | null;
  taskRegister: SheetGrid | null;
  weeklyReports: SheetGrid | null;
  decisionRegister: SheetGrid | null;
  riskRegister: SheetGrid | null;
  approvalTracker: SheetGrid | null;
  meetingActions: SheetGrid | null;
  warnings: string[];
}

const WANTED_TABS = {
  configuration: "Configuration",
  taskRegisterDept: "Task Register",
  taskRegisterSec: "SG & DSG Tasks",
  weeklyReports: "Weekly Reports",
  decisionRegister: "Decision Register",
  riskRegister: "Risk Register",
  approvalTracker: "Approval Tracker",
  meetingActions: "Meeting Action Items"
};

export async function readWorkbook(buffer: Buffer): Promise<ReadResult> {
  const warnings: string[] = [];

  // Magic-byte check — fail fast if Drive returned HTML (auth redirect) or
  // a native-Sheets error payload instead of real XLSX bytes.
  if (buffer.byteLength < 4) {
    throw new Error(`Downloaded file is empty or truncated (${buffer.byteLength} bytes).`);
  }
  const magic = buffer.subarray(0, 4);
  const isZip = magic[0] === 0x50 && magic[1] === 0x4b && (magic[2] === 0x03 || magic[2] === 0x05 || magic[2] === 0x07);
  if (!isZip) {
    const head = buffer.subarray(0, Math.min(200, buffer.byteLength)).toString("utf8");
    const preview = head.replace(/\s+/g, " ").slice(0, 160);
    throw new Error(
      `Downloaded bytes are not an XLSX archive. First 4 bytes: ${Array.from(magic).map(b => b.toString(16).padStart(2, "0")).join(" ")}. Preview: ${preview}`
    );
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, {
      type: "buffer",
      cellDates: true,      // return Date objects for calendar dates
      cellFormula: false,   // never execute, never store formulas
      cellHTML: false,
      cellStyles: false,
      dense: false
    });
  } catch (e) {
    throw new Error(`SheetJS could not parse the workbook: ${(e as Error).message}`);
  }

  const availableTabs = wb.SheetNames;
  if (!availableTabs || availableTabs.length === 0) {
    throw new Error("Workbook parsed but contains no worksheets.");
  }

  const grid = (tabName: string): SheetGrid | null => {
    if (!availableTabs.includes(tabName)) return null;
    const ws = wb.Sheets[tabName];
    if (!ws) return null;

    // sheet_to_json with header: 1 returns array-of-arrays.
    // defval: null preserves empty cells as null so column indices align.
    // raw: true returns unformatted values (numbers stay numeric, dates stay Date).
    // blankrows: true keeps blank rows so our row-based parsing works.
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: null,
      raw: true,
      blankrows: true
    });
    return { tabName, rows: rows as ReadonlyArray<ReadonlyArray<unknown>> };
  };

  const config = grid(WANTED_TABS.configuration);
  const dept = grid(WANTED_TABS.taskRegisterDept);
  const sec = grid(WANTED_TABS.taskRegisterSec);
  const reports = grid(WANTED_TABS.weeklyReports);
  const decision = grid(WANTED_TABS.decisionRegister);
  const risk = grid(WANTED_TABS.riskRegister);
  const approval = grid(WANTED_TABS.approvalTracker);
  const meeting = grid(WANTED_TABS.meetingActions);

  if (!config) warnings.push(`Missing tab "${WANTED_TABS.configuration}"`);
  if (!dept && !sec) warnings.push(`Missing both "${WANTED_TABS.taskRegisterDept}" and "${WANTED_TABS.taskRegisterSec}"`);

  return {
    configuration: config,
    taskRegister: dept ?? sec,
    weeklyReports: reports,
    decisionRegister: decision,
    riskRegister: risk,
    approvalTracker: approval,
    meetingActions: meeting,
    warnings
  };
}

export { WANTED_TABS };
