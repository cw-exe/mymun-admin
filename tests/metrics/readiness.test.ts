import { describe, it, expect } from "vitest";
import { computeReadiness, classifyHealth } from "@/lib/metrics/readiness";
import { DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS, type Component } from "@/lib/metrics/types";

/** Worked fixture from brief §10 test 6:
 *  components [.40, .80, .75, .50, 1.00] * weights [25,30,20,15,10]
 *  = .25*.4 + .30*.8 + .20*.75 + .15*.5 + .10*1
 *  = 0.1 + 0.24 + 0.15 + 0.075 + 0.10 = 0.665 → 66.5
 */
function mkComponent(value: number | null, numerator = 10): Component {
  return {
    value,
    coverage: { denominator: 10, numerator, excluded: {} },
    explanation: "test fixture"
  };
}

describe("computeReadiness — brief worked fixture", () => {
  it("[.40,.80,.75,.50,1.00] with default weights = 66.5", () => {
    const r = computeReadiness(
      {
        completion: mkComponent(0.40),
        schedule:   mkComponent(0.80),
        deadline:   mkComponent(0.75),
        milestone:  mkComponent(0.50),
        reporting:  mkComponent(1.00)
      },
      DEFAULT_WEIGHTS,
      10
    );
    expect(r.insufficient).toBe(false);
    expect(r.provisional).toBe(false);
    expect(r.availableWeight).toBe(100);
    expect(r.value).toBeCloseTo(66.5, 10);
  });

  it("drops milestone -> denominator 85, recompute without it", () => {
    const r = computeReadiness(
      {
        completion: mkComponent(0.40),
        schedule:   mkComponent(0.80),
        deadline:   mkComponent(0.75),
        milestone:  mkComponent(null),
        reporting:  mkComponent(1.00)
      },
      DEFAULT_WEIGHTS,
      10
    );
    expect(r.provisional).toBe(true);
    expect(r.availableWeight).toBe(85);
    // numerator = 25*.4 + 30*.8 + 20*.75 + 10*1 = 10 + 24 + 15 + 10 = 59
    // score = 100 * 59 / 85 = 69.411...
    expect(r.value).toBeCloseTo(100 * 59 / 85, 10);
  });

  it("returns insufficient when no tasks", () => {
    const r = computeReadiness(
      {
        completion: mkComponent(null),
        schedule:   mkComponent(null),
        deadline:   mkComponent(null),
        milestone:  mkComponent(null),
        reporting:  mkComponent(null)
      },
      DEFAULT_WEIGHTS,
      0
    );
    expect(r.insufficient).toBe(true);
    expect(r.value).toBeNull();
  });

  it("returns insufficient when schedule missing and coverage < 70%", () => {
    const r = computeReadiness(
      {
        completion: mkComponent(0.5),
        schedule:   mkComponent(null, 5), // coverage = 5/10 = 50%
        deadline:   mkComponent(0.5),
        milestone:  mkComponent(null),
        reporting:  mkComponent(0.5)
      },
      DEFAULT_WEIGHTS,
      10
    );
    expect(r.insufficient).toBe(true);
  });
});

describe("classifyHealth", () => {
  const baseline = {
    thresholds: DEFAULT_THRESHOLDS,
    openOverdueCritical: 0,
    openOverdueCriticalMilestone: 0,
    openOverdueNonCritical: 0,
    openBlocked: 0,
    missingClosedReports: 0,
    materialDataIssues: 0
  };

  const scheduleReadiness = (v: number | null) => ({
    value: v === null ? null : 50,
    availableWeight: 100,
    provisional: false,
    insufficient: false,
    components: {
      completion: mkComponent(0.5),
      schedule:   mkComponent(v),
      deadline:   mkComponent(0.5),
      milestone:  mkComponent(0.5),
      reporting:  mkComponent(0.5)
    },
    explanation: ""
  });

  it("flags Behind when any Critical task is overdue", () => {
    const h = classifyHealth({ ...baseline, readiness: scheduleReadiness(0.95), openOverdueCritical: 1 });
    expect(h.status).toBe("behind_schedule");
    expect(h.reasons[0]).toMatch(/Critical/);
  });

  it("flags Behind when schedule < 70%", () => {
    const h = classifyHealth({ ...baseline, readiness: scheduleReadiness(0.55) });
    expect(h.status).toBe("behind_schedule");
  });

  it("flags Needs attention in 70-<90% band", () => {
    const h = classifyHealth({ ...baseline, readiness: scheduleReadiness(0.80) });
    expect(h.status).toBe("needs_attention");
  });

  it("On track at >= 90% with no exceptions", () => {
    const h = classifyHealth({ ...baseline, readiness: scheduleReadiness(0.95) });
    expect(h.status).toBe("on_track");
  });

  it("Not started when schedule is null but readiness is scorable", () => {
    const r = scheduleReadiness(null);
    r.insufficient = false;
    const h = classifyHealth({ ...baseline, readiness: r });
    expect(h.status).toBe("not_started");
  });

  it("Insufficient when readiness refuses to score", () => {
    const r = scheduleReadiness(null);
    r.insufficient = true;
    r.explanation = "Not enough coverage.";
    const h = classifyHealth({ ...baseline, readiness: r });
    expect(h.status).toBe("insufficient_data");
    expect(h.reasons[0]).toBe("Not enough coverage.");
  });

  it("Needs attention when blocked tasks exist, even with good schedule", () => {
    const h = classifyHealth({ ...baseline, readiness: scheduleReadiness(0.95), openBlocked: 2 });
    expect(h.status).toBe("needs_attention");
    expect(h.reasons[0]).toMatch(/blocked/);
  });
});
