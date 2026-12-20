import { cellToCalendarDate, type CalendarDate, weekMonday, weekSunday } from "@/lib/dates";
import { WEEKLY_REPORT_HEADERS_B_TO_K } from "@/lib/constants/sheets-contract";

export type ReportState =
  | "Upcoming"
  | "Due this week"
  | "Missing"
  | "Incomplete"
  | "Submitted on time"
  | "Submitted late";

export interface ParsedReport {
  weekOfMonday: CalendarDate;
  dueSunday: CalendarDate;
  submittedOn: CalendarDate | null;
  preparedBy: string;
  achievements: string;
  nextWeekCommitments: string;
  blockers: string;
  supportNeeded: string;
  evidenceUrl: string | null;
  state: ReportState;
  sourceRow: number;
  warnings: string[];
}

export interface ReportIssue {
  kind:
    | "header_mismatch"
    | "future_submitted"
    | "off_window"
    | "duplicate_week"
    | "missing_prepared_by"
    | "missing_achievements";
  weekOfMonday?: CalendarDate;
  sourceRow?: number;
  message: string;
}

export interface ReportReadResult {
  reports: ParsedReport[];
  issues: ReportIssue[];
}

export interface ReportParseOpts {
  asOf: CalendarDate;
  planningStart: CalendarDate | null;
  planningEnd: CalendarDate | null;
  headerRow: ReadonlyArray<unknown>;
  dataRows: ReadonlyArray<ReadonlyArray<unknown>>;
}

const asText = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const empty = (v: unknown) => asText(v) === "";

function validateHeader(header: ReadonlyArray<unknown>): string | null {
  // We read B:J inputs (indices 0..8), K is derived.
  const expected = WEEKLY_REPORT_HEADERS_B_TO_K.slice(0, 9);
  for (let i = 0; i < expected.length; i++) {
    if (asText(header[i]) !== expected[i]) {
      return `Weekly Reports column ${String.fromCharCode(66 + i)} header: expected "${expected[i]}", got "${asText(header[i])}".`;
    }
  }
  return null;
}

function classifyState(args: {
  asOf: CalendarDate;
  weekMon: CalendarDate;
  weekSun: CalendarDate;
  submittedOn: CalendarDate | null;
  hasAchievements: boolean;
  hasPreparedBy: boolean;
  explicitNoWork: boolean;
}): ReportState {
  const { asOf, weekMon, weekSun, submittedOn, hasAchievements, hasPreparedBy, explicitNoWork } = args;
  if (asOf < weekMon) return "Upcoming";
  if (asOf >= weekMon && asOf <= weekSun && !submittedOn) return "Due this week";
  if (asOf > weekSun && !submittedOn) return "Missing";
  if (submittedOn && (!hasPreparedBy || (!hasAchievements && !explicitNoWork))) return "Incomplete";
  if (submittedOn && submittedOn <= weekSun) return "Submitted on time";
  return "Submitted late";
}

export function parseWeeklyReports(opts: ReportParseOpts): ReportReadResult {
  const issues: ReportIssue[] = [];
  const headerErr = validateHeader(opts.headerRow);
  if (headerErr) {
    return { reports: [], issues: [{ kind: "header_mismatch", message: headerErr }] };
  }

  const reports: ParsedReport[] = [];
  const weeks = new Map<string, number[]>();

  opts.dataRows.forEach((row, i) => {
    const sourceRow = 8 + i;
    const anyPopulated = row.some(cell => !empty(cell));
    if (!anyPopulated) return;

    const weekMonRaw = cellToCalendarDate(row[0]);
    const dueSunRaw = cellToCalendarDate(row[1]);
    const weekMon = weekMonRaw ?? (dueSunRaw ? weekMonday(dueSunRaw) : null);
    const weekSun = dueSunRaw ?? (weekMonRaw ? weekSunday(weekMonRaw) : null);
    if (!weekMon || !weekSun) return;

    const submittedOn = cellToCalendarDate(row[2]);
    const preparedBy = asText(row[3]);
    const achievements = asText(row[4]);
    const nextWeekCommitments = asText(row[5]);
    const blockers = asText(row[6]);
    const supportNeeded = asText(row[7]);
    const evidenceRaw = asText(row[8]);
    const evidenceUrl = evidenceRaw && /^https?:\/\//i.test(evidenceRaw) ? evidenceRaw : evidenceRaw || null;

    if (submittedOn && submittedOn > opts.asOf) {
      issues.push({ kind: "future_submitted", weekOfMonday: weekMon, sourceRow, message: `Report for week ${weekMon}: submitted date is in the future.` });
    }
    if (opts.planningStart && weekSun < opts.planningStart) {
      issues.push({ kind: "off_window", weekOfMonday: weekMon, sourceRow, message: `Report for week ${weekMon}: before planning start.` });
    }
    if (opts.planningEnd && weekMon > opts.planningEnd) {
      issues.push({ kind: "off_window", weekOfMonday: weekMon, sourceRow, message: `Report for week ${weekMon}: after planning end.` });
    }
    if (submittedOn && !preparedBy) {
      issues.push({ kind: "missing_prepared_by", weekOfMonday: weekMon, sourceRow, message: `Report for week ${weekMon}: submitted without a reporter name.` });
    }

    const explicitNoWork = achievements.toLowerCase() === "no work this week";
    if (submittedOn && !achievements) {
      issues.push({ kind: "missing_achievements", weekOfMonday: weekMon, sourceRow, message: `Report for week ${weekMon}: no achievements/evidence field.` });
    }

    const list = weeks.get(weekMon);
    if (list) list.push(sourceRow); else weeks.set(weekMon, [sourceRow]);

    const state = classifyState({
      asOf: opts.asOf,
      weekMon, weekSun,
      submittedOn,
      hasAchievements: achievements.length > 0,
      hasPreparedBy: preparedBy.length > 0,
      explicitNoWork
    });

    reports.push({
      weekOfMonday: weekMon,
      dueSunday: weekSun,
      submittedOn,
      preparedBy, achievements, nextWeekCommitments,
      blockers, supportNeeded,
      evidenceUrl,
      state,
      sourceRow,
      warnings: []
    });
  });

  for (const [week, rows] of weeks.entries()) {
    if (rows.length > 1) {
      issues.push({ kind: "duplicate_week", weekOfMonday: week, message: `Week ${week} appears ${rows.length} times (rows ${rows.join(", ")}).` });
    }
  }

  return { reports, issues };
}
