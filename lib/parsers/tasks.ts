import { cellToCalendarDate, type CalendarDate, isCalendarDate } from "@/lib/dates";
import {
  PRIORITIES, STATUSES, TASK_HEADERS_B_TO_T, TASK_INPUT_RANGE,
  type Priority, type Status
} from "@/lib/constants/sheets-contract";

export type MilestoneFlag = "Yes" | "No";

/** Effective progress semantics — brief section 4.2. */
export type EffectiveProgress =
  | { kind: "known"; value: number }
  | { kind: "unknown"; reason: "status_missing" | "progress_missing" | "progress_invalid" | "status_invalid" };

export interface ParsedTask {
  taskId: string;
  title: string;
  owner: string;
  startDate: CalendarDate | null;
  dueDate: CalendarDate | null;
  priority: Priority | null;
  milestone: MilestoneFlag | null;
  status: Status;
  rawProgress: number | null;
  effectiveProgress: EffectiveProgress;
  dependencyIds: string[];
  evidenceUrl: string | null;
  blockerNote: string | null;
  lastUpdated: CalendarDate | null;
  completedOn: CalendarDate | null;
  sourceRow: number;
  warnings: string[];
}

export interface TaskIssue {
  kind:
    | "duplicate_id"
    | "missing_id"
    | "missing_title"
    | "missing_owner"
    | "invalid_status"
    | "invalid_progress"
    | "contradictory_progress"
    | "reversed_dates"
    | "completed_without_date"
    | "completion_before_start"
    | "completion_after_asof"
    | "future_last_updated"
    | "self_dependency"
    | "invalid_dependency_id"
    | "header_mismatch"
    | "prefix_mismatch";
  taskId?: string;
  sourceRow?: number;
  message: string;
}

export interface TaskReadResult {
  tasks: ParsedTask[];
  issues: TaskIssue[];
  quarantinedRows: number[];
  /** True if provenance of some rows is ambiguous (duplicates), so scoring should be labelled provisional. */
  provisional: boolean;
}

export interface ParseOpts {
  /** Expected prefix from Configuration C18 (e.g. "ACD-"). */
  taskIdPrefix: string;
  /** Today in Asia/Kuala_Lumpur — overrides allowed for testing. */
  asOf: CalendarDate;
  /** First row is the header row, as returned by the Sheets API for B7:O7. */
  headerRow: ReadonlyArray<unknown>;
  /** Data rows B8:O{taskRows+7} exactly as returned by the Sheets API. */
  dataRows: ReadonlyArray<ReadonlyArray<unknown>>;
}

const EMPTY = (v: unknown): boolean => v === null || v === undefined || String(v).trim() === "";
const asText = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

function validateHeader(header: ReadonlyArray<unknown>): string | null {
  const expected = TASK_HEADERS_B_TO_T.slice(0, 14); // B..O inputs
  for (let i = 0; i < expected.length; i++) {
    if (asText(header[i]) !== expected[i]) {
      return `Column ${String.fromCharCode(66 + i)} header: expected "${expected[i]}", got "${asText(header[i])}".`;
    }
  }
  return null;
}

function coerceProgress(value: unknown): { ok: true; n: number } | { ok: false; reason: "missing" | "invalid" } {
  if (EMPTY(value)) return { ok: false, reason: "missing" };
  // Brief: whole 0–100, NOT 0–1. A value strictly between 0 and 1 (exclusive) is invalid.
  const n = typeof value === "number" ? value : Number(String(value).replace("%", "").trim());
  if (!Number.isFinite(n)) return { ok: false, reason: "invalid" };
  if (n > 0 && n < 1) return { ok: false, reason: "invalid" };
  if (n < 0 || n > 100) return { ok: false, reason: "invalid" };
  if (!Number.isInteger(n)) return { ok: false, reason: "invalid" };
  return { ok: true, n };
}

function coerceStatus(value: unknown): Status {
  if (EMPTY(value)) return "Unassigned";
  const s = asText(value);
  if ((STATUSES as readonly string[]).includes(s)) return s as Status;
  return "Unassigned";
}

function computeEffectiveProgress(status: Status, raw: number | null): EffectiveProgress {
  if (status === "Complete") return { kind: "known", value: 100 };
  if (status === "Not started") return { kind: "known", value: 0 };
  if (status === "Unassigned") return { kind: "unknown", reason: "status_missing" };
  if (raw === null) return { kind: "unknown", reason: "progress_missing" };
  return { kind: "known", value: raw };
}

