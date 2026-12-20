import { describe, it, expect } from "vitest";
import { parseWeeklyReports } from "@/lib/parsers/reports";
import { WEEKLY_REPORT_HEADERS_B_TO_K } from "@/lib/constants/sheets-contract";

const HEADER = WEEKLY_REPORT_HEADERS_B_TO_K.slice(0, 9);

function row(overrides: Partial<Record<string, unknown>> = {}): unknown[] {
  const base: Record<string, unknown> = {
    "Week of (Mon)": "2026-12-21",
    "Due (Sun)": "2026-12-27",
    "Submitted on": "",
    "Prepared by": "",
    "Achievements / evidence": "",
    "Next week commitments": "",
    "Blockers": "",
    "Support needed": "",
    "Evidence / URL": ""
  };
  const r = { ...base, ...overrides };
  return HEADER.map(h => r[h]);
}

describe("parseWeeklyReports", () => {
  it("marks a future week as Upcoming", () => {
    const res = parseWeeklyReports({
      asOf: "2026-12-20", planningStart: null, planningEnd: null,
      headerRow: HEADER, dataRows: [row()]
    });
    expect(res.reports[0]!.state).toBe("Upcoming");
    expect(res.issues).toHaveLength(0);
  });

  it("marks the current week without a submission as Due this week", () => {
    const res = parseWeeklyReports({
      asOf: "2026-12-23", planningStart: null, planningEnd: null,
      headerRow: HEADER, dataRows: [row()]
    });
    expect(res.reports[0]!.state).toBe("Due this week");
  });

  it("marks a past unsubmitted week as Missing", () => {
    const res = parseWeeklyReports({
      asOf: "2027-01-05", planningStart: null, planningEnd: null,
      headerRow: HEADER, dataRows: [row()]
    });
    expect(res.reports[0]!.state).toBe("Missing");
  });

  it("marks on-time submission", () => {
    const res = parseWeeklyReports({
      asOf: "2027-01-05", planningStart: null, planningEnd: null,
      headerRow: HEADER,
      dataRows: [row({ "Submitted on": "2026-12-27", "Prepared by": "SG", "Achievements / evidence": "Scope sign-off" })]
    });
    expect(res.reports[0]!.state).toBe("Submitted on time");
  });

  it("marks late submission", () => {
    const res = parseWeeklyReports({
      asOf: "2027-01-05", planningStart: null, planningEnd: null,
      headerRow: HEADER,
      dataRows: [row({ "Submitted on": "2026-12-30", "Prepared by": "SG", "Achievements / evidence": "Scope sign-off" })]
    });
    expect(res.reports[0]!.state).toBe("Submitted late");
  });

  it("accepts 'No work this week' as a legitimate submission", () => {
    const res = parseWeeklyReports({
      asOf: "2027-01-05", planningStart: null, planningEnd: null,
      headerRow: HEADER,
      dataRows: [row({ "Submitted on": "2026-12-27", "Prepared by": "SG", "Achievements / evidence": "No work this week" })]
    });
    expect(res.reports[0]!.state).toBe("Submitted on time");
  });

  it("marks incomplete when submitted without reporter", () => {
    const res = parseWeeklyReports({
      asOf: "2027-01-05", planningStart: null, planningEnd: null,
      headerRow: HEADER,
      dataRows: [row({ "Submitted on": "2026-12-27", "Achievements / evidence": "Scope sign-off" })]
    });
    expect(res.reports[0]!.state).toBe("Incomplete");
    expect(res.issues.some(i => i.kind === "missing_prepared_by")).toBe(true);
  });

  it("detects future submission date", () => {
    const res = parseWeeklyReports({
      asOf: "2026-12-20", planningStart: null, planningEnd: null,
      headerRow: HEADER,
      dataRows: [row({ "Submitted on": "2027-05-01", "Prepared by": "SG", "Achievements / evidence": "x" })]
    });
    expect(res.issues.some(i => i.kind === "future_submitted")).toBe(true);
  });

  it("detects header drift", () => {
    const bad: unknown[] = [...HEADER];
    bad[3] = "Author";
    const res = parseWeeklyReports({
      asOf: "2026-12-20", planningStart: null, planningEnd: null,
      headerRow: bad, dataRows: [row()]
    });
    expect(res.reports).toHaveLength(0);
    expect(res.issues[0]!.kind).toBe("header_mismatch");
  });

  it("detects duplicate week rows", () => {
    const res = parseWeeklyReports({
      asOf: "2027-01-10", planningStart: null, planningEnd: null,
      headerRow: HEADER, dataRows: [row(), row()]
    });
    expect(res.issues.some(i => i.kind === "duplicate_week")).toBe(true);
  });
});
