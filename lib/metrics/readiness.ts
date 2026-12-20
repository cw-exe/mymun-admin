import type {
  Component, ComponentId, ComponentWeights, DEFAULT_WEIGHTS as _, HealthStatus, Readiness
} from "./types";
import { COMPONENT_IDS } from "./types";

/**
 * Compute the weighted readiness score (brief §6.2).
 *
 *   weightedScore = 100 * Σ (w_i * c_i) / Σ (w_i for available components)
 *
 * We refuse to score when:
 *   - the schedule component is unavailable AND no other component covers
 *     at least 70% of tasks (brief: "fewer than 70% tasks have both valid
 *     dates and known progress ... label score Insufficient data").
 *
 * When some components are unavailable but data is otherwise adequate, we
 * label the score Provisional and show the effective weight. We never
 * substitute zero for a missing component.
 */
export function computeReadiness(
  components: Record<ComponentId, Component>,
  weights: ComponentWeights,
  totalTasks: number
): Readiness {
  // "Adequate" coverage gate: brief says 70% of tasks need both valid dates
  // and known progress. We approximate this by looking at the schedule
  // component's numerator / total tasks.
  const schedCoverage = totalTasks > 0
    ? (components.schedule.coverage.numerator / totalTasks)
    : 0;
  const scheduleMissing = components.schedule.value === null;
  if (totalTasks === 0 || (scheduleMissing && schedCoverage < 0.70)) {
    return {
      value: null,
      availableWeight: 0,
      provisional: false,
      insufficient: true,
      components,
      explanation: totalTasks === 0
        ? "No tasks tracked yet."
        : "Schedule baseline unavailable and fewer than 70% of tasks have valid dates with known progress."
    };
  }

  let numeratorSum = 0;
  let availableWeight = 0;
  const unavailable: ComponentId[] = [];
  for (const id of COMPONENT_IDS) {
    const c = components[id];
    const w = weights[id];
    if (c.value === null || !Number.isFinite(c.value)) {
      unavailable.push(id);
      continue;
    }
    numeratorSum += w * c.value;
    availableWeight += w;
  }

  if (availableWeight === 0) {
    return {
      value: null,
      availableWeight: 0,
      provisional: false,
      insufficient: true,
      components,
      explanation: "No components could be evaluated."
    };
  }

  const score = 100 * (numeratorSum / availableWeight);
  const provisional = unavailable.length > 0;

  return {
    value: score,
    availableWeight,
    provisional,
    insufficient: false,
    components,
    explanation: provisional
      ? `Provisional: ${unavailable.join(", ")} unavailable (${availableWeight}/100 weight applied).`
      : `All five components evaluated.`
  };
}

/**
 * Health classification — brief §6.3. Applied in strict order.
 *
 *  1. Insufficient data (source stale, no tasks, invalid schema, ...).
 *  2. Behind schedule — any known overdue Critical task OR overdue Critical
 *     milestone OR schedule attainment < 70%.
 *  3. Needs attention — schedule 70-<90%, any overdue noncritical open task,
 *     any blocked open task, missing closed weekly report, or material data
 *     issue.
 *  4. On track — schedule >= 90% and no prior trigger.
 *  5. Not started / no schedule baseline — valid future tasks but none
 *     eligible yet.
 *
 * Reasons are human-readable triggers so the dashboard can explain the
 * classification without the user clicking into the raw rows.
 */
export function classifyHealth(args: {
  readiness: Readiness;
  thresholds: { onTrackSchedule: number; needsAttentionSchedule: number };
  openOverdueCritical: number;
  openOverdueCriticalMilestone: number;
  openOverdueNonCritical: number;
  openBlocked: number;
  missingClosedReports: number;
  materialDataIssues: number;
}): { status: HealthStatus; reasons: string[] } {
  const r = args.readiness;
  const schedule = r.components.schedule.value;

  if (r.insufficient) {
    return { status: "insufficient_data", reasons: [r.explanation] };
  }

  // Not started: schedule baseline unavailable but tasks exist.
  if (schedule === null) {
    return {
      status: "not_started",
      reasons: ["No tasks have reached their start date yet; schedule baseline not established."]
    };
  }

  const reasons: string[] = [];

  if (args.openOverdueCritical > 0) {
    reasons.push(`${args.openOverdueCritical} overdue Critical task${args.openOverdueCritical === 1 ? "" : "s"}.`);
  }
  if (args.openOverdueCriticalMilestone > 0) {
    reasons.push(`${args.openOverdueCriticalMilestone} overdue Critical milestone${args.openOverdueCriticalMilestone === 1 ? "" : "s"}.`);
  }
  if (schedule < args.thresholds.needsAttentionSchedule) {
    reasons.push(`Schedule attainment ${Math.round(schedule * 100)}% — below ${Math.round(args.thresholds.needsAttentionSchedule * 100)}%.`);
  }
  if (reasons.length > 0) {
    return { status: "behind_schedule", reasons };
  }

  if (schedule < args.thresholds.onTrackSchedule) {
    reasons.push(`Schedule attainment ${Math.round(schedule * 100)}% — in attention band (${Math.round(args.thresholds.needsAttentionSchedule * 100)}-${Math.round(args.thresholds.onTrackSchedule * 100)}%).`);
  }
  if (args.openOverdueNonCritical > 0) {
    reasons.push(`${args.openOverdueNonCritical} overdue open task${args.openOverdueNonCritical === 1 ? "" : "s"}.`);
  }
  if (args.openBlocked > 0) {
    reasons.push(`${args.openBlocked} blocked task${args.openBlocked === 1 ? "" : "s"}.`);
  }
  if (args.missingClosedReports > 0) {
    reasons.push(`${args.missingClosedReports} missing weekly report${args.missingClosedReports === 1 ? "" : "s"}.`);
  }
  if (args.materialDataIssues > 0) {
    reasons.push(`${args.materialDataIssues} data issue${args.materialDataIssues === 1 ? "" : "s"} flagged.`);
  }
  if (reasons.length > 0) {
    return { status: "needs_attention", reasons };
  }

  return { status: "on_track", reasons: [`Schedule attainment ${Math.round(schedule * 100)}%.`] };
}
