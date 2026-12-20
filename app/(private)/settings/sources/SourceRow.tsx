"use client";

import { useState, useTransition } from "react";
import { registerSource, toggleSource, syncOne, removeSource } from "./actions";
import type { DepartmentId } from "@/lib/constants/departments";

interface Props {
  departmentId: DepartmentId;
  departmentName: string;
  leadRole: string;
  current: {
    driveFileId: string | null;
    state: string;
    enabled: boolean;
    lastAttemptAt: string | null;
    lastSuccessAt: string | null;
    lastError: string | null;
  } | null;
}

type Msg = { tone: "ok" | "warn" | "err"; text: string } | null;

export function SourceRow({ departmentId, departmentName, leadRole, current }: Props) {
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [isPending, startTransition] = useTransition();

  const runAction = (action: (fd: FormData) => Promise<{ ok: boolean; error?: string; state?: string; issueCount?: number }>, fd: FormData, okText?: string) => {
    startTransition(async () => {
      const res = await action(fd);
      if (res.ok) {
        const count = (res as { issueCount?: number }).issueCount ?? 0;
        if (count > 0) {
          setMsg({ tone: "warn", text: `${okText ?? "Synced"} ${count} data issue${count === 1 ? "" : "s"} logged.` });
        } else {
          setMsg({ tone: "ok", text: okText ?? "Done." });
        }
        setInput("");
      } else {
        setMsg({ tone: "err", text: res.error ?? "Something went wrong." });
      }
    });
  };

  const onRegister = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    runAction(registerSource, fd, "Source registered — now run a sync.");
  };

  const toggle = () => {
    const fd = new FormData();
    fd.set("departmentId", departmentId);
    fd.set("enabled", current?.enabled ? "false" : "true");
    runAction(toggleSource, fd, current?.enabled ? "Source disabled." : "Source enabled.");
  };

  const sync = () => {
    const fd = new FormData();
    fd.set("departmentId", departmentId);
    runAction(syncOne, fd, "Sync complete.");
  };

  const remove = () => {
    if (!confirm(`Remove the ${departmentId} source and clear its cached task/report rows? Snapshots are preserved.`)) return;
    const fd = new FormData();
    fd.set("departmentId", departmentId);
    runAction(removeSource, fd, "Source removed.");
  };

  return (
    <div className="rounded-lg border border-navy/10 bg-pure-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-label text-[11px] uppercase text-navy/50" style={{ letterSpacing: "0.18em" }}>{departmentId}</p>
          <h3 className="mt-1 font-display text-lg text-navy">{departmentName}</h3>
          <p className="mt-1 text-xs text-navy/60">{leadRole}</p>
        </div>
        <div className="text-right text-xs text-navy/70">
          <StatePill state={current?.state ?? "not_connected"} />
          <p className="mt-2">Last sync: {current?.lastSuccessAt ? new Date(current.lastSuccessAt).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur" }) : "Never"}</p>
          {current?.lastError && <p className="mt-1 text-maroon">{current.lastError}</p>}
        </div>
      </div>

      {!current ? (
        <form onSubmit={onRegister} className="mt-4">
          <input type="hidden" name="departmentId" value={departmentId} />
          <label htmlFor={`url-${departmentId}`} className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
            Workbook URL or file ID
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id={`url-${departmentId}`}
              name="input"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/…"
              disabled={isPending}
              className="flex-1 rounded-sm border border-navy/20 bg-ivory px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              style={{ fontSize: "14px" }}
            />
            <button
              type="submit"
              disabled={isPending || !input.trim()}
              className="rounded-sm bg-navy px-4 py-2 font-label text-xs uppercase text-ivory transition hover:brightness-110 disabled:opacity-50"
              style={{ letterSpacing: "0.18em" }}
            >
              {isPending ? "Checking…" : "Register"}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="rounded-sm bg-ivory px-2 py-1 text-[11px] text-navy/60">{current.driveFileId}</code>
          <button
            type="button"
            onClick={toggle}
            disabled={isPending}
            className="rounded-sm border border-navy/20 px-3 py-2 font-label text-[11px] uppercase text-navy transition hover:border-gold hover:text-navy disabled:opacity-50"
            style={{ letterSpacing: "0.16em" }}
          >
            {current.enabled ? "Disable" : "Enable"}
          </button>
          <button
            type="button"
            onClick={sync}
            disabled={isPending || !current.enabled}
            className="rounded-sm bg-gold px-3 py-2 font-label text-[11px] uppercase text-navy transition hover:brightness-95 disabled:opacity-50"
            style={{ letterSpacing: "0.16em" }}
          >
            {isPending ? "Syncing…" : "Sync now"}
          </button>
          <button
            type="button"
            onClick={remove}
            disabled={isPending}
            className="ml-auto rounded-sm border border-maroon/30 px-3 py-2 font-label text-[11px] uppercase text-maroon transition hover:bg-maroon hover:text-ivory disabled:opacity-50"
            style={{ letterSpacing: "0.16em" }}
          >
            Remove
          </button>
        </div>
      )}

      {msg && (
        <p
          role="status"
          aria-live="polite"
          className={`mt-3 text-xs ${msg.tone === "err" ? "text-maroon" : msg.tone === "warn" ? "text-warning" : "text-status-green"}`}
        >
          {msg.text}
        </p>
      )}
    </div>
  );
}

function StatePill({ state }: { state: string }) {
  const labels: Record<string, { label: string; tone: string }> = {
    not_connected:        { label: "Not connected", tone: "text-navy/50 border-navy/15" },
    pending_verification: { label: "Pending",       tone: "text-navy/70 border-navy/20" },
    syncing:              { label: "Syncing",       tone: "text-navy border-gold" },
    healthy:              { label: "Healthy",       tone: "text-status-green border-status-green/40" },
    partially_synced:     { label: "Partial",       tone: "text-warning border-antique/40" },
    stale:                { label: "Stale",         tone: "text-warning border-antique/40" },
    access_denied:        { label: "Access denied", tone: "text-maroon border-maroon/40" },
    schema_mismatch:      { label: "Schema drift",  tone: "text-maroon border-maroon/40" },
    error:                { label: "Error",         tone: "text-maroon border-maroon/40" }
  };
  const l = labels[state] ?? labels.not_connected!;
  return (
    <span
      className={`inline-flex items-center rounded-sm border px-2 py-1 font-label text-[10px] uppercase ${l.tone}`}
      style={{ letterSpacing: "0.16em" }}
    >
      {l.label}
    </span>
  );
}
