import { supabaseAdmin } from "@/lib/supabase/admin";
import { getFileMetadata, downloadXlsx, XLSX_MIME, NATIVE_SHEETS_MIME, XLSM_MIME } from "@/lib/sources/driveClient";
import { readWorkbook } from "@/lib/sources/xlsxReader";
import { readSheetsWorkbook } from "@/lib/sources/sheetsReader";
import { parseConfiguration } from "@/lib/parsers/config";
import { parseTaskRegister, type ParsedTask } from "@/lib/parsers/tasks";
import { parseWeeklyReports, type ParsedReport } from "@/lib/parsers/reports";
import {
  parseDecisionRegister, parseRiskRegister, parseApprovalTracker, parseMeetingActions
} from "@/lib/parsers/registers";
import { TASK_HEADERS_B_TO_T, WEEKLY_REPORT_HEADERS_B_TO_K } from "@/lib/constants/sheets-contract";
import { todayKL } from "@/lib/dates";
import type { DepartmentId } from "@/lib/constants/departments";

export type SyncState =
  | "not_connected" | "pending_verification" | "syncing"
  | "healthy" | "partially_synced" | "stale"
  | "access_denied" | "schema_mismatch" | "error";

export interface SyncOutcome {
  departmentId: DepartmentId;
  state: SyncState;
  errorCode?: string;
  errorMessage?: string;
  rowsScanned?: number;
  rowsValid?: number;
  rowsQuarantined?: number;
  issues: Array<{ kind: string; severity: "info" | "warning" | "error"; message: string; taskId?: string; sourceRow?: number }>;
}

interface RunOptions {
  triggeredBy: "manual" | "scheduled" | "verification";
  triggeredByUserId?: string;
}

