import type { Briefing } from "./generate";

/** RFC4180-ish CSV escape. */
function esc(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
const row = (cells: unknown[]) => cells.map(esc).join(",");

/**
 * Flatten a briefing into a single CSV suitable for Excel/Sheets import.
 * Three logical sections separated by blank rows: departments, actions, evidence.
 * Not consumed by any machine — the SG/DSG opens it in a spreadsheet, so
 * the sectional layout is more readable than three separate files.
 */
export function briefingToCsv(b: Briefing): string {
  const lines: string[] = [];
  lines.push(row(["MYMUN executive briefing"]));
  lines.push(row(["Week of", b.weekOf, "As of", b.asOf, "Generated", b.generatedAt]));
  lines.push(row(["Source coverage", `${b.sourceCoverage.connected}/${b.sourceCoverage.expected}`]));
  lines.push(row(["Schedule attainment", b.conferenceScheduleAttainment == null ? "" : b.conferenceScheduleAttainment.toFixed(4)]));
  lines.push(row(["Tasks tracked", b.totals.tasks, "Complete", b.totals.complete, "Overdue (open)", b.totals.openOverdue, "Blocked (open)", b.totals.openBlocked]));
  lines.push("");

  lines.push(row(["Departments"]));
  lines.push(row(["ID", "Name", "Status", "Readiness", "Tasks", "Complete %", "Overdue (open)", "Blocked (open)", "Reasons"]));
  for (const d of b.departments) {
    lines.push(row([
      d.id, d.name, d.status,
      d.readiness == null ? "" : d.readiness.toFixed(2),
      d.taskCount,
      d.completePct == null ? "" : d.completePct.toFixed(4),
      d.openOverdue, d.openBlocked,
      d.reasons.join(" | ")
    ]));
  }
  lines.push("");

  lines.push(row(["Actions"]));
  lines.push(row(["Urgency", "Department", "Text", "Evidence task IDs"]));
  for (const a of b.actions) {
    lines.push(row([a.urgency, a.departmentId ?? "", a.text, a.evidenceTaskIds.join(" ")]));
  }
  lines.push("");

  lines.push(row(["Evidence"]));
  lines.push(row(["Department", "Task ID", "Due", "Status", "Overdue", "Blocked"]));
  for (const e of b.evidence) {
    lines.push(row([e.departmentId, e.taskId, e.due ?? "", e.status ?? "", e.overdue ? "Y" : "", e.blocked ? "Y" : ""]));
  }
  lines.push("");

  lines.push(row(["Upcoming next 7 days"]));
  lines.push(row(["Department", "Task ID", "Title", "Due", "Days away"]));
  for (const u of b.upcomingWeek) {
    lines.push(row([u.departmentId, u.taskId, u.title, u.dueDate, u.daysAway]));
  }
  lines.push("");

  if (b.caveats.length > 0) {
    lines.push(row(["Data-quality caveats"]));
    for (const c of b.caveats) lines.push(row([c]));
  }

  return lines.join("\n");
}
