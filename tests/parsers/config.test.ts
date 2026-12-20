import { describe, it, expect } from "vitest";
import { parseConfiguration } from "@/lib/parsers/config";
import { CONFIG_KEYS } from "@/lib/constants/sheets-contract";

function buildRows(overrides: Partial<Record<keyof typeof CONFIG_KEYS, unknown>> = {}) {
  const defaults: Record<keyof typeof CONFIG_KEYS, unknown> = {
    C5:  "1.0.0",
    C6:  "MYMUN 2027",
    C7:  "ACD",
    C8:  "Academics",
    C9:  "USG of Academics",
    C10: "2026-12-21",
    C11: "2027-05-23",
    C12: "",
    C13: "",
    C14: "",
    C15: "",
    C16: "",
    C17: "Task Register",
    C18: "ACD-",
    C19: 100,
    C20: "Monday–Sunday",
    C21: 25,
    C22: ""
  };
  const values = { ...defaults, ...overrides };
  return (Object.keys(CONFIG_KEYS) as (keyof typeof CONFIG_KEYS)[]).map(k => [CONFIG_KEYS[k], values[k]]);
}

describe("parseConfiguration", () => {
  it("accepts a healthy configuration", () => {
    const res = parseConfiguration(buildRows(), "ACD");
    expect(res.config?.departmentId).toBe("ACD");
    expect(res.config?.planningStart).toBe("2026-12-21");
    expect(res.issues.filter(i => i.severity === "error")).toHaveLength(0);
  });

  it("rejects a wrong schema version", () => {
    const res = parseConfiguration(buildRows({ C5: "0.9.0" }), "ACD");
    expect(res.config).toBeNull();
    expect(res.issues.some(i => i.key === "Schema version")).toBe(true);
  });

  it("rejects swapped department ID", () => {
    const res = parseConfiguration(buildRows({ C7: "FIN" }), "ACD");
    expect(res.config).toBeNull();
    expect(res.issues.some(i => i.key === "Department ID")).toBe(true);
  });

  it("rejects reversed planning window", () => {
    const res = parseConfiguration(buildRows({ C10: "2027-05-23", C11: "2026-12-21" }), "ACD");
    expect(res.config).toBeNull();
    expect(res.issues.some(i => i.key === "Planning end")).toBe(true);
  });

  it("rejects wrong source tab for SEC", () => {
    const res = parseConfiguration(
      buildRows({ C7: "SEC", C8: "Secretariat", C9: "SG / DSG", C18: "SEC-", C17: "Task Register" }),
      "SEC"
    );
    expect(res.issues.some(i => i.key === "Task source tab")).toBe(true);
  });

  it("warns when task ID prefix does not end with -", () => {
    const res = parseConfiguration(buildRows({ C18: "ACD" }), "ACD");
    expect(res.issues.some(i => i.key === "Task ID prefix" && i.severity === "warning")).toBe(true);
  });

  it("detects header drift", () => {
    const rows = buildRows();
    rows[0]![0] = "Schema"; // was "Schema version"
    const res = parseConfiguration(rows, "ACD");
    expect(res.config).toBeNull();
    expect(res.issues.some(i => /Expected label/.test(i.message))).toBe(true);
  });
});
