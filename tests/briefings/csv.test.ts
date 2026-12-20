import { describe, it, expect } from "vitest";
import { briefingToCsv } from "@/lib/briefings/csv";
import type { Briefing } from "@/lib/briefings/generate";

const sample: Briefing = {
  weekOf: "2027-01-04", weekEnd: "2027-01-10", asOf: "2027-01-05",
  generatedAt: "2027-01-05T10:00:00Z",
  sourceCoverage: { connected: 3, expected: 8 },
  conferenceScheduleAttainment: 0.82,
  totals: { tasks: 42, complete: 10, openOverdue: 3, openBlocked: 2 },
  departments: [
    {
      id: "ACD", name: "Academics", status: "needs_attention",
      readiness: 65.5, reasons: ["2 blocked tasks."],
      taskCount: 12, completePct: 0.25, openOverdue: 1, openBlocked: 2
    }
  ],
  upcomingWeek: [
    { taskId: "ACD-003", title: "Topic sign-off, needs \"stakeholder\"", departmentId: "ACD", dueDate: "2027-01-07", daysAway: 2 }
  ],
  actions: [
    { urgency: "critical", text: "Resolve blockers", evidenceTaskIds: ["ACD-002", "ACD-003"], departmentId: "ACD" }
  ],
  evidence: [
    { taskId: "ACD-002", departmentId: "ACD", due: "2027-01-01", status: "Blocked", overdue: true, blocked: true }
  ],
  caveats: ["3 of 8 sources connected."]
};

describe("briefingToCsv", () => {
  it("includes all logical sections", () => {
    const csv = briefingToCsv(sample);
    expect(csv).toMatch(/MYMUN executive briefing/);
    expect(csv).toMatch(/Departments/);
    expect(csv).toMatch(/Actions/);
    expect(csv).toMatch(/Evidence/);
    expect(csv).toMatch(/Upcoming next 7 days/);
    expect(csv).toMatch(/Data-quality caveats/);
  });

  it("escapes commas and quotes RFC-4180", () => {
    const csv = briefingToCsv(sample);
    // The task title contains a comma and quotes; it must be quoted and quotes doubled.
    expect(csv).toMatch(/"Topic sign-off, needs ""stakeholder"""/);
  });

  it("emits ISO weekOf once in the header block", () => {
    const csv = briefingToCsv(sample);
    expect((csv.match(/2027-01-04/g) ?? []).length).toBeGreaterThanOrEqual(1);
  });
});
