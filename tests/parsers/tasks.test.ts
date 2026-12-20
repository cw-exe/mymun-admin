import { describe, it, expect } from "vitest";
import { parseTaskRegister } from "@/lib/parsers/tasks";
import { TASK_HEADERS_B_TO_T } from "@/lib/constants/sheets-contract";

const HEADER = TASK_HEADERS_B_TO_T.slice(0, 14);

function row(overrides: Partial<Record<string, unknown>> = {}): unknown[] {
  const base: Record<string, unknown> = {
    "Task ID": "ACD-001",
    "Task / deliverable": "Draft committee topic list",
    "Owner": "Academics lead",
    "Start date": "2026-12-21",
    "Due date": "2027-01-10",
    "Priority": "High",
    "Milestone?": "No",
    "Status": "In progress",
    "Progress (%)": 40,
    "Dependency IDs": "",
    "Evidence / URL": "",
    "Blocker / next action": "",
    "Last updated": "2026-12-19",
    "Completed on": ""
  };
  const r = { ...base, ...overrides };
  return HEADER.map(h => r[h]);
}

const COMMON = { taskIdPrefix: "ACD-", asOf: "2026-12-20", headerRow: HEADER } as const;

describe("parseTaskRegister", () => {
  it("parses a healthy row", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row()] });
    expect(res.tasks).toHaveLength(1);
    expect(res.tasks[0]!.effectiveProgress).toEqual({ kind: "known", value: 40 });
    expect(res.issues).toHaveLength(0);
    expect(res.provisional).toBe(false);
  });

  it("rejects fractional progress like 0.4", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ "Progress (%)": 0.4 })] });
    expect(res.issues.some(i => i.kind === "invalid_progress")).toBe(true);
    expect(res.tasks[0]!.effectiveProgress).toEqual({ kind: "unknown", reason: "progress_missing" });
  });

  it("flags Complete without a completion date", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ Status: "Complete", "Progress (%)": 100, "Completed on": "" })] });
    expect(res.issues.some(i => i.kind === "completed_without_date")).toBe(true);
    expect(res.tasks[0]!.effectiveProgress).toEqual({ kind: "known", value: 100 });
  });

  it("flags Complete with contradictory progress", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ Status: "Complete", "Progress (%)": 80, "Completed on": "2027-01-05" })] });
    expect(res.issues.some(i => i.kind === "contradictory_progress")).toBe(true);
    expect(res.tasks[0]!.effectiveProgress).toEqual({ kind: "known", value: 100 });
  });

  it("flags reversed start/due dates", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ "Start date": "2027-01-10", "Due date": "2026-12-21" })] });
    expect(res.issues.some(i => i.kind === "reversed_dates")).toBe(true);
  });

  it("quarantines duplicate task IDs and marks result provisional", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row(), row()] });
    expect(res.tasks).toHaveLength(0);
    expect(res.quarantinedRows).toEqual([8, 9]);
    expect(res.provisional).toBe(true);
    expect(res.issues.some(i => i.kind === "duplicate_id")).toBe(true);
  });

  it("ignores rows that are entirely blank", () => {
    const empty = HEADER.map(() => "");
    const res = parseTaskRegister({ ...COMMON, dataRows: [empty, row()] });
    expect(res.tasks).toHaveLength(1);
    expect(res.tasks[0]!.sourceRow).toBe(9);
  });

  it("detects header drift", () => {
    const bad: unknown[] = [...HEADER];
    bad[7] = "State"; // was "Status"
    const res = parseTaskRegister({ ...COMMON, headerRow: bad, dataRows: [row()] });
    expect(res.tasks).toHaveLength(0);
    expect(res.issues[0]!.kind).toBe("header_mismatch");
  });

  it("warns when the prefix doesn't match", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ "Task ID": "FIN-001" })] });
    expect(res.issues.some(i => i.kind === "prefix_mismatch")).toBe(true);
  });

  it("flags self-dependency", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ "Dependency IDs": "ACD-001" })] });
    expect(res.issues.some(i => i.kind === "self_dependency")).toBe(true);
  });

  it("flags future Last updated date", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ "Last updated": "2027-05-01" })] });
    expect(res.issues.some(i => i.kind === "future_last_updated")).toBe(true);
  });

  it("flags completion date in the future", () => {
    const res = parseTaskRegister({
      ...COMMON,
      dataRows: [row({ Status: "Complete", "Progress (%)": 100, "Completed on": "2027-05-01" })]
    });
    expect(res.issues.some(i => i.kind === "completion_after_asof")).toBe(true);
  });

  it("Not started maps to 0 regardless of blank progress", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ Status: "Not started", "Progress (%)": "" })] });
    expect(res.tasks[0]!.effectiveProgress).toEqual({ kind: "known", value: 0 });
  });

  it("Unassigned status yields unknown effective progress", () => {
    const res = parseTaskRegister({ ...COMMON, dataRows: [row({ Status: "", "Progress (%)": 20 })] });
    expect(res.tasks[0]!.status).toBe("Unassigned");
    expect(res.tasks[0]!.effectiveProgress).toEqual({ kind: "unknown", reason: "status_missing" });
  });

  it("row with content but no Task ID is a data issue, not a task", () => {
    const r = row({ "Task ID": "" });
    const res = parseTaskRegister({ ...COMMON, dataRows: [r] });
    expect(res.tasks).toHaveLength(0);
    expect(res.issues.some(i => i.kind === "missing_id")).toBe(true);
  });
});
