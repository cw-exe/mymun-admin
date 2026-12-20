import type { ParsedTask } from "@/lib/parsers/tasks";
import type { ParsedReport } from "@/lib/parsers/reports";
import type { CalendarDate } from "@/lib/dates";

/**
 * Shared metric contract — brief §6. Every component is either known in [0,1]
 * or explicitly `null`. We never substitute zero for missing data.
 *
 * `coverage` describes the denominator + exclusions so a human reading the
 * dashboard can see how much of the picture is observed vs. assumed.
 */

export interface Coverage {
  /** How many rows were considered. */
  denominator: number;
  /** How many of those had enough information to score. */
  numerator: number;
  /** Rows we excluded and why. Keyed by reason. */
  excluded: Record<string, number>;
}

export interface Component {
  /** Score in [0, 1]. Null means insufficient data for this component. */
  value: number | null;
  coverage: Coverage;
  /** Human-readable explanation of what was measured. */
  explanation: string;
}

export const COMPONENT_IDS = ["completion", "schedule", "deadline", "milestone", "reporting"] as const;
export type ComponentId = (typeof COMPONENT_IDS)[number];

export type ComponentWeights = Record<ComponentId, number>;

export interface EvaluationSettings {
  version: number;
  weights: ComponentWeights;
  thresholds: {
    onTrackSchedule: number;    // default 0.90
    needsAttentionSchedule: number; // default 0.70
    freshnessHours: number;     // default 24
  };
}

export const DEFAULT_WEIGHTS: ComponentWeights = {
  completion: 25,
  schedule: 30,
  deadline: 20,
  milestone: 15,
  reporting: 10
};

export const DEFAULT_THRESHOLDS = {
  onTrackSchedule: 0.90,
  needsAttentionSchedule: 0.70,
  freshnessHours: 24
};

export type HealthStatus =
  | "on_track"
  | "needs_attention"
  | "behind_schedule"
  | "insufficient_data"
  | "not_started";

export interface Readiness {
  /** 0–100 or null when insufficient data. */
  value: number | null;
  /** Effective sum of weights of available components. */
  availableWeight: number;
  /** When provisional, some components were unavailable and we still scored. */
  provisional: boolean;
  /** When insufficient_data, we refuse to score at all. */
  insufficient: boolean;
  components: Record<ComponentId, Component>;
  explanation: string;
}

export interface DepartmentEvaluation {
  departmentId: string;
  asOf: CalendarDate;
  tasks: ParsedTask[]; // not persisted — produced by the evaluator from DB rows
  reports: ParsedReport[];
  completion: Component;
  schedule: Component;
  deadline: Component;
  milestone: Component;
  reporting: Component;
  readiness: Readiness;
  health: {
    status: HealthStatus;
    reasons: string[];
  };
}