/** Sync a single source end-to-end. Writes atomic results to the DB. */
export async function syncSource(departmentId: DepartmentId, opts: RunOptions): Promise<SyncOutcome> {
  const sb = supabaseAdmin();

  // Lookup registered source.
  const { data: src, error: srcErr } = await sb
    .from("source_connections")
    .select("drive_file_id, adapter, enabled")
    .eq("department_id", departmentId)
    .maybeSingle();
  if (srcErr) return error(departmentId, "db_error", srcErr.message);
  if (!src) return error(departmentId, "not_registered", "No source registered for this department.");
  if (!src.enabled) return error(departmentId, "disabled", "Source is disabled.");

  await updateSourceState(departmentId, "syncing");

  // 1. Fetch metadata + MIME check.
  let meta;
  try {
    meta = await getFileMetadata(src.drive_file_id);
  } catch (e) {
    const msg = (e as Error).message;
    const state: SyncState = /403|forbidden|permission/i.test(msg) ? "access_denied" : "error";
    await updateSourceState(departmentId, state, msg);
    return { departmentId, state, errorCode: "drive_metadata", errorMessage: msg, issues: [] };
  }

  if (meta.mimeType !== XLSX_MIME && meta.mimeType !== XLSM_MIME && meta.mimeType !== NATIVE_SHEETS_MIME) {
    const msg = `Unsupported MIME type: ${meta.mimeType}. Expected XLSX, XLSM or native Google Sheet.`;
    await updateSourceState(departmentId, "error", msg);
    return { departmentId, state: "error", errorCode: "mime_rejected", errorMessage: msg, issues: [] };
  }
  const issues: SyncOutcome["issues"] = [];
  if (meta.mimeType === XLSM_MIME) {
    issues.push({
      kind: "macro_enabled_workbook",
      severity: "warning",
      message: `Workbook is macro-enabled (.xlsm). Only raw cell values are parsed; VBA is never executed.`
    });
  }
  // 2. Download + parse.
  let workbook: Awaited<ReturnType<typeof readWorkbook>>;
  if (meta.mimeType === NATIVE_SHEETS_MIME) {
    try {
      workbook = await readSheetsWorkbook(src.drive_file_id);
    } catch (e) {
      const msg = `Google Sheets API read failed: ${(e as Error).message}`;
      await updateSourceState(departmentId, "schema_mismatch", msg);
      return { departmentId, state: "schema_mismatch", errorCode: "sheets_read", errorMessage: msg, issues };
    }
  } else {
    let buf: Buffer;
    try {
      buf = await downloadXlsx(src.drive_file_id, meta.size);
    } catch (e) {
      const msg = (e as Error).message;
      await updateSourceState(departmentId, "error", msg);
      return { departmentId, state: "error", errorCode: "download", errorMessage: msg, issues };
    }
    try {
      workbook = await readWorkbook(buf);
    } catch (e) {
      const msg = `Workbook is not valid XLSX: ${(e as Error).message}`;
      await updateSourceState(departmentId, "schema_mismatch", msg);
      return { departmentId, state: "schema_mismatch", errorCode: "xlsx_parse", errorMessage: msg, issues };
    }
  }

  if (workbook.warnings.length) {
    for (const w of workbook.warnings) {
      issues.push({ kind: "workbook_warning", severity: "warning", message: w });
    }
  }

  if (!workbook.configuration) {
    const msg = 'The "Configuration" tab was not found.';
    await updateSourceState(departmentId, "schema_mismatch", msg);
    return { departmentId, state: "schema_mismatch", errorCode: "missing_config", errorMessage: msg, issues };
  }

  // Configuration is Configuration!B5:C22 = 18 rows.
  const configRows = workbook.configuration.rows.slice(4, 22); // 0-indexed rows 4..21 == B5..C22
  const cfg = parseConfiguration(configRows, departmentId);
  for (const i of cfg.issues) issues.push({ kind: `config_${i.severity}`, severity: i.severity, message: i.message });
  if (!cfg.config) {
    const errors = cfg.issues.filter(i => i.severity === "error");
    const detail = errors.slice(0, 3).map(i => `[${i.cell}] ${i.message}`).join(" • ");
    const more = errors.length > 3 ? ` • …and ${errors.length - 3} more` : "";
    const msg = `Configuration tab failed validation: ${detail}${more}`;
    await updateSourceState(departmentId, "schema_mismatch", msg);
    return { departmentId, state: "schema_mismatch", errorCode: "config_invalid", errorMessage: msg, issues };
  }

  // Tasks.
  const tasksGrid = workbook.taskRegister;
  const asOf = todayKL();
  let tasks: ParsedTask[] = [];
  let taskIssues: SyncOutcome["issues"] = [];
  if (tasksGrid) {
    // Headers are at row 7, data at rows 8..7+taskRows.
    const headerRow = tasksGrid.rows[6] ?? TASK_HEADERS_B_TO_T.slice(0, 14);
    const dataStart = 7;
    const dataEnd = Math.min(dataStart + cfg.config.taskRows, tasksGrid.rows.length);
    const dataRows = tasksGrid.rows.slice(dataStart, dataEnd);
    const res = parseTaskRegister({
      taskIdPrefix: cfg.config.taskIdPrefix,
      asOf,
      headerRow,
      dataRows
    });
    tasks = res.tasks;
    for (const i of res.issues) taskIssues.push({ kind: i.kind, severity: "warning", message: i.message, taskId: i.taskId, sourceRow: i.sourceRow });
  } else {
    issues.push({ kind: "missing_task_tab", severity: "error", message: "Task Register tab missing." });
  }
  issues.push(...taskIssues);

  // Reports.
  let reports: ParsedReport[] = [];
  if (workbook.weeklyReports) {
    const headerRow = workbook.weeklyReports.rows[6] ?? WEEKLY_REPORT_HEADERS_B_TO_K.slice(0, 9);
    const dataStart = 7;
    const dataEnd = Math.min(dataStart + 25, workbook.weeklyReports.rows.length);
    const dataRows = workbook.weeklyReports.rows.slice(dataStart, dataEnd);
    const res = parseWeeklyReports({
      asOf,
      planningStart: cfg.config.planningStart,
      planningEnd: cfg.config.planningEnd,
      headerRow,
      dataRows
    });
    reports = res.reports;
    for (const i of res.issues) issues.push({ kind: i.kind, severity: "warning", message: i.message, sourceRow: i.sourceRow });
  }

  // 3. Persist. Delete-and-upsert per source so removed tasks disappear.
  await sb.from("task_current").delete().eq("source_department_id", departmentId);
  if (tasks.length) {
    const rows = tasks.map(t => ({
      source_department_id: departmentId,
      task_id: t.taskId,
      title: t.title,
      owner: t.owner || null,
      start_date: t.startDate,
      due_date: t.dueDate,
      priority: t.priority,
      milestone: t.milestone === "Yes" ? true : t.milestone === "No" ? false : null,
      status: t.status === "Unassigned" ? null : t.status,
      raw_progress: t.rawProgress,
      dependency_ids: t.dependencyIds,
      evidence_url: t.evidenceUrl,
      blocker_note: t.blockerNote,
      last_updated: t.lastUpdated,
      completed_on: t.completedOn,
      source_row: t.sourceRow
    }));
    const { error: insErr } = await sb.from("task_current").insert(rows);
    if (insErr) {
      await updateSourceState(departmentId, "error", insErr.message);
      return { departmentId, state: "error", errorCode: "db_insert", errorMessage: insErr.message, issues };
    }
  }

  await sb.from("weekly_report_current").delete().eq("source_department_id", departmentId);
  if (reports.length) {
    const rows = reports.map(r => ({
      source_department_id: departmentId,
      week_of: r.weekOfMonday,
      due_sunday: r.dueSunday,
      submitted_on: r.submittedOn,
      prepared_by: r.preparedBy || null,
      achievements: r.achievements || null,
      next_week_commitments: r.nextWeekCommitments || null,
      blockers: r.blockers || null,
      support_needed: r.supportNeeded || null,
      evidence_url: r.evidenceUrl,
      state: r.state,
      source_row: r.sourceRow
    }));
    const { error: insErr } = await sb.from("weekly_report_current").insert(rows);
    if (insErr) {
      await updateSourceState(departmentId, "error", insErr.message);
      return { departmentId, state: "error", errorCode: "db_insert_reports", errorMessage: insErr.message, issues };
    }
  }

  // Secretariat-only: parse + persist leadership registers.
  if (departmentId === "SEC") {
    await syncSecRegisters(workbook, issues);
  }

  // Daily immutable snapshot — brief §5. One row per task per calendar day.
  // We upsert so multiple syncs on the same day converge to the latest state
  // without fragmenting history. Later syncs on later days create new rows.
  if (tasks.length > 0) {
    const snapshotDate = asOf; // already Asia/Kuala_Lumpur
    const snapshotRows = tasks.map(t => ({
      snapshot_date: snapshotDate,
      source_department_id: departmentId,
      task_id: t.taskId,
      payload: {
        title: t.title,
        status: t.status,
        rawProgress: t.rawProgress,
        effectiveProgress: t.effectiveProgress,
        startDate: t.startDate,
        dueDate: t.dueDate,
        completedOn: t.completedOn,
        priority: t.priority,
        milestone: t.milestone
      }
    }));
    // Chunk to avoid payload size limits.
    const chunkSize = 500;
    for (let i = 0; i < snapshotRows.length; i += chunkSize) {
      const chunk = snapshotRows.slice(i, i + chunkSize);
      await sb.from("task_snapshots").upsert(chunk, {
        onConflict: "snapshot_date,source_department_id,task_id"
      });
    }
  }

  // 4. Record data issues.
  if (issues.length) {
    await sb.from("data_issues").insert(
      issues.map(i => ({
        source_department_id: departmentId,
        kind: i.kind,
        task_id: i.taskId ?? null,
        source_row: i.sourceRow ?? null,
        severity: i.severity,
        message: i.message
      }))
    );
  }

  const hasErrors = issues.some(i => i.severity === "error");
  const state: SyncState = hasErrors ? "partially_synced" : "healthy";
  await updateSourceState(departmentId, state, null);

  return {
    departmentId,
    state,
    rowsScanned: tasks.length + (tasksGrid ? 0 : 0),
    rowsValid: tasks.length,
    rowsQuarantined: 0,
    issues
  };
}

