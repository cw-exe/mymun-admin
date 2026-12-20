import { describe, it, expect } from "vitest";
import {
  parseDecisionRegister, parseRiskRegister, parseApprovalTracker, parseMeetingActions
} from "@/lib/parsers/registers";

describe("parseDecisionRegister", () => {
  const header = ["Decision ID", "Date", "Decision / question", "Decision owner", "Outcome / rationale", "Status", "Next review", "Linked task ID", "Evidence / URL"];
  it("parses a healthy row", () => {
    const res = parseDecisionRegister({ headerRow: header, dataRows: [["D-001", "2026-12-21", "Should we adopt X?", "SG", "Yes, adopted", "Closed", "", "ACD-002", "https://x"]] });
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0]!.decisionId).toBe("D-001");
    expect(res.rows[0]!.evidenceUrl).toBe("https://x");
    expect(res.issues).toHaveLength(0);
  });
  it("skips blank rows", () => {
    const res = parseDecisionRegister({ headerRow: header, dataRows: [["", "", "", "", "", "", "", "", ""]] });
    expect(res.rows).toHaveLength(0);
    expect(res.issues).toHaveLength(0);
  });
  it("flags missing ID with content", () => {
    const res = parseDecisionRegister({ headerRow: header, dataRows: [["", "2026-12-21", "x", "y", "", "", "", "", ""]] });
    expect(res.issues[0]!.kind).toBe("missing_id");
  });
  it("detects duplicate IDs", () => {
    const res = parseDecisionRegister({ headerRow: header, dataRows: [["D-001", "", "a", "", "", "", "", "", ""], ["D-001", "", "b", "", "", "", "", "", ""]] });
    expect(res.rows).toHaveLength(1);
    expect(res.issues.some(i => i.kind === "duplicate_id")).toBe(true);
  });
  it("rejects header drift", () => {
    const bad: unknown[] = [...header]; bad[0] = "ID";
    const res = parseDecisionRegister({ headerRow: bad, dataRows: [] });
    expect(res.issues[0]!.kind).toBe("header_mismatch");
  });
});

describe("parseRiskRegister", () => {
  const header = ["Risk ID", "Risk / issue", "Department", "Owner", "Likelihood", "Impact", "Mitigation / next action", "Review due", "Status", "Linked task ID"];
  it("parses a healthy row", () => {
    const res = parseRiskRegister({ headerRow: header, dataRows: [["R-001", "Venue fallback", "LOG", "USG", "Medium", "High", "Reserve backup venue", "2027-01-15", "Open", "LOG-010"]] });
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0]!.reviewDue).toBe("2027-01-15");
  });
});

describe("parseApprovalTracker", () => {
  const header = ["Approval ID", "Approval / document", "Approving party", "Owner", "Target date", "Submitted on", "Approved on", "Status", "Next action", "Evidence / URL", "Linked task ID"];
  it("parses a healthy row", () => {
    const res = parseApprovalTracker({ headerRow: header, dataRows: [["A-001", "UKM approval letter", "UKM", "SG", "2027-01-30", "2027-01-05", "", "Pending", "Follow up", "", "SEC-005"]] });
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0]!.approvedOn).toBeNull();
  });
});

describe("parseMeetingActions", () => {
  const header = ["Action ID", "Meeting date", "Action / decision", "Owner", "Due date", "Status", "Linked task ID", "Minutes / evidence", "Notes"];
  it("parses a healthy row", () => {
    const res = parseMeetingActions({ headerRow: header, dataRows: [["M-001", "2026-12-20", "Finalise academic topics", "USG-ACD", "2027-01-10", "In progress", "ACD-001", "https://minutes", "n.a."]] });
    expect(res.rows).toHaveLength(1);
    expect(res.rows[0]!.minutesUrl).toBe("https://minutes");
  });
});
