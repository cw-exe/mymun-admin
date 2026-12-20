/**
 * Sheets data contract, version 1.0.0 — see brief section 4.
 * Headers must match exactly by name, never merely by column position.
 */

export const SCHEMA_VERSION = "1.0.0";

export const CONFIGURATION_RANGE = "Configuration!B5:C22";

export const CONFIG_KEYS = {
  C5: "Schema version",
  C6: "Project",
  C7: "Department ID",
  C8: "Department",
  C9: "Responsible role",
  C10: "Planning start",
  C11: "Planning end",
  C12: "Confirmed conference start",
  C13: "Confirmed conference end",
  C14: "As-of date override",
  C15: "Effective as-of date",
  C16: "First planning Monday",
  C17: "Task source tab",
  C18: "Task ID prefix",
  C19: "Task rows",
  C20: "Reporting week",
  C21: "Timeline capacity",
  C22: "Window check"
} as const;

export const TASK_HEADERS_B_TO_T = [
  "Task ID",            // B
  "Task / deliverable", // C
  "Owner",              // D
  "Start date",         // E
  "Due date",           // F
  "Priority",           // G
  "Milestone?",         // H
  "Status",             // I
  "Progress (%)",       // J
  "Dependency IDs",     // K
  "Evidence / URL",     // L
  "Blocker / next action", // M
  "Last updated",       // N
  "Completed on",       // O
  "Schedule check",     // P — derived in sheet
  "Effective progress (%)", // Q — derived
  "Data check",         // R — derived
  "Deadline state",     // S — derived
  "Status group"        // T — derived
] as const;

/** Source inputs to trust. Columns P:T are workbook-derived cross-checks only. */
export const TASK_INPUT_RANGE = "B:O";

export const WEEKLY_REPORT_HEADERS_B_TO_K = [
  "Week of (Mon)",         // B — calculated
  "Due (Sun)",             // C — calculated
  "Submitted on",          // D
  "Prepared by",           // E
  "Achievements / evidence", // F
  "Next week commitments", // G
  "Blockers",              // H
  "Support needed",        // I
  "Evidence / URL",        // J
  "Report state"           // K — calculated
] as const;

export const PRIORITIES = ["Low", "Normal", "High", "Critical"] as const;
export const STATUSES = ["Not started", "In progress", "Blocked", "Complete"] as const;
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number] | "Unassigned";
