import { describe, it, expect } from "vitest";
import { buildOverviewExport } from "@/lib/exports/departmentOverview";
import type { DepartmentEvaluation } from "@/lib/metrics/types";
import type { ParsedTask } from "@/lib/parsers/tasks";
import type { DepartmentId } from "@/lib/constants/departments";

function mkEval(id: DepartmentId, tasks: ParsedTask[]): DepartmentEvaluation {
  const c = (v: number | null) => ({ value: v, coverage: { denominator: tasks.length, numerator: tasks.length, excluded: {} }, explanation: "" });
  return {
    departmentId: id, asOf: "2027-01-05", tasks, reports: [],
    completion: c(0.5), schedule: c(0.8), deadline: c(0.9), milestone: c(null), reporting: c(1),
    readiness: { value: 75, availableWeight: 85, provisional: true, insufficient: false, components: { completion: c(0.5), schedule: c(0.8), deadline: c(0.9), milestone: c(null), reporting: c(1) }, explanation: "" },
    health: { status: "on_track", reasons: [] }
  };
}

function task(overrides: Partial<ParsedTask>): ParsedTask {
  return {
    taskId: "t", title: "", owner: "", startDate: null, dueDate: null,
    priority: null, milestone: null, status: "In progress", rawProgress: null,
    effectiveProgress: { kind: "unknown", reason: "progress_missing" },
    dependencyIds: [], evidenceUrl: null, blockerNote: null,
    lastUpdated: null, completedOn: null, sourceRow: 0, warnings: [],
    ...overrides
  };
}

describe("buildOverviewExport", () => {
  it("produces 8 rows in brief order and blocks when any dept is unconnected", () => {
    const evaluations = new Map<DepartmentId, DepartmentEvaluation>();
    evaluations.set("ACD", mkEval("ACD", [task({ taskId: "a1", status: "Complete", effectiveProgress: { kind: "known", value: 100 } })]));

    const out = buildOverviewExport({ evaluations, snapshotDate: "2027-01-05", issuesByDept: new Map() });
    expect(out.rows).toHaveLength(8);
    expect(out.rows.map(r => r.departmentId)).toEqual(["ACD", "FIN", "MKT", "LOG", "COM", "CONF", "PR", "MED"]);
    expect(out.blocked).toBe(true);
    expect(out.blockReason).toMatch(/FIN/);
  });

  it("does not block when every contributing dept has an evaluation", () => {
    const evaluations = new Map<DepartmentId, DepartmentEvaluation>();
    const ids: DepartmentId[] = ["ACD", "FIN", "MKT", "LOG", "COM", "CONF", "PR", "MED"];
    for (const id of ids) {
      evaluations.set(id, mkEval(id, [task({ taskId: `${id}-1`, status: "In progress", effectiveProgress: { kind: "known", value: 40 } })]));
    }
    const out = buildOverviewExport({ evaluations, snapshotDate: "2027-01-05", issuesByDept: new Map() });
    expect(out.blocked).toBe(false);
    expect(out.rows.every(r => r.taskCount !== null)).toBe(true);
  });

  it("emits tab-separated values with 9 columns and one header row", () => {
    const evaluations = new Map<DepartmentId, DepartmentEvaluation>();
    const ids: DepartmentId[] = ["ACD", "FIN", "MKT", "LOG", "COM", "CONF", "PR", "MED"];
    for (const id of ids) {
      evaluations.set(id, mkEval(id, [task({ taskId: `${id}-1`, status: "Complete", effectiveProgress: { kind: "known", value: 100 } })]));
    }
    const out = buildOverviewExport({ evaluations, snapshotDate: "2027-01-05", issuesByDept: new Map() });
    const lines = out.tsv.split("\n");
    expect(lines).toHaveLength(9); // header + 8 depts
    expect(lines[0]!.split("\t")).toHaveLength(9);
    expect(lines[1]!.split("\t")[0]).toBe("ACD");
  });
});