async function syncSecRegisters(
  workbook: Awaited<ReturnType<typeof import("@/lib/sources/xlsxReader").readWorkbook>>,
  issues: SyncOutcome["issues"]
) {
  const sb = supabaseAdmin();
  const dataStart = 7, dataEnd = 67; // rows 8..67 (60 rows capacity)

  const runOne = async <T, I extends { message: string; kind: string; rowId?: string; sourceRow?: number }>(
    grid: Awaited<ReturnType<typeof import("@/lib/sources/xlsxReader").readWorkbook>>["decisionRegister"],
    tableName: string,
    parser: (opts: { headerRow: ReadonlyArray<unknown>; dataRows: ReadonlyArray<ReadonlyArray<unknown>> }) => { rows: T[]; issues: I[] },
    toRow: (r: T) => Record<string, unknown>,
    headerDefault: ReadonlyArray<string>
  ) => {
    if (!grid) return;
    const headerRow = grid.rows[6] ?? headerDefault;
    const dataRows = grid.rows.slice(dataStart, Math.min(dataEnd, grid.rows.length));
    const res = parser({ headerRow, dataRows });
    for (const i of res.issues) issues.push({ kind: i.kind, severity: "warning", message: i.message, sourceRow: i.sourceRow, taskId: i.rowId });
    // Delete-and-insert: SEC owns all rows in these tables, no per-dept scoping.
    await sb.from(tableName).delete().neq("id", 0);
    if (res.rows.length) {
      await sb.from(tableName).insert(res.rows.map(toRow));
    }
  };

  await runOne(
    workbook.decisionRegister, "decision_register", parseDecisionRegister,
    r => ({
      decision_id: r.decisionId, decision_date: r.date, decision: r.decision, owner: r.owner,
      outcome: r.outcome, status: r.status, next_review: r.nextReview,
      linked_task_id: r.linkedTaskId || null, evidence_url: r.evidenceUrl, source_row: r.sourceRow
    }),
    ["Decision ID", "Date", "Decision / question", "Decision owner", "Outcome / rationale", "Status", "Next review", "Linked task ID", "Evidence / URL"]
  );
  await runOne(
    workbook.riskRegister, "risk_register", parseRiskRegister,
    r => ({
      risk_id: r.riskId, risk: r.risk, department: r.department, owner: r.owner,
      likelihood: r.likelihood, impact: r.impact, mitigation: r.mitigation,
      review_due: r.reviewDue, status: r.status, linked_task_id: r.linkedTaskId || null,
      source_row: r.sourceRow
    }),
    ["Risk ID", "Risk / issue", "Department", "Owner", "Likelihood", "Impact", "Mitigation / next action", "Review due", "Status", "Linked task ID"]
  );
  await runOne(
    workbook.approvalTracker, "approval_tracker", parseApprovalTracker,
    r => ({
      approval_id: r.approvalId, document: r.document, approving_party: r.approvingParty,
      owner: r.owner, target_date: r.targetDate, submitted_on: r.submittedOn,
      approved_on: r.approvedOn, status: r.status, next_action: r.nextAction,
      evidence_url: r.evidenceUrl, linked_task_id: r.linkedTaskId || null, source_row: r.sourceRow
    }),
    ["Approval ID", "Approval / document", "Approving party", "Owner", "Target date", "Submitted on", "Approved on", "Status", "Next action", "Evidence / URL", "Linked task ID"]
  );
  await runOne(
    workbook.meetingActions, "meeting_actions", parseMeetingActions,
    r => ({
      action_id: r.actionId, meeting_date: r.meetingDate, action: r.action, owner: r.owner,
      due_date: r.dueDate, status: r.status, linked_task_id: r.linkedTaskId || null,
      minutes_url: r.minutesUrl, notes: r.notes, source_row: r.sourceRow
    }),
    ["Action ID", "Meeting date", "Action / decision", "Owner", "Due date", "Status", "Linked task ID", "Minutes / evidence", "Notes"]
  );
}

