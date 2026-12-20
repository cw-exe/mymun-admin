import type { ParsedTask } from "@/lib/parsers/tasks";
import type { ParsedReport } from "@/lib/parsers/reports";
import type { CalendarDate } from "@/lib/dates";
import { isOverdue } from "@/lib/dates";
import {
  completionComponent, scheduleComponent, deadlineComponent, milestoneComponent, reportingComponent
} from "./components";
import { computeReadiness, classifyHealth } from "./readiness";
import type { ComponentWeights, DepartmentEvaluation, EvaluationSettings } from "./types";
import { DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS } from "./types";

export const DEFAULT_SETTINGS: EvaluationSettings = {
  version: 1,
  weights: DEFAULT_WEIGHTS,
  thresholds: DEFAULT_THRESHOLDS
};

export function evaluateDepartment(args: {
  departmentId: string;
  asOf: CalendarDate;
  tasks: ReadonlyArray<ParsedTask>;
  reports: ReadonlyArray<ParsedReport>;
  settings?: EvaluationSettings;
  /** Supplied so health classification can factor in data issues the sync recorded. */
  materialDataIssueCount?: number;
}): DepartmentEvaluation {
  const settings = args.settings ?? DEFAULT_SETTINGS;

  const completion = completionComponent(args.tasks);
  const schedule = scheduleComponent(args.tasks, args.asOf);
  const deadline = deadlineComponent(args.tasks, args.asOf);
  const milestone = milestoneComponent(args.tasks, args.asOf);
  const reporting = reportingComponent(args.reports, args.asOf);

  const components = { completion, schedule, deadline, milestone, reporting };
  const readiness = computeReadiness(components, settings.weights, args.tasks.length);

  const openOverdueCritical = args.tasks.filter(t =>
    t.status !== "Complete" && t.priority === "Critical" && isOverdue(t.dueDate, args.asOf)
  ).length;
  const openOverdueCriticalMilestone = args.tasks.filter(t =>
    t.status !== "Complete" && t.priority === "Critical" && t.milestone === "Yes" && isOverdue(t.dueDate, args.asOf)
  ).length;
  const openOverdueNonCritical = args.tasks.filter(t =>
    t.status !== "Complete" && t.priority !== "Critical" && isOverdue(t.dueDate, args.asOf)
  ).length;
  const openBlocked = args.tasks.filter(t => t.status === "Blocked").length;
  const missingClosedReports = args.reports.filter(r => r.state === "Missing").length;

  const health = classifyHealth({
    readiness,
    thresholds: settings.thresholds,
    openOverdueCritical,
    openOverdueCriticalMilestone,
    openOverdueNonCritical,
    openBlocked,
    missingClosedReports,
    materialDataIssues: args.materialDataIssueCount ?? 0
  });

  return {
    departmentId: args.departmentId,
    asOf: args.asOf,
    tasks: [...args.tasks],
    reports: [...args.reports],
    completion, schedule, deadline, milestone, reporting,
    readiness,
    health
  };
}

export function loadWeights(raw: unknown): ComponentWeights {
  if (typeof raw !== "object" || raw === null) return DEFAULT_WEIGHTS;
  const r = raw as Record<string, unknown>;
  const toNum = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback;
  return {
    completion: toNum(r.completion, DEFAULT_WEIGHTS.completion),
    schedule: toNum(r.schedule, DEFAULT_WEIGHTS.schedule),
    deadline: toNum(r.deadline, DEFAULT_WEIGHTS.deadline),
    milestone: toNum(r.milestone, DEFAULT_WEIGHTS.milestone),
    reporting: toNum(r.reporting, DEFAULT_WEIGHTS.reporting)
  };
}
