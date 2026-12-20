import { describe, it, expect } from "vitest";
import { generateBriefing } from "@/lib/briefings/generate";
import type { DepartmentEvaluation } from "@/lib/metrics/types";
import type { ParsedTask } from "@/lib/parsers/tasks";
import type { ParsedReport } from "@/lib/parsers/reports";
import type { DepartmentId } from "@/lib/constants/departments";

function mkTask(o: Partial<ParsedTask> = {}): ParsedTask {
  return {
    taskId: o.taskId ?? "ACD-001", title: o.title ?? "t", owner: o.owner ?? "o",
    startDate: o.startDate ?? "2026-12-21", dueDate: o.dueDate ?? "2027-01-10",
    priority: o.priority ?? "Normal", milestone: o.milestone ?? "No",
    status: o.status ?? "In progress", rawProgress: o.rawProgress ?? 50,
    effectiveProgress: o.effectiveProgress ?? { kind: "known", value: 50 },
    dependencyIds: [], evidenceUrl: null, blockerNote: null,
    lastUpdated: null, completedOn: o.completedOn ?? null, sourceRow: 8, warnings: []
  };
}

function mkReport(o: Partial<ParsedReport> = {}): ParsedReport {
  return {
    weekOfMonday: o.weekOfMonday ?? "2026-12-21",
    dueSunday: o.dueSunday ?? "2026-12-27",
    submittedOn: o.submittedOn ?? null,
    preparedBy: o.preparedBy ?? "x",
    achievements: o.achievements ?? "",
    nextWeekCommitments: "", blockers: "", supportNeeded: "",
    evidenceUrl: null,
    state: o.state ?? "Submitted on time",
    sourceRow: 8, warnings: []
  };
}

function mkEval(id: DepartmentId, tasks: ParsedTask[], reports: ParsedReport[] = []): DepartmentEvaluation {
  const c = (v: number | null) => ({ value: v, coverage: { denominator: tasks.length, numerator: tasks.length, excluded: {} }, explanation: "" });
  return {
    departmentId: id, asOf: "2027-01-05", tasks, reports,
    completion: c(0.3), schedule: c(0.85), deadline: c(0.9), milestone: c(null), reporting: c(1),
    readiness: { value: 70, availableWeight: 85, provisional: true, insufficient: false, components: { completion: c(0.3), schedule: c(0.85), deadline: c(0.9), milestone: c(null), reporting: c(1) }, explanation: "" },
    health: { status: "on_track", reasons: [] }
  };
}

describe("generateBriefing", () => {
  it("produces a complete briefing shape for a connected department", () => {
    const tasks = [
      mkTask({ taskId: "ACD-001", status: "Complete", completedOn: "2026-12-28" }),
      mkTask({ taskId: "ACD-002", status: "In progress", dueDate: "2027-01-03" }), // overdue by 2 days
      mkTask({ taskId: "ACD-003", status: "Blocked" })
    ];
    const evaluations = new Map<DepartmentId, DepartmentEvaluation>();
    evaluations.set("ACD", mkEval("ACD", tasks));

    const b = generateBriefing({ evaluations, connectedCount: 1, asOf: "2027-01-05" });

    expect(b.weekOf).toBe("2027-01-05" <= "2027-01-04" ? "" : "2027-01-04"); // Monday of week containing 2027-01-05
    expect(b.sourceCoverage).toEqual({ connected: 1, expected: 8 });
    expect(b.departments.find(d => d.id === "ACD")?.taskCount).toBe(3);
    expect(b.totals.openOverdue).toBeGreaterThanOrEqual(1);
    expect(b.totals.openBlocked).toBeGreaterThanOrEqual(1);
    // At least one critical/high action since there's a blocked task
    expect(b.actions.some(a => /unblock/i.test(a.text))).toBe(true);
    // Caveats mention the 7 unconnected departments
    expect(b.caveats.some(c => /1 of 8/.test(c))).toBe(true);
  });

  it("marks schedule null and caveats it when no tasks are eligible", () => {
    const evaluations = new Map<DepartmentId, DepartmentEvaluation>();
    const b = generateBriefing({ evaluations, connectedCount: 0, asOf: "2027-01-05" });
    expect(b.conferenceScheduleAttainment).toBeNull();
    expect(b.caveats.join(" ")).toMatch(/Schedule attainment is withheld/);
  });

  it("orders departments by brief's Overview export order", () => {
    const tasks = [mkTask()];
    const evaluations = new Map<DepartmentId, DepartmentEvaluation>();
    evaluations.set("FIN", mkEval("FIN", tasks));
    evaluations.set("ACD", mkEval("ACD", tasks));
    const b = generateBriefing({ evaluations, connectedCount: 2, asOf: "2027-01-05" });
    const connectedIds = b.departments.filter(d => d.taskCount > 0).map(d => d.id);
    expect(connectedIds).toEqual(["ACD", "FIN"]);
  });

  it("includes only tasks due in the next 7 days in upcomingWeek", () => {
    const tasks = [
      mkTask({ taskId: "A-1", dueDate: "2027-01-06" }),  // 1 day away
      mkTask({ taskId: "A-2", dueDate: "2027-01-20" }),  // 15 days away
      mkTask({ taskId: "A-3", dueDate: "2027-01-12" })   // 7 days away (inclusive)
    ];
    const evaluations = new Map<DepartmentId, DepartmentEvaluation>();
    evaluations.set("ACD", mkEval("ACD", tasks));
    const b = generateBriefing({ evaluations, connectedCount: 1, asOf: "2027-01-05" });
    const ids = b.upcomingWeek.map(u => u.taskId);
    expect(ids).toContain("A-1");
    expect(ids).toContain("A-3");
    expect(ids).not.toContain("A-2");
  });
});
