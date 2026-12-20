"use client";

import { useMemo, useState } from "react";
import { isOverdue, type CalendarDate } from "@/lib/dates";

interface Task {
  taskId: string;
  title: string;
  owner: string;
  dueDate: CalendarDate | null;
  rawProgress: number | null;
  status: string;
}

type Filter = "open" | "all" | "complete" | "blocked" | "overdue";

export function TaskTable({ tasks, asOf }: { tasks: Task[]; asOf: CalendarDate }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("open");

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return tasks.filter(t => {
      if (filter === "open" && t.status === "Complete") return false;
      if (filter === "complete" && t.status !== "Complete") return false;
      if (filter === "blocked" && t.status !== "Blocked") return false;
      if (filter === "overdue") {
        if (t.status === "Complete") return false;
        if (!t.dueDate || !isOverdue(t.dueDate, asOf)) return false;
      }
      if (!needle) return true;
      return [t.taskId, t.title, t.owner, t.status].some(v => v?.toLowerCase().includes(needle));
    });
  }, [tasks, q, filter, asOf]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg text-navy">Tasks</h2>
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search ID, title, owner, status…"
            aria-label="Search tasks"
            className="rounded-sm border border-navy/20 bg-pure-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
            style={{ fontSize: "14px", minWidth: 240 }}
          />
          <select
            value={filter}
            onChange={e => setFilter(e.target.value as Filter)}
            aria-label="Filter tasks"
            className="rounded-sm border border-navy/20 bg-pure-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
            style={{ fontSize: "14px" }}
          >
            <option value="open">Open</option>
            <option value="all">All</option>
            <option value="complete">Complete</option>
            <option value="blocked">Blocked</option>
            <option value="overdue">Overdue</option>
          </select>
        </div>
      </div>
      <p className="mt-2 text-xs text-navy/50">
        Showing {visible.length} of {tasks.length} task{tasks.length === 1 ? "" : "s"}.
      </p>

      <div className="mt-4 overflow-hidden rounded-lg border border-navy/10 bg-pure-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-ivory/60">
            <tr className="font-label text-[11px] uppercase text-navy/60" style={{ letterSpacing: "0.16em" }}>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Owner</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3 text-right">Progress</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy/5">
            {visible.slice(0, 200).map(t => (
              <tr key={t.taskId}>
                <td className="px-4 py-3 font-mono text-xs text-navy/70">{t.taskId}</td>
                <td className="px-4 py-3 text-sm text-navy">{t.title}</td>
                <td className="px-4 py-3 text-xs text-navy/70">{t.owner || "—"}</td>
                <td className="px-4 py-3 text-xs">
                  {t.dueDate ?? "—"}
                  {t.dueDate && t.status !== "Complete" && isOverdue(t.dueDate, asOf) && (
                    <span className="ml-2 font-label text-[10px] uppercase text-maroon" style={{ letterSpacing: "0.16em" }}>Overdue</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right text-xs text-navy/70">{t.rawProgress != null ? `${t.rawProgress}%` : "—"}</td>
                <td className="px-4 py-3 text-xs text-navy/70">{t.status}</td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-navy/50">No tasks match this filter.</td></tr>
            )}
          </tbody>
        </table>
        {visible.length > 200 && (
          <p className="border-t border-navy/10 bg-ivory/40 px-4 py-2 text-[11px] text-navy/50">
            Showing first 200 — refine the search to see more.
          </p>
        )}
      </div>
    </div>
  );
}
