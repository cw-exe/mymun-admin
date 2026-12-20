import { OVERVIEW_EXPORT_ORDER, type DepartmentId } from "@/lib/constants/departments";
import type { DepartmentEvaluation } from "@/lib/metrics/types";

/**
 * Brief §0 Department Overview export. Produces 8 rows (one per
 * contributing department) in the master order ACD, FIN, MKT, LOG, COM,
 * CONF, PR, MED.
 *
 * Columns (D..K equivalent):
 *   snapshotDate, taskCount, completed, meanReportedProgress,
 *   progressCoverage, overdue, blocked, dataIssues.
 *
 * Numbers are Excel-compatible percentage values where applicable
 * (fraction in [0,1]), blank for missing metrics. Blocks export when any
 * contributing source is unconnected/stale.
 */

export interface OverviewRow {
  departmentId: DepartmentId;
  snapshotDate: string;
  taskCount: number | null;
  completed: number | null;
  meanReportedProgress: number | null; // fraction
  progressCoverage: number | null;     // fraction
  overdue: number | null;
  blocked: number | null;
  dataIssues: number | null;
}

export interface OverviewExport {
  rows: OverviewRow[];
  blocked: boolean;
  blockReason?: string;
  tsv: string;
}

export function buildOverviewExport(args: {
  evaluations: Map<DepartmentId, DepartmentEvaluation>;
  snapshotDate: string;
  issuesByDept: Map<DepartmentId, number>;
}): OverviewExport {
  const rows: OverviewRow[] = [];
  let blocked = false;
  let blockReason: string | undefined;

  for (const id of OVERVIEW_EXPORT_ORDER) {
    const ev = args.evaluations.get(id);
    if (!ev) {
      blocked = true;
      if (!blockReason) blockReason = `${id} not connected or not yet synced.`;
      rows.push({
        departmentId: id, snapshotDate: args.snapshotDate,
        taskCount: null, completed: null, meanReportedProgress: null,
        progressCoverage: null, overdue: null, blocked: null,
        dataIssues: args.issuesByDept.get(id) ?? null
      });
      continue;
    }

    const open = ev.tasks.filter(t => t.status !== "Complete");
    const complete = ev.tasks.filter(t => t.status === "Complete").length;
    const overdue = open.filter(t => ev && t.dueDate && t.dueDate < ev.asOf).length;
    const blockedOpen = open.filter(t => t.status === "Blocked").length;

    // Mean reported progress = arithmetic mean of known effective progress / 100.
    const known = ev.tasks.filter(t => t.effectiveProgress.kind === "known");
    const sumProgress = known.reduce((s, t) => s + (t.effectiveProgress.kind === "known" ? t.effectiveProgress.value : 0), 0);
    const mean = known.length > 0 ? sumProgress / known.length / 100 : null;
    const coverage = ev.tasks.length > 0 ? known.length / ev.tasks.length : null;

    rows.push({
      departmentId: id,
      snapshotDate: args.snapshotDate,
      taskCount: ev.tasks.length,
      completed: complete,
      meanReportedProgress: mean,
      progressCoverage: coverage,
      overdue,
      blocked: blockedOpen,
      dataIssues: args.issuesByDept.get(id) ?? 0
    });
  }

  const header = [
    "Dept", "Snapshot date", "Task count", "Completed",
    "Mean reported progress", "Progress coverage", "Overdue", "Blocked", "Data issues"
  ];
  const fmt = (v: number | null, pct = false) =>
    v === null ? "" : pct ? v.toFixed(4) : String(v);
  const tsv = [header.join("\t"), ...rows.map(r => [
    r.departmentId, r.snapshotDate,
    fmt(r.taskCount), fmt(r.completed),
    fmt(r.meanReportedProgress, true), fmt(r.progressCoverage, true),
    fmt(r.overdue), fmt(r.blocked), fmt(r.dataIssues)
  ].join("\t"))].join("\n");

  return { rows, blocked, blockReason, tsv };
}