async function updateSourceState(departmentId: DepartmentId, state: SyncState, lastError?: string | null) {
  const sb = supabaseAdmin();
  const patch: Record<string, unknown> = {
    state,
    last_attempt_at: new Date().toISOString()
  };
  if (state === "healthy" || state === "partially_synced") {
    patch.last_success_at = new Date().toISOString();
    patch.last_error = null;
  } else if (lastError !== undefined) {
    patch.last_error = lastError;
  }
  await sb.from("source_connections").update(patch).eq("department_id", departmentId);
}

function error(departmentId: DepartmentId, code: string, message: string): SyncOutcome {
  return { departmentId, state: "error", errorCode: code, errorMessage: message, issues: [] };
}

/** Sync all enabled sources in sequence. Each source is isolated — one failure does not stop others. */
export async function syncAllEnabled(opts: RunOptions): Promise<{
  runId: string;
  outcomes: SyncOutcome[];
}> {
  const sb = supabaseAdmin();
  const { data: enabled } = await sb
    .from("source_connections")
    .select("department_id")
    .eq("enabled", true);

  const { data: runRow, error: runErr } = await sb
    .from("sync_runs")
    .insert({ triggered_by: opts.triggeredBy, triggered_user_id: opts.triggeredByUserId ?? null, summary: {} })
    .select("id")
    .single();
  if (runErr || !runRow) throw new Error(`Failed to open sync run: ${runErr?.message ?? "unknown"}`);

  const outcomes: SyncOutcome[] = [];
  for (const row of enabled ?? []) {
    const dept = row.department_id as DepartmentId;
    const started = new Date().toISOString();
    const outcome = await syncSource(dept, opts);
    outcomes.push(outcome);
    await sb.from("sync_source_results").insert({
      run_id: runRow.id,
      department_id: dept,
      state: outcome.state,
      error_code: outcome.errorCode ?? null,
      error_message: outcome.errorMessage ?? null,
      rows_scanned: outcome.rowsScanned ?? null,
      rows_valid: outcome.rowsValid ?? null,
      rows_quarantined: outcome.rowsQuarantined ?? null,
      started_at: started,
      finished_at: new Date().toISOString()
    });
  }

  await sb
    .from("sync_runs")
    .update({ finished_at: new Date().toISOString(), summary: { total: outcomes.length } })
    .eq("id", runRow.id);

  return { runId: runRow.id, outcomes };
}
