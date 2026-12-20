import type { ParsedTask } from "@/lib/parsers/tasks";
import type { CalendarDate } from "@/lib/dates";
import { weekMonday, weekSunday } from "@/lib/dates";
import { addDays, parseISO, differenceInCalendarDays } from "date-fns";
import clsx from "clsx";

const STATUS_COLOUR: Record<string, string> = {
  "Complete":    "bg-status-green",
  "In progress": "bg-gold",
  "Blocked":     "bg-maroon",
  "Not started": "bg-navy/20",
  "Unassigned":  "bg-neutral-grey"
};

/**
 * Week × task grid — brief §4.2. A bar renders for every week in which the
 * task overlaps the week. Sticky task-id column, horizontal scroll, bar
 * colour by status. Not a full Gantt — no dependencies drawn — but the
 * row-per-task × column-per-week layout the brief asks for.
 */
export function Gantt({
  tasks,
  windowStart,
  windowEnd,
  asOf
}: {
  tasks: ReadonlyArray<ParsedTask>;
  windowStart: CalendarDate;
  windowEnd: CalendarDate;
  asOf: CalendarDate;
}) {
  const startMon = weekMonday(windowStart);
  const endSun = weekSunday(windowEnd);
  const weekCount = Math.max(1, Math.ceil((differenceInCalendarDays(parseISO(endSun), parseISO(startMon)) + 1) / 7));
  const weeks: CalendarDate[] = Array.from({ length: weekCount }, (_, i) =>
    formatISO(addDays(parseISO(startMon), i * 7))
  );
  const asOfParsed = parseISO(asOf);

  const schedulable = tasks.filter(t => t.startDate && t.dueDate && t.startDate <= t.dueDate);
  if (schedulable.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-navy/20 bg-pure-white p-6 text-center text-sm text-navy/60">
        No tasks with valid start and due dates to chart.
      </div>
    );
  }

  const COL_WIDTH = 44;
  const LABEL_WIDTH = 220;

  return (
    <div className="overflow-x-auto rounded-md border border-navy/10 bg-pure-white">
      <div
        className="relative grid min-w-max"
        style={{ gridTemplateColumns: `${LABEL_WIDTH}px repeat(${weekCount}, ${COL_WIDTH}px)` }}
      >
        {/* header */}
        <div
          className="sticky left-0 z-20 border-b border-navy/10 bg-ivory px-4 py-3 font-label text-[11px] uppercase text-navy/60"
          style={{ letterSpacing: "0.16em" }}
        >
          Task
        </div>
        {weeks.map((w, i) => {
          const isCurrent = asOfParsed >= parseISO(w) && asOfParsed < parseISO(formatISO(addDays(parseISO(w), 7)));
          return (
            <div
              key={w}
              className={clsx(
                "border-b border-l border-navy/10 px-1 py-2 text-center font-label text-[10px] uppercase text-navy/50",
                isCurrent && "bg-gold/10 text-navy"
              )}
              style={{ letterSpacing: "0.12em" }}
              title={`Week of ${w}`}
            >
              {i + 1}
            </div>
          );
        })}

        {/* rows */}
        {schedulable.map(t => {
          const start = parseISO(t.startDate!);
          const end = parseISO(t.dueDate!);
          const firstWeekIdx = Math.max(0, Math.floor(differenceInCalendarDays(start, parseISO(startMon)) / 7));
          const lastWeekIdx = Math.min(weekCount - 1, Math.floor(differenceInCalendarDays(end, parseISO(startMon)) / 7));
          const span = Math.max(1, lastWeekIdx - firstWeekIdx + 1);
          const colour = STATUS_COLOUR[t.status] ?? "bg-navy/20";
          const pct = t.effectiveProgress.kind === "known" ? t.effectiveProgress.value : null;

          return (
            <div key={t.taskId} className="contents">
              <div
                className="sticky left-0 z-10 border-b border-navy/5 bg-pure-white px-4 py-2"
                style={{ width: LABEL_WIDTH }}
              >
                <p className="truncate font-mono text-[11px] text-navy/60" title={t.taskId}>{t.taskId}</p>
                <p className="truncate text-xs text-navy" title={t.title}>{t.title}</p>
              </div>
              {weeks.map((w, i) => {
                const inRange = i >= firstWeekIdx && i <= lastWeekIdx;
                const isFirst = i === firstWeekIdx;
                return (
                  <div key={w} className="relative border-b border-l border-navy/5">
                    {inRange && (
                      <div
                        className={clsx(
                          "absolute inset-y-1 rounded-sm opacity-90",
                          colour
                        )}
                        style={{
                          left: isFirst ? 2 : 0,
                          right: i === lastWeekIdx ? 2 : 0
                        }}
                        title={`${t.taskId} · ${t.status}${pct !== null ? ` · ${pct}%` : ""}`}
                      />
                    )}
                    {inRange && isFirst && pct !== null && span === 1 && (
                      <span className="relative z-10 flex h-full items-center justify-center text-[10px] font-semibold text-navy">
                        {pct}%
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-navy/10 bg-ivory px-4 py-2 text-xs text-navy/60">
        <span>Legend:</span>
        {Object.entries(STATUS_COLOUR).map(([label, cls]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className={clsx("inline-block h-2.5 w-4 rounded-sm", cls)} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function formatISO(d: Date): CalendarDate {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}
