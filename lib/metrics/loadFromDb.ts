import { supabaseAdmin } from "@/lib/supabase/admin";
import type { CalendarDate } from "@/lib/dates";
import type { ParsedTask, EffectiveProgress } from "@/lib/parsers/tasks";
import type { ParsedReport, ReportState } from "@/lib/parsers/reports";
import type { DepartmentId } from "@/lib/constants/departments";
import type { EvaluationSettings } from "./types";
import { DEFAULT_SETTINGS, evaluateDepartment, loadWeights } from "./evaluate";
import type { DepartmentEvaluation } from "./types";

/**
 * Hydrate ParsedTask rows from `task_current` so the pure metrics engine can
 * evaluate them. The DB stores only the authoritative columns; effective
 * progress is recomputed here from status + raw_progress so the engine stays
 * consistent with the parser output used in Phase 2.
 */
function rowToTask(row: Record<string, unknown>): ParsedTask {
  const status = (row.status as ParsedTask["status"]) ?? "Unassigned";
  const raw = row.raw_progress as number | null;
  let effective: EffectiveProgress;
  if (status === "Complete") effective = { kind: "known", value: 100 };
  else if (status === "Not started") effective = { kind: "known", value: 0 };
  else if (status === "Unassigned") effective = { kind: "unknown", reason: "status_missing" };
  else if (raw === null || raw === undefined) effective = { kind: "unknown", reason: "progress_missing" };
  else effective = { kind: "known", value: raw };
  return {
    taskId: String(row.task_id),
    title: String(row.title ?? ""),
    owner: (row.owner as string) ?? "",
    startDate: (row.start_date as string | null) ?? null,
    dueDate: (row.due_date as string | null) ?? null,
    priority: (row.priority as ParsedTask["priority"]) ?? null,
    milestone: row.milestone === true ? "Yes" : row.milestone === false ? "No" : null,
    status,
    rawProgress: raw ?? null,
    effectiveProgress: effective,
    dependencyIds: (row.dependency_ids as string[] | null) ?? [],
    evidenceUrl: (row.evidence_url as string) ?? null,
    blockerNote: (row.blocker_note as string) ?? null,
    lastUpdated: (row.last_updated as string | null) ?? null,
    completedOn: (row.completed_on as string | null) ?? null,
    sourceRow: (row.source_row as number) ?? 0,
    warnings: []
  };
}

function rowToReport(row: Record<string, unknown>): ParsedReport {
  return {
    weekOfMonday: String(row.week_of),
    dueSunday: String(row.due_sunday),
    submittedOn: (row.submitted_on as string | null) ?? null,
    preparedBy: (row.prepared_by as string) ?? "",
    achievements: (row.achievements as string) ?? "",
    nextWeekCommitments: (row.next_week_commitments as string) ?? "",
    blockers: (row.blockers as string) ?? "",
    supportNeeded: (row.support_needed as string) ?? "",
    evidenceUrl: (row.evidence_url as string) ?? null,
    state: (row.state as ReportState) ?? "Submitted on time",
    sourceRow: (row.source_row as number) ?? 0,
    warnings: []
  };
}

export async function loadEvaluationSettings(): Promise<EvaluationSettings> {
  const sb = supabaseAdmin();
  const { data } = await sb
    .from("evaluation_settings")
    .select("version, weights, thresholds")
    .eq("id", 1)
    .maybeSingle();
  if (!data) return DEFAULT_SETTINGS;
  const weights = loadWeights(data.weights);
  const t = (data.thresholds ?? {}) as Record<string, unknown>;
  return {
    version: data.version ?? DEFAULT_SETTINGS.version,
    weights,
    thresholds: {
      onTrackSchedule: typeof t.onTrackSchedule === "number" ? t.onTrackSchedule : DEFAULT_SETTINGS.thresholds.onTrackSchedule,
      needsAttentionSchedule: typeof t.needsAttentionSchedule === "number" ? t.needsAttentionSchedule : DEFAULT_SETTINGS.thresholds.needsAttentionSchedule,
      freshnessHours: typeof t.freshnessHours === "number" ? t.freshnessHours : DEFAULT_SETTINGS.thresholds.freshnessHours
    }
  };
}

export async function evaluateAllDepartments(asOf: CalendarDate): Promise<Map<DepartmentId, DepartmentEvaluation>> {
  const sb = supabaseAdmin();
  const settings = await loadEvaluationSettings();

  const [tasksRes, reportsRes, issuesRes] = await Promise.all([
    sb.from("task_current").select("*"),
    sb.from("weekly_report_current").select("*"),
    sb.from("data_issues").select("source_department_id, severity").eq("severity", "error")
  ]);

  const tasksByDept = new Map<DepartmentId, ParsedTask[]>();
  for (const row of tasksRes.data ?? []) {
    const d = row.source_department_id as DepartmentId;
    if (!tasksByDept.has(d)) tasksByDept.set(d, []);
    tasksByDept.get(d)!.push(rowToTask(row));
  }
  const reportsByDept = new Map<DepartmentId, ParsedReport[]>();
  for (const row of reportsRes.data ?? []) {
    const d = row.source_department_id as DepartmentId;
    if (!reportsByDept.has(d)) reportsByDept.set(d, []);
    reportsByDept.get(d)!.push(rowToReport(row));
  }
  const issueCountByDept = new Map<DepartmentId, number>();
  for (const row of issuesRes.data ?? []) {
    const d = row.source_department_id as DepartmentId;
    issueCountByDept.set(d, (issueCountByDept.get(d) ?? 0) + 1);
  }

  const results = new Map<DepartmentId, DepartmentEvaluation>();
  const seen = new Set<DepartmentId>([...tasksByDept.keys(), ...reportsByDept.keys()]);
  for (const d of seen) {
    const tasks = tasksByDept.get(d) ?? [];
    const reports = reportsByDept.get(d) ?? [];
    results.set(d, evaluateDepartment({
      departmentId: d,
      asOf,
      tasks,
      reports,
      settings,
      materialDataIssueCount: issueCountByDept.get(d) ?? 0
    }));
  }
  return results;
}

export async function evaluateOneDepartment(
  departmentId: DepartmentId,
  asOf: CalendarDate
): Promise<DepartmentEvaluation | null> {
  const sb = supabaseAdmin();
  const settings = await loadEvaluationSettings();

  const [tasksRes, reportsRes, issuesRes] = await Promise.all([
    sb.from("task_current").select("*").eq("source_department_id", departmentId),
    sb.from("weekly_report_current").select("*").eq("source_department_id", departmentId),
    sb.from("data_issues").select("id", { count: "exact", head: true }).eq("source_department_id", departmentId).eq("severity", "error")
  ]);

  const tasks = (tasksRes.data ?? []).map(rowToTask);
  const reports = (reportsRes.data ?? []).map(rowToReport);
  if (tasks.length === 0 && reports.length === 0) return null;
  return evaluateDepartment({
    departmentId,
    asOf,
    tasks,
    reports,
    settings,
    materialDataIssueCount: issuesRes.count ?? 0
  });
}
