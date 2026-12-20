import { cellToCalendarDate, type CalendarDate } from "@/lib/dates";

/**
 * Parsers for the Secretariat leadership registers — brief §4.4.
 * Headers are at row 7; data at rows 8..67 (60 rows capacity per register).
 */

const asText = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const empty = (v: unknown) => asText(v) === "";

interface GridOpts {
  headerRow: ReadonlyArray<unknown>;
  dataRows: ReadonlyArray<ReadonlyArray<unknown>>;
}

interface RegisterIssue {
  kind: "header_mismatch" | "missing_id" | "duplicate_id" | "invalid_date";
  rowId?: string;
  sourceRow?: number;
  message: string;
}

function validateHeader(expected: readonly string[], header: ReadonlyArray<unknown>): string | null {
  for (let i = 0; i < expected.length; i++) {
    if (asText(header[i]) !== expected[i]) {
      return `Column ${String.fromCharCode(66 + i)} header: expected "${expected[i]}", got "${asText(header[i])}".`;
    }
  }
  return null;
}

// ─── Decision Register ─────────────────────────────────────────────────────
const DECISION_HEADERS = [
  "Decision ID", "Date", "Decision / question", "Decision owner",
  "Outcome / rationale", "Status", "Next review", "Linked task ID", "Evidence / URL"
] as const;

export interface ParsedDecision {
  decisionId: string;
  date: CalendarDate | null;
  decision: string;
  owner: string;
  outcome: string;
  status: string;
  nextReview: CalendarDate | null;
  linkedTaskId: string;
  evidenceUrl: string | null;
  sourceRow: number;
}

export function parseDecisionRegister(opts: GridOpts): { rows: ParsedDecision[]; issues: RegisterIssue[] } {
  const issues: RegisterIssue[] = [];
  const err = validateHeader(DECISION_HEADERS, opts.headerRow);
  if (err) return { rows: [], issues: [{ kind: "header_mismatch", message: err }] };

  const rows: ParsedDecision[] = [];
  const seen = new Set<string>();
  opts.dataRows.forEach((r, i) => {
    const sourceRow = 8 + i;
    if (!r.some(cell => !empty(cell))) return;
    const id = asText(r[0]);
    if (!id) {
      issues.push({ kind: "missing_id", sourceRow, message: `Decision row ${sourceRow}: missing Decision ID.` });
      return;
    }
    if (seen.has(id)) {
      issues.push({ kind: "duplicate_id", rowId: id, sourceRow, message: `Duplicate Decision ID "${id}" at row ${sourceRow}.` });
      return;
    }
    seen.add(id);
    const evidence = asText(r[8]);
    rows.push({
      decisionId: id,
      date: cellToCalendarDate(r[1]),
      decision: asText(r[2]),
      owner: asText(r[3]),
      outcome: asText(r[4]),
      status: asText(r[5]),
      nextReview: cellToCalendarDate(r[6]),
      linkedTaskId: asText(r[7]),
      evidenceUrl: evidence && /^https?:\/\//i.test(evidence) ? evidence : evidence || null,
      sourceRow
    });
  });
  return { rows, issues };
}

// ─── Risk Register ─────────────────────────────────────────────────────────
const RISK_HEADERS = [
  "Risk ID", "Risk / issue", "Department", "Owner", "Likelihood", "Impact",
  "Mitigation / next action", "Review due", "Status", "Linked task ID"
] as const;

export interface ParsedRisk {
  riskId: string;
  risk: string;
  department: string;
  owner: string;
  likelihood: string;
  impact: string;
  mitigation: string;
  reviewDue: CalendarDate | null;
  status: string;
  linkedTaskId: string;
  sourceRow: number;
}

export function parseRiskRegister(opts: GridOpts): { rows: ParsedRisk[]; issues: RegisterIssue[] } {
  const issues: RegisterIssue[] = [];
  const err = validateHeader(RISK_HEADERS, opts.headerRow);
  if (err) return { rows: [], issues: [{ kind: "header_mismatch", message: err }] };
  const rows: ParsedRisk[] = [];
  const seen = new Set<string>();
  opts.dataRows.forEach((r, i) => {
    const sourceRow = 8 + i;
    if (!r.some(cell => !empty(cell))) return;
    const id = asText(r[0]);
    if (!id) {
      issues.push({ kind: "missing_id", sourceRow, message: `Risk row ${sourceRow}: missing Risk ID.` });
      return;
    }
    if (seen.has(id)) {
      issues.push({ kind: "duplicate_id", rowId: id, sourceRow, message: `Duplicate Risk ID "${id}" at row ${sourceRow}.` });
      return;
    }
    seen.add(id);
    rows.push({
      riskId: id,
      risk: asText(r[1]),
      department: asText(r[2]),
      owner: asText(r[3]),
      likelihood: asText(r[4]),
      impact: asText(r[5]),
      mitigation: asText(r[6]),
      reviewDue: cellToCalendarDate(r[7]),
      status: asText(r[8]),
      linkedTaskId: asText(r[9]),
      sourceRow
    });
  });
  return { rows, issues };
}

