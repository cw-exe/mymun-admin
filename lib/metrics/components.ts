import type { ParsedTask } from "@/lib/parsers/tasks";
import type { ParsedReport } from "@/lib/parsers/reports";
import type { CalendarDate } from "@/lib/dates";
import { inclusiveDaysBetween, isCalendarDate } from "@/lib/dates";
import { parseISO } from "date-fns";
import type { Component, Coverage } from "./types";

const emptyCoverage = (): Coverage => ({ denominator: 0, numerator: 0, excluded: {} });

function clamp01(x: number) { return Math.max(0, Math.min(1, x)); }

function isOpenAfter(t: ParsedTask): boolean { return t.status !== "Complete"; }

/**
 * Completion — raw marked completion. Denominator: tasks with a valid ID
 * (i.e. all tasks that reached this point). Excludes nothing.
 * Null if denominator is 0.
 */
export function completionComponent(tasks: ReadonlyArray<ParsedTask>): Component {
  const coverage = emptyCoverage();
  if (tasks.length === 0) {
    return { value: null, coverage, explanation: "No tasks tracked." };
  }
  coverage.denominator = tasks.length;
  coverage.numerator = tasks.length;
  const complete = tasks.filter(t => t.status === "Complete").length;
  return {
    value: clamp01(complete / tasks.length),
    coverage,
    explanation: `${complete} of ${tasks.length} marked Complete.`
  };
}

/**
 * Schedule attainment — brief §6.2:
 *   min(1, sum(actual progress) / sum(expected progress))
 * over schedule-eligible tasks whose start has been reached AND progress is known.
 * expected = clamp((asOf - start + 1) / (due - start + 1), 0, 1) — inclusive calendar days.
 * Denominator zero -> null.
 */
export function scheduleComponent(
  tasks: ReadonlyArray<ParsedTask>,
  asOf: CalendarDate
): Component {
  const coverage = emptyCoverage();
  let actualSum = 0;
  let expectedSum = 0;

  for (const t of tasks) {
    coverage.denominator += 1;

    if (!t.startDate || !t.dueDate || !isCalendarDate(t.startDate) || !isCalendarDate(t.dueDate)) {
      coverage.excluded.missing_dates = (coverage.excluded.missing_dates ?? 0) + 1;
      continue;
    }
    if (parseISO(t.startDate) > parseISO(t.dueDate)) {
      coverage.excluded.reversed_dates = (coverage.excluded.reversed_dates ?? 0) + 1;
      continue;
    }
    if (t.startDate > asOf) {
      coverage.excluded.future_start = (coverage.excluded.future_start ?? 0) + 1;
      continue;
    }
    if (t.effectiveProgress.kind !== "known") {
      coverage.excluded.unknown_progress = (coverage.excluded.unknown_progress ?? 0) + 1;
      continue;
    }

    const elapsed = inclusiveDaysBetween(t.startDate, asOf);
    const total = inclusiveDaysBetween(t.startDate, t.dueDate);
    const expectedFraction = clamp01(elapsed / total);
    expectedSum += expectedFraction;
    actualSum += t.effectiveProgress.value / 100;
    coverage.numerator += 1;
  }

  if (expectedSum === 0) {
    return { value: null, coverage, explanation: "No schedule-eligible tasks yet (none have reached their start date with a known progress value)." };
  }
  return {
    value: Math.min(1, actualSum / expectedSum),
    coverage,
    explanation: `Actual Σprogress ${actualSum.toFixed(2)} / expected Σ${expectedSum.toFixed(2)} across ${coverage.numerator} tasks.`
  };
}

/**
 * Deadline compliance — brief §6.2:
 *   on-time completions / valid due-by-asOf tasks with known outcome.
 * Open tasks whose due date is strictly before asOf are counted as missed.
 * Due today still open: excluded (not yet missed).
 * Completed tasks with missing/invalid completion date: coverage flag.
 */
export function deadlineComponent(
  tasks: ReadonlyArray<ParsedTask>,
  asOf: CalendarDate
): Component {
  const coverage = emptyCoverage();
  let onTime = 0;
  let evaluated = 0;

  for (const t of tasks) {
    coverage.denominator += 1;
    if (!t.dueDate) {
      coverage.excluded.missing_due = (coverage.excluded.missing_due ?? 0) + 1;
      continue;
    }
    if (t.dueDate >= asOf && t.status !== "Complete") {
      coverage.excluded.not_yet_due = (coverage.excluded.not_yet_due ?? 0) + 1;
      continue;
    }

    // Task's due date has passed, or it is Complete (completion may be before due).
    if (t.status === "Complete") {
      if (!t.completedOn) {
        coverage.excluded.completed_date_missing = (coverage.excluded.completed_date_missing ?? 0) + 1;
        continue;
      }
      evaluated += 1;
      if (t.completedOn <= t.dueDate) onTime += 1;
    } else {
      // Open task with due date strictly before asOf -> missed.
      if (t.dueDate < asOf) {
        evaluated += 1;
        // not on time
      } else {
        coverage.excluded.not_yet_due = (coverage.excluded.not_yet_due ?? 0) + 1;
      }
    }
  }

  if (evaluated === 0) {
    return { value: null, coverage, explanation: "No tasks have a resolved deadline outcome yet." };
  }
  coverage.numerator = evaluated;
  return {
    value: clamp01(onTime / evaluated),
    coverage,
    explanation: `${onTime} of ${evaluated} due-by-today tasks delivered on time.`
  };
}

/**
 * Critical milestone readiness — milestone=Yes AND priority=Critical whose
 * start has been reached. Same shape as schedule attainment but scoped to
 * critical milestones.
 */
export function milestoneComponent(
  tasks: ReadonlyArray<ParsedTask>,
  asOf: CalendarDate
): Component {
  const eligible = tasks.filter(t =>
    t.milestone === "Yes" &&
    t.priority === "Critical" &&
    t.startDate && t.dueDate &&
    isCalendarDate(t.startDate) && isCalendarDate(t.dueDate) &&
    t.startDate <= asOf
  );
  if (eligible.length === 0) {
    return {
      value: null,
      coverage: { denominator: 0, numerator: 0, excluded: {} },
      explanation: "No critical milestones currently in progress."
    };
  }
  return scheduleComponent(eligible, asOf);
}

/**
 * Reporting consistency — brief §6.2:
 *   on-time complete submitted reports / closed reporting weeks.
 * Current week before deadline is excluded; missed/late weeks included.
 * Denominator zero -> null.
 */
export function reportingComponent(
  reports: ReadonlyArray<ParsedReport>,
  asOf: CalendarDate
): Component {
  const coverage = emptyCoverage();
  let closed = 0;
  let onTime = 0;

  for (const r of reports) {
    coverage.denominator += 1;
    // A "closed" week is one whose Sunday is strictly before asOf.
    if (r.dueSunday >= asOf) {
      coverage.excluded.not_closed = (coverage.excluded.not_closed ?? 0) + 1;
      continue;
    }
    closed += 1;
    if (r.state === "Submitted on time") onTime += 1;
  }
  if (closed === 0) {
    return { value: null, coverage, explanation: "No reporting weeks have closed yet." };
  }
  coverage.numerator = closed;
  return {
    value: clamp01(onTime / closed),
    coverage,
    explanation: `${onTime} of ${closed} closed weeks submitted on time.`
  };
}