export function parseTaskRegister(opts: ParseOpts): TaskReadResult {
  const issues: TaskIssue[] = [];
  const headerErr = validateHeader(opts.headerRow);
  if (headerErr) {
    return {
      tasks: [],
      issues: [{ kind: "header_mismatch", message: headerErr }],
      quarantinedRows: [],
      provisional: true
    };
  }

  const draft: ParsedTask[] = [];
  const seenIds = new Map<string, number[]>(); // id -> list of row numbers

  opts.dataRows.forEach((row, i) => {
    const sourceRow = 8 + i;
    const anyPopulated = row.some(cell => !EMPTY(cell));
    if (!anyPopulated) return;

    const taskId = asText(row[0]);
    const title = asText(row[1]);
    const owner = asText(row[2]);

    if (!taskId) {
      issues.push({ kind: "missing_id", sourceRow, message: `Row ${sourceRow} has content but no Task ID — not counted.` });
      return;
    }

    if (opts.taskIdPrefix && !taskId.startsWith(opts.taskIdPrefix)) {
      issues.push({
        kind: "prefix_mismatch", taskId, sourceRow,
        message: `Task ID "${taskId}" does not start with configured prefix "${opts.taskIdPrefix}".`
      });
    }

    const list = seenIds.get(taskId);
    if (list) {
      list.push(sourceRow);
    } else {
      seenIds.set(taskId, [sourceRow]);
    }

    if (!title) issues.push({ kind: "missing_title", taskId, sourceRow, message: `Task ${taskId}: title is blank.` });
    if (!owner) issues.push({ kind: "missing_owner", taskId, sourceRow, message: `Task ${taskId}: owner is blank.` });

    const startDate = cellToCalendarDate(row[3]);
    const dueDate = cellToCalendarDate(row[4]);
    if (startDate && dueDate && dueDate < startDate) {
      issues.push({ kind: "reversed_dates", taskId, sourceRow, message: `Task ${taskId}: due date is before start date.` });
    }

    const priorityText = asText(row[5]);
    const priority: Priority | null = (PRIORITIES as readonly string[]).includes(priorityText)
      ? (priorityText as Priority)
      : null;

    const milestoneText = asText(row[6]);
    const milestone: MilestoneFlag | null =
      milestoneText === "Yes" || milestoneText === "No" ? (milestoneText as MilestoneFlag) : null;

    const status = coerceStatus(row[7]);
    if (!EMPTY(row[7]) && status === "Unassigned") {
      issues.push({ kind: "invalid_status", taskId, sourceRow, message: `Task ${taskId}: unknown status "${asText(row[7])}".` });
    }

    const prog = coerceProgress(row[8]);
    const rawProgress = prog.ok ? prog.n : null;
    if (!prog.ok && !EMPTY(row[8]) && prog.reason === "invalid") {
      issues.push({ kind: "invalid_progress", taskId, sourceRow, message: `Task ${taskId}: progress "${asText(row[8])}" is not a whole number 0–100.` });
    }

    const effectiveProgress = computeEffectiveProgress(status, rawProgress);

    // Contradictions
    if (status === "Complete" && rawProgress !== null && rawProgress !== 100) {
      issues.push({ kind: "contradictory_progress", taskId, sourceRow, message: `Task ${taskId}: marked Complete but progress is ${rawProgress}%.` });
    }
    if (status === "Not started" && rawProgress !== null && rawProgress !== 0) {
      issues.push({ kind: "contradictory_progress", taskId, sourceRow, message: `Task ${taskId}: marked Not started but progress is ${rawProgress}%.` });
    }

    const dependencyIds = asText(row[9])
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
    if (dependencyIds.includes(taskId)) {
      issues.push({ kind: "self_dependency", taskId, sourceRow, message: `Task ${taskId}: depends on itself.` });
    }

    const evidence = asText(row[10]);
    const evidenceUrl = evidence && /^https?:\/\//i.test(evidence) ? evidence : evidence || null;

    const blockerNote = asText(row[11]) || null;
    const lastUpdated = cellToCalendarDate(row[12]);
    if (lastUpdated && lastUpdated > opts.asOf) {
      issues.push({ kind: "future_last_updated", taskId, sourceRow, message: `Task ${taskId}: Last updated is in the future (${lastUpdated}).` });
    }

    const completedOn = cellToCalendarDate(row[13]);
    if (status === "Complete" && !completedOn) {
      issues.push({ kind: "completed_without_date", taskId, sourceRow, message: `Task ${taskId}: marked Complete but completion date is missing.` });
    }
    if (completedOn && startDate && completedOn < startDate) {
      issues.push({ kind: "completion_before_start", taskId, sourceRow, message: `Task ${taskId}: completed on ${completedOn} precedes start ${startDate}.` });
    }
    if (completedOn && completedOn > opts.asOf) {
      issues.push({ kind: "completion_after_asof", taskId, sourceRow, message: `Task ${taskId}: completion date ${completedOn} is after the as-of date ${opts.asOf}.` });
    }

    const warnings: string[] = [];
    if (startDate && !isCalendarDate(startDate)) warnings.push("start date unparseable");
    if (dueDate && !isCalendarDate(dueDate)) warnings.push("due date unparseable");

    draft.push({
      taskId, title, owner,
      startDate, dueDate,
      priority, milestone, status,
      rawProgress, effectiveProgress,
      dependencyIds,
      evidenceUrl, blockerNote,
      lastUpdated, completedOn,
      sourceRow, warnings
    });
  });

  // Quarantine duplicates
  const quarantinedRows: number[] = [];
  const dupSet = new Set<string>();
  for (const [id, rows] of seenIds.entries()) {
    if (rows.length > 1) {
      dupSet.add(id);
      quarantinedRows.push(...rows);
      issues.push({
        kind: "duplicate_id",
        taskId: id,
        message: `Task ID "${id}" appears ${rows.length} times (rows ${rows.join(", ")}). All instances quarantined until resolved.`
      });
    }
  }

  const tasks = draft.filter(t => !dupSet.has(t.taskId));

  // Dependency resolution (within this source only — cross-source handled upstream).
  const idSet = new Set(tasks.map(t => t.taskId));
  for (const t of tasks) {
    for (const dep of t.dependencyIds) {
      const looksLocal = opts.taskIdPrefix && dep.startsWith(opts.taskIdPrefix);
      if (looksLocal && !idSet.has(dep)) {
        issues.push({
          kind: "invalid_dependency_id", taskId: t.taskId, sourceRow: t.sourceRow,
          message: `Task ${t.taskId}: dependency "${dep}" cannot be resolved in this source.`
        });
      }
    }
  }

  return {
    tasks,
    issues,
    quarantinedRows: Array.from(new Set(quarantinedRows)).sort((a, b) => a - b),
    provisional: dupSet.size > 0
  };
}

export { TASK_INPUT_RANGE };