// ─── Approval Tracker ──────────────────────────────────────────────────────
const APPROVAL_HEADERS = [
  "Approval ID", "Approval / document", "Approving party", "Owner",
  "Target date", "Submitted on", "Approved on", "Status",
  "Next action", "Evidence / URL", "Linked task ID"
] as const;

export interface ParsedApproval {
  approvalId: string;
  document: string;
  approvingParty: string;
  owner: string;
  targetDate: CalendarDate | null;
  submittedOn: CalendarDate | null;
  approvedOn: CalendarDate | null;
  status: string;
  nextAction: string;
  evidenceUrl: string | null;
  linkedTaskId: string;
  sourceRow: number;
}

export function parseApprovalTracker(opts: GridOpts): { rows: ParsedApproval[]; issues: RegisterIssue[] } {
  const issues: RegisterIssue[] = [];
  const err = validateHeader(APPROVAL_HEADERS, opts.headerRow);
  if (err) return { rows: [], issues: [{ kind: "header_mismatch", message: err }] };
  const rows: ParsedApproval[] = [];
  const seen = new Set<string>();
  opts.dataRows.forEach((r, i) => {
    const sourceRow = 8 + i;
    if (!r.some(cell => !empty(cell))) return;
    const id = asText(r[0]);
    if (!id) {
      issues.push({ kind: "missing_id", sourceRow, message: `Approval row ${sourceRow}: missing Approval ID.` });
      return;
    }
    if (seen.has(id)) {
      issues.push({ kind: "duplicate_id", rowId: id, sourceRow, message: `Duplicate Approval ID "${id}" at row ${sourceRow}.` });
      return;
    }
    seen.add(id);
    const evidence = asText(r[9]);
    rows.push({
      approvalId: id,
      document: asText(r[1]),
      approvingParty: asText(r[2]),
      owner: asText(r[3]),
      targetDate: cellToCalendarDate(r[4]),
      submittedOn: cellToCalendarDate(r[5]),
      approvedOn: cellToCalendarDate(r[6]),
      status: asText(r[7]),
      nextAction: asText(r[8]),
      evidenceUrl: evidence && /^https?:\/\//i.test(evidence) ? evidence : evidence || null,
      linkedTaskId: asText(r[10]),
      sourceRow
    });
  });
  return { rows, issues };
}

// ─── Meeting Action Items ──────────────────────────────────────────────────
const MEETING_HEADERS = [
  "Action ID", "Meeting date", "Action / decision", "Owner",
  "Due date", "Status", "Linked task ID", "Minutes / evidence", "Notes"
] as const;

export interface ParsedMeetingAction {
  actionId: string;
  meetingDate: CalendarDate | null;
  action: string;
  owner: string;
  dueDate: CalendarDate | null;
  status: string;
  linkedTaskId: string;
  minutesUrl: string | null;
  notes: string;
  sourceRow: number;
}

export function parseMeetingActions(opts: GridOpts): { rows: ParsedMeetingAction[]; issues: RegisterIssue[] } {
  const issues: RegisterIssue[] = [];
  const err = validateHeader(MEETING_HEADERS, opts.headerRow);
  if (err) return { rows: [], issues: [{ kind: "header_mismatch", message: err }] };
  const rows: ParsedMeetingAction[] = [];
  const seen = new Set<string>();
  opts.dataRows.forEach((r, i) => {
    const sourceRow = 8 + i;
    if (!r.some(cell => !empty(cell))) return;
    const id = asText(r[0]);
    if (!id) {
      issues.push({ kind: "missing_id", sourceRow, message: `Meeting action row ${sourceRow}: missing Action ID.` });
      return;
    }
    if (seen.has(id)) {
      issues.push({ kind: "duplicate_id", rowId: id, sourceRow, message: `Duplicate Action ID "${id}" at row ${sourceRow}.` });
      return;
    }
    seen.add(id);
    const minutes = asText(r[7]);
    rows.push({
      actionId: id,
      meetingDate: cellToCalendarDate(r[1]),
      action: asText(r[2]),
      owner: asText(r[3]),
      dueDate: cellToCalendarDate(r[4]),
      status: asText(r[5]),
      linkedTaskId: asText(r[6]),
      minutesUrl: minutes && /^https?:\/\//i.test(minutes) ? minutes : minutes || null,
      notes: asText(r[8]),
      sourceRow
    });
  });
  return { rows, issues };
}

export const REGISTER_TABS = {
  decision: "Decision Register",
  risk: "Risk Register",
  approval: "Approval Tracker",
  meeting: "Meeting Action Items"
} as const;
