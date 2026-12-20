import { z } from "zod";
import { cellToCalendarDate, type CalendarDate } from "@/lib/dates";
import { CONFIG_KEYS, SCHEMA_VERSION } from "@/lib/constants/sheets-contract";
import type { DepartmentId } from "@/lib/constants/departments";
import { DEPARTMENTS } from "@/lib/constants/departments";

export interface SourceConfig {
  schemaVersion: string;
  project: string;
  departmentId: DepartmentId;
  departmentName: string;
  responsibleRole: string;
  planningStart: CalendarDate | null;
  planningEnd: CalendarDate | null;
  confirmedConferenceStart: CalendarDate | null;
  confirmedConferenceEnd: CalendarDate | null;
  asOfOverride: CalendarDate | null;
  taskSourceTab: "Task Register" | "SG & DSG Tasks";
  taskIdPrefix: string;
  taskRows: number;
  reportingWeek: string;
  timelineCapacity: number;
}

export interface ConfigValidationIssue {
  cell: string;
  key: string;
  message: string;
  severity: "error" | "warning";
}

export interface ConfigReadResult {
  config: SourceConfig | null;
  issues: ConfigValidationIssue[];
}

/**
 * Parse Configuration!B5:C22. `rows` is a 2-D array of [labelCell, valueCell]
 * exactly as returned by the Sheets API — 18 rows, B5–B22 and C5–C22.
 *
 * Validation enforces the brief's rules: label names must match (never trust
 * position alone), the department ID must be known and match the source
 * being configured, planning window must be ordered, and confirmed conference
 * dates are optional but ordered when both present.
 */
export function parseConfiguration(
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  expectedDepartmentId: DepartmentId
): ConfigReadResult {
  const issues: ConfigValidationIssue[] = [];
  const byRow: Record<number, { label: string; value: unknown }> = {};

  for (let i = 0; i < 18; i++) {
    const cellRow = 5 + i;
    const row = rows[i] ?? [];
    const label = String(row[0] ?? "").trim();
    const value = row[1];
    byRow[cellRow] = { label, value };
  }

  // Rows 15, 16, 22 are sheet-side formulas (per brief section 4.1) — their
  // values are never consumed by the application, so label drift there is a
  // warning, not a hard failure.
  const SHEET_FORMULA_ROWS = new Set<number>([15, 16, 22]);

  const expectLabel = (rowNum: number, expected: string) => {
    const entry = byRow[rowNum];
    if (!entry || entry.label !== expected) {
      const severity: "warning" | "error" = SHEET_FORMULA_ROWS.has(rowNum) ? "warning" : "error";
      issues.push({
        cell: `B${rowNum}`,
        key: expected,
        severity,
        message: `Expected label "${expected}" in B${rowNum}, got "${entry?.label ?? "(empty)"}". Source may be outdated.`
      });
      return severity !== "error";
    }
    return true;
  };

  let ok = true;
  for (const [cellKey, expected] of Object.entries(CONFIG_KEYS)) {
    const rowNum = parseInt(cellKey.slice(1), 10);
    if (!expectLabel(rowNum, expected)) ok = false;
  }

  const read = (rowNum: number) => byRow[rowNum]?.value;
  const schemaVersion = String(read(5) ?? "").trim();
  if (schemaVersion !== SCHEMA_VERSION) {
    issues.push({
      cell: "C5",
      key: "Schema version",
      severity: "error",
      message: `Schema version ${schemaVersion || "(missing)"} does not match expected ${SCHEMA_VERSION}.`
    });
    ok = false;
  }

  const project = String(read(6) ?? "").trim();
  const departmentId = String(read(7) ?? "").trim() as DepartmentId;
  const departmentName = String(read(8) ?? "").trim();
  const responsibleRole = String(read(9) ?? "").trim();

  if (!DEPARTMENTS.some(d => d.id === departmentId)) {
    issues.push({ cell: "C7", key: "Department ID", severity: "error", message: `Unknown department ID "${departmentId}".` });
    ok = false;
  } else if (departmentId !== expectedDepartmentId) {
    issues.push({
      cell: "C7", key: "Department ID", severity: "error",
      message: `Workbook declares department ${departmentId} but is registered as ${expectedDepartmentId}. Source IDs may be swapped.`
    });
    ok = false;
  }

  const planningStart = cellToCalendarDate(read(10));
  const planningEnd = cellToCalendarDate(read(11));
  if (planningStart && planningEnd && planningStart > planningEnd) {
    issues.push({ cell: "C11", key: "Planning end", severity: "error", message: "Planning end precedes planning start." });
    ok = false;
  }

  const confirmedStart = cellToCalendarDate(read(12));
  const confirmedEnd = cellToCalendarDate(read(13));
  if (confirmedStart && confirmedEnd && confirmedStart > confirmedEnd) {
    issues.push({ cell: "C13", key: "Confirmed conference end", severity: "error", message: "Confirmed end precedes confirmed start." });
    ok = false;
  }

  const asOfOverride = cellToCalendarDate(read(14));

  const tab = String(read(17) ?? "").trim();
  const allowedTab = departmentId === "SEC" ? "SG & DSG Tasks" : "Task Register";
  if (tab !== allowedTab) {
    issues.push({
      cell: "C17", key: "Task source tab", severity: "error",
      message: `Expected task source tab "${allowedTab}" for ${departmentId}, got "${tab}".`
    });
    ok = false;
  }

  const taskIdPrefix = String(read(18) ?? "").trim();
  if (!taskIdPrefix.endsWith("-")) {
    issues.push({
      cell: "C18", key: "Task ID prefix", severity: "warning",
      message: `Task ID prefix "${taskIdPrefix}" does not end with "-"; expected pattern like "${departmentId}-".`
    });
  }

  const taskRowsRaw = read(19);
  const taskRows = typeof taskRowsRaw === "number" ? taskRowsRaw : parseInt(String(taskRowsRaw ?? ""), 10);
  if (!Number.isFinite(taskRows) || taskRows <= 0) {
    issues.push({ cell: "C19", key: "Task rows", severity: "error", message: "Task rows must be a positive integer." });
    ok = false;
  }

  const reportingWeek = String(read(20) ?? "").trim();

  const capacityRaw = read(21);
  const timelineCapacity = typeof capacityRaw === "number" ? capacityRaw : parseInt(String(capacityRaw ?? ""), 10);
  if (!Number.isFinite(timelineCapacity) || timelineCapacity <= 0) {
    issues.push({ cell: "C21", key: "Timeline capacity", severity: "error", message: "Timeline capacity must be a positive integer." });
    ok = false;
  }

  if (!ok) return { config: null, issues };

  const config: SourceConfig = {
    schemaVersion,
    project,
    departmentId,
    departmentName,
    responsibleRole,
    planningStart,
    planningEnd,
    confirmedConferenceStart: confirmedStart,
    confirmedConferenceEnd: confirmedEnd,
    asOfOverride,
    taskSourceTab: tab as SourceConfig["taskSourceTab"],
    taskIdPrefix,
    taskRows,
    reportingWeek,
    timelineCapacity
  };

  // Validate the finished config with zod as a belt-and-braces check.
  const schema = z.object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    project: z.string().min(1),
    departmentId: z.string().min(1),
    departmentName: z.string().min(1),
    responsibleRole: z.string(),
    taskRows: z.number().int().positive(),
    timelineCapacity: z.number().int().positive()
  });
  schema.parse({
    schemaVersion, project, departmentId, departmentName,
    responsibleRole, taskRows, timelineCapacity
  });

  return { config, issues };
}
