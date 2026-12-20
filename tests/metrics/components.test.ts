import { describe, it, expect } from "vitest";
import {
  completionComponent, scheduleComponent, deadlineComponent, milestoneComponent, reportingComponent
} from "@/lib/metrics/components";
import type { ParsedTask } from "@/lib/parsers/tasks";
import type { ParsedReport, ReportState } from "@/lib/parsers/reports";

function task(o: Partial<ParsedTask> = {}): ParsedTask {
  return {
    taskId: o.taskId ?? "T-001",
    title: "test",
    owner: "o",
    startDate: o.startDate ?? "2026-12-21",
    dueDate: o.dueDate ?? "2027-01-20",
    priority: o.priority ?? "Normal",
    milestone: o.milestone ?? "No",
    status: o.status ?? "In progress",
    rawProgress: o.rawProgress ?? 50,
    effectiveProgress: o.effectiveProgress ?? { kind: "known", value: 50 },
    dependencyIds: [],
    evidenceUrl: null,
    blockerNote: null,
    lastUpdated: null,
    completedOn: o.completedOn ?? null,
    sourceRow: 8,
    warnings: []
  };
}

function report(o: Partial<ParsedReport> = {}): ParsedReport {
  return {
    weekOfMonday: o.weekOfMonday ?? "2026-12-21",
    dueSunday: o.dueSunday ?? "2026-12-27",
    submittedOn: o.submittedOn ?? null,
    preparedBy: "sg",
    achievements: "x",
    nextWeekCommitments: "",
    blockers: "",
    supportNeeded: "",
    evidenceUrl: null,
    state: (o.state ?? "Submitted on time") as ReportState,
    sourceRow: 8,
    warnings: []
  };
}

const ASOF = "2027-01-05"; // Tuesday

describe("completionComponent", () => {
  it("returns null for no tasks", () => {
    expect(completionComponent([]).value).toBeNull();
  });
  it("counts marked Complete over total", () => {
    const c = completionComponent([
      task({ status: "Complete" }), task({ status: "In progress" }), task({ status: "Not started" })
    ]);
    expect(c.value).toBeCloseTo(1 / 3, 10);
  });
});

describe("scheduleComponent", () => {
  it("returns null when no eligible tasks (all future)", () => {
    const c = scheduleComponent([task({ startDate: "2027-05-01", dueDate: "2027-05-30" })], ASOF);
    expect(c.value).toBeNull();
  });
  it("gives 1.0 when actual >= expected", () => {
    // 15-day task starting 2026-12-21, due 2027-01-04 (15 days inclusive).
    // asOf 2027-01-05 is past due -> expected = clamp(elapsed/total,0,1) = 1
    // actual 100 / 100 = 1 -> score = 1
    const c = scheduleComponent([task({ startDate: "2026-12-21", dueDate: "2027-01-04", effectiveProgress: { kind: "known", value: 100 } })], ASOF);
    expect(c.value).toBe(1);
  });
  it("excludes tasks with unknown progress", () => {
    const c = scheduleComponent([task({ effectiveProgress: { kind: "unknown", reason: "progress_missing" } })], ASOF);
    expect(c.value).toBeNull();
    expect(c.coverage.excluded.unknown_progress).toBe(1);
  });
});

describe("deadlineComponent", () => {
  it("counts an open task past due as missed", () => {
    const c = deadlineComponent([task({ dueDate: "2026-12-30" })], ASOF);
    expect(c.value).toBe(0);
    expect(c.coverage.numerator).toBe(1);
  });
  it("counts an on-time completion", () => {
    const c = deadlineComponent([task({ status: "Complete", dueDate: "2026-12-30", completedOn: "2026-12-29", effectiveProgress: { kind: "known", value: 100 } })], ASOF);
    expect(c.value).toBe(1);
  });
  it("counts a late completion as missed", () => {
    const c = deadlineComponent([task({ status: "Complete", dueDate: "2026-12-30", completedOn: "2027-01-02", effectiveProgress: { kind: "known", value: 100 } })], ASOF);
    expect(c.value).toBe(0);
  });
  it("excludes due-today still-open from denominator", () => {
    const c = deadlineComponent([task({ dueDate: ASOF })], ASOF);
    expect(c.value).toBeNull();
    expect(c.coverage.excluded.not_yet_due).toBe(1);
  });
});

describe("milestoneComponent", () => {
  it("returns null when no critical milestones eligible", () => {
    const c = milestoneComponent([task()], ASOF);
    expect(c.value).toBeNull();
  });
  it("evaluates a critical milestone that has started", () => {
    const c = milestoneComponent([task({ milestone: "Yes", priority: "Critical", startDate: "2026-12-21", dueDate: "2027-01-10", effectiveProgress: { kind: "known", value: 50 } })], ASOF);
    expect(c.value).not.toBeNull();
    expect(c.value).toBeGreaterThan(0);
  });
});

describe("reportingComponent", () => {
  it("returns null when no closed weeks", () => {
    const c = reportingComponent([report({ dueSunday: "2027-05-01" })], ASOF);
    expect(c.value).toBeNull();
  });
  it("on-time / closed", () => {
    const c = reportingComponent([
      report({ dueSunday: "2026-12-27", state: "Submitted on time" }),
      report({ dueSunday: "2027-01-03", state: "Missing" })
    ], ASOF);
    expect(c.value).toBeCloseTo(0.5, 10);
  });
});
