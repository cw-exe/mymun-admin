import { supabaseAdmin } from "@/lib/supabase/admin";
import { DEPARTMENTS, type DepartmentId } from "@/lib/constants/departments";
import { inclusiveDaysBetween, isCalendarDate, type CalendarDate } from "@/lib/dates";
import { parseISO } from "date-fns";

/**
 * Conference-wide schedule-attainment history, computed per-snapshot-date
 * from the `task_snapshots` table. Returns one point per distinct snapshot
 * date, aggregated across all contributing departments.
 *
 * Schedule attainment matches the live metric formula:
 *   min(1, Σ actualProgress / Σ expectedProgress) over eligible tasks
 *   where expected = clamp((d - start + 1) / (due - start + 1), 0, 1).
 *
 * "Eligible" = task has start <= snapshot_date <= due? or start <= snapshot_date
 * and known numeric progress. Same semantics as the live metric so the
 * sparkline is consistent with the headline number.
 */
export interface HistoryPoint {
  date: CalendarDate;
  attainment: number | null;
  taskCount: number;
}

interface SnapshotRow {
  snapshot_date: string;
  source_department_id: string;
  task_id: string;
  payload: {
    status?: string;
    rawProgress?: number | null;
    effectiveProgress?: { kind: "known"; value: number } | { kind: "unknown"; reason: string };
    startDate?: string | null;
    dueDate?: string | null;
  };
}

function clamp01(x: number) { return Math.max(0, Math.min(1, x)); }

function effectiveFraction(p: SnapshotRow["payload"]): number | null {
  const e = p.effectiveProgress;
  if (e?.kind === "known") return e.value / 100;
  // Derive from status + rawProgress for older rows that lack effectiveProgress.
  if (p.status === "Complete") return 1;
  if (p.status === "Not started") return 0;
  if (typeof p.rawProgress === "number") return p.rawProgress / 100;
  return null;
}

export async function loadConferenceScheduleHistory(limitDays = 60): Promise<HistoryPoint[]> {
  const sb = supabaseAdmin();
  const { data } = await sb
    .from("task_snapshots")
    .select("snapshot_date, source_department_id, task_id, payload")
    .order("snapshot_date", { ascending: true });
  if (!data || data.length === 0) return [];

  const contributing = new Set<DepartmentId>(
    DEPARTMENTS.filter(d => d.contributesToRollup).map(d => d.id)
  );

  // group by snapshot_date
  const byDate = new Map<CalendarDate, SnapshotRow[]>();
  for (const row of data) {
    if (!contributing.has(row.source_department_id as DepartmentId)) continue;
    const date = row.snapshot_date as CalendarDate;
    const bucket = byDate.get(date) ?? [];
    bucket.push(row as SnapshotRow);
    byDate.set(date, bucket);
  }

  const points: HistoryPoint[] = [];
  const dates = Array.from(byDate.keys()).sort();
  for (const date of dates.slice(-limitDays)) {
    const rows = byDate.get(date)!;
    let actualSum = 0;
    let expectedSum = 0;
    for (const r of rows) {
      const p = r.payload;
      const start = p.startDate ?? null;
      const due = p.dueDate ?? null;
      if (!start || !due || !isCalendarDate(start) || !isCalendarDate(due)) continue;
      if (parseISO(start) > parseISO(due)) continue;
      if (start > date) continue;
      const actual = effectiveFraction(p);
      if (actual === null) continue;
      const elapsed = inclusiveDaysBetween(start, date);
      const total = inclusiveDaysBetween(start, due);
      const expected = clamp01(elapsed / total);
      actualSum += actual;
      expectedSum += expected;
    }
    points.push({
      date,
      attainment: expectedSum > 0 ? Math.min(1, actualSum / expectedSum) : null,
      taskCount: rows.length
    });
  }
  return points;
}
