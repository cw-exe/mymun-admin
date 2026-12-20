import { describe, it, expect } from "vitest";
import {
  todayKL, weekMonday, weekSunday, inclusiveDaysBetween,
  isOverdue, isDueSoon, serialToCalendarDate, calendarDateToSerial,
  cellToCalendarDate, isCalendarDate
} from "@/lib/dates";

describe("todayKL", () => {
  it("returns 2026-12-20 when the UTC instant is 2026-12-20T15:00Z (KL midnight)", () => {
    const d = new Date("2026-12-19T16:00:00Z"); // 00:00 KL on the 20th
    expect(todayKL(d)).toBe("2026-12-20");
  });
  it("does not shift the calendar day across KL midnight", () => {
    // 2026-12-19T23:59 KL is 2026-12-19T15:59Z
    expect(todayKL(new Date("2026-12-19T15:59:00Z"))).toBe("2026-12-19");
    // 2026-12-20T00:01 KL is 2026-12-19T16:01Z
    expect(todayKL(new Date("2026-12-19T16:01:00Z"))).toBe("2026-12-20");
  });
});

describe("weekMonday / weekSunday", () => {
  it("snaps a Sunday back to Monday of the same calendar week", () => {
    // 2026-12-20 is a Sunday
    expect(weekMonday("2026-12-20")).toBe("2026-12-14");
    expect(weekSunday("2026-12-20")).toBe("2026-12-20");
  });
  it("leaves a Monday as the Monday", () => {
    expect(weekMonday("2026-12-21")).toBe("2026-12-21");
    expect(weekSunday("2026-12-21")).toBe("2026-12-27");
  });
  it("handles mid-week dates", () => {
    expect(weekMonday("2026-12-24")).toBe("2026-12-21");
    expect(weekSunday("2026-12-24")).toBe("2026-12-27");
  });
});

describe("inclusiveDaysBetween", () => {
  it("is 1 for the same day", () => {
    expect(inclusiveDaysBetween("2027-01-01", "2027-01-01")).toBe(1);
  });
  it("is 7 for a full week Mon→Sun", () => {
    expect(inclusiveDaysBetween("2026-12-21", "2026-12-27")).toBe(7);
  });
});

describe("isOverdue / isDueSoon", () => {
  const asOf = "2026-12-20";
  it("due yesterday is overdue", () => {
    expect(isOverdue("2026-12-19", asOf)).toBe(true);
  });
  it("due today is NOT overdue", () => {
    expect(isOverdue("2026-12-20", asOf)).toBe(false);
  });
  it("due 6 days away is due soon", () => {
    expect(isDueSoon("2026-12-26", asOf)).toBe(true);
  });
  it("due 7 days away is NOT due soon (window is strictly < asOf+7)", () => {
    expect(isDueSoon("2026-12-27", asOf)).toBe(false);
  });
  it("missing due date is never overdue or due soon", () => {
    expect(isOverdue(null, asOf)).toBe(false);
    expect(isDueSoon(undefined, asOf)).toBe(false);
  });
});

describe("Sheets serial dates (1899-12-30 epoch)", () => {
  it("serial 1 is 1899-12-31", () => {
    expect(serialToCalendarDate(1)).toBe("1899-12-31");
  });
  it("serial 25569 is 1970-01-01", () => {
    expect(serialToCalendarDate(25569)).toBe("1970-01-01");
  });
  it("2026-12-21 round-trips", () => {
    const serial = calendarDateToSerial("2026-12-21");
    expect(serial).not.toBeNull();
    expect(serialToCalendarDate(serial!)).toBe("2026-12-21");
  });
  it("rejects non-finite or out-of-range serials", () => {
    expect(serialToCalendarDate(NaN)).toBeNull();
    expect(serialToCalendarDate(-5)).toBeNull();
    expect(serialToCalendarDate(0)).toBeNull();
    expect(serialToCalendarDate(99999999)).toBeNull();
  });
});

describe("cellToCalendarDate", () => {
  it("accepts ISO strings", () => {
    expect(cellToCalendarDate("2027-01-15")).toBe("2027-01-15");
  });
  it("accepts DD/MM/YYYY", () => {
    expect(cellToCalendarDate("15/01/2027")).toBe("2027-01-15");
    expect(cellToCalendarDate("1/1/2027")).toBe("2027-01-01");
  });
  it("accepts numeric serials", () => {
    // 2027-01-01 = 46388 days after the Sheets/Excel epoch (1899-12-30);
    // 2027-01-15 = 46402.
    expect(cellToCalendarDate(46402)).toBe("2027-01-15");
    expect(cellToCalendarDate(46388)).toBe("2027-01-01");
  });
  it("accepts Date objects", () => {
    expect(cellToCalendarDate(new Date("2027-01-15T00:00:00Z"))).toBe("2027-01-15");
  });
  it("returns null for blank/empty", () => {
    expect(cellToCalendarDate("")).toBeNull();
    expect(cellToCalendarDate(null)).toBeNull();
    expect(cellToCalendarDate(undefined)).toBeNull();
  });
  it("returns null for 'n.a.' and 'n/a' text", () => {
    expect(cellToCalendarDate("n.a.")).toBeNull();
    expect(cellToCalendarDate("N/A")).toBeNull();
  });
  it("returns null for junk strings", () => {
    expect(cellToCalendarDate("later")).toBeNull();
    expect(cellToCalendarDate("13/13/2027")).toBeNull();
  });
  it("isCalendarDate narrows correctly", () => {
    expect(isCalendarDate("2026-12-20")).toBe(true);
    expect(isCalendarDate("2026-12-20T00:00:00Z")).toBe(false);
    expect(isCalendarDate(null)).toBe(false);
  });
});
