import { describe, expect, it } from "vitest";
import {
  getJstDateParts,
  getJstDateTimeParts,
  isInMmddRange,
  parseHHMMToMinutes,
  parseJstDateTimeInput,
  parseYmdWithWeekday,
  shiftYmd,
} from "./jst-date";

describe("getJstDateParts", () => {
  it("switches calendar day accurately across UTC/JST midnight boundary", () => {
    // 2026-12-31 14:59:59Z == 2026-12-31 23:59:59 JST (Thursday = 4)
    const justBeforeMidnight = getJstDateParts(
      new Date("2026-12-31T14:59:59Z"),
    );
    expect(justBeforeMidnight).toEqual({
      year: 2026,
      month: 12,
      day: 31,
      weekday: 4,
      minutesOfDay: 23 * 60 + 59,
      ymd: "2026-12-31",
      mmdd: "12-31",
      nthOfWeekday: 5,
    });

    // 2026-12-31 15:00:00Z == 2027-01-01 00:00:00 JST (Friday = 5)
    const midnight = getJstDateParts(new Date("2026-12-31T15:00:00Z"));
    expect(midnight).toEqual({
      year: 2027,
      month: 1,
      day: 1,
      weekday: 5,
      minutesOfDay: 0,
      ymd: "2027-01-01",
      mmdd: "01-01",
      nthOfWeekday: 1,
    });
  });

  it("handles leap year February 29 in JST", () => {
    const leap = getJstDateParts(new Date("2028-02-28T15:00:00Z"));
    expect(leap).toMatchObject({
      year: 2028,
      month: 2,
      day: 29,
      weekday: 2,
      ymd: "2028-02-29",
      mmdd: "02-29",
      nthOfWeekday: 5,
    });
  });

  it("computes nthOfWeekday boundaries for days 1, 7, 8, 14, 15, 28, and 29", () => {
    const cases: Array<[string, number]> = [
      ["2026-11-01T00:00:00Z", 1],
      ["2026-11-07T00:00:00Z", 1],
      ["2026-11-08T00:00:00Z", 2],
      ["2026-11-14T00:00:00Z", 2],
      ["2026-11-15T00:00:00Z", 3],
      ["2026-11-28T00:00:00Z", 4],
      ["2026-11-29T00:00:00Z", 5],
    ];
    for (const [iso, expectedNth] of cases) {
      expect(getJstDateParts(new Date(iso)).nthOfWeekday).toBe(expectedNth);
    }
  });
});

describe("JST date/time parsing and parts (characterization)", () => {
  it("returns consistent JST date and time parts across UTC/JST boundaries", () => {
    expect(getJstDateTimeParts(new Date("2026-12-31T14:59:59Z"))).toEqual({
      year: 2026,
      month: 12,
      day: 31,
      weekday: 4,
      hour: 23,
      minute: 59,
      second: 59,
      ymd: "2026-12-31",
      secondsOfDay: 23 * 3600 + 59 * 60 + 59,
    });
    expect(getJstDateTimeParts(new Date("2026-12-31T15:00:00Z"))).toEqual({
      year: 2027,
      month: 1,
      day: 1,
      weekday: 5,
      hour: 0,
      minute: 0,
      second: 0,
      ymd: "2027-01-01",
      secondsOfDay: 0,
    });
  });

  it("validates YYYY-MM-DD dates consistently", () => {
    expect(parseYmdWithWeekday("2026-12-02")).toEqual({
      ymd: "2026-12-02",
      weekday: 3,
    });
    expect(parseYmdWithWeekday("2028-02-29")).toEqual({
      ymd: "2028-02-29",
      weekday: 2,
    });
    for (const invalid of [
      "2026-02-30",
      "2027-02-29",
      "2026-13-01",
      "2026-00-10",
      "2026-1-01",
      "invalid",
      "",
    ]) {
      expect(parseYmdWithWeekday(invalid)).toBeNull();
    }
  });

  it("validates HH:MM times consistently", () => {
    expect(parseHHMMToMinutes("09:30")).toBe(570);
    expect(parseHHMMToMinutes("0:00")).toBe(0);
    expect(parseHHMMToMinutes("23:59")).toBe(1439);
    for (const invalid of ["24:00", "12:60", "-1:00", "9:5", "abc", ""]) {
      expect(parseHHMMToMinutes(invalid)).toBeNull();
    }
  });

  it("parses JST date-time input and rejects invalid calendar dates or times", () => {
    expect(parseJstDateTimeInput("2026-11-28", "19:30")?.toISOString()).toBe(
      "2026-11-28T10:30:00.000Z",
    );
    expect(parseJstDateTimeInput("2026-11-28", "9:05")?.toISOString()).toBe(
      "2026-11-28T00:05:00.000Z",
    );
    for (const [ymd, hhmm] of [
      ["2026-02-30", "19:30"],
      ["2027-02-29", "19:30"],
      ["2026-11-28", "24:00"],
      ["2026-11-28", "19:60"],
      ["2026-11-28", "9:5"],
      ["2026-11-28", "invalid"],
    ]) {
      expect(parseJstDateTimeInput(ymd, hhmm)).toBeNull();
    }
  });
});

describe("calendar date helpers", () => {
  it("shiftYmd crosses month, year, and leap-day boundaries with weekday and nthOfWeekday", () => {
    expect(shiftYmd("2026-12-31", 1)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
      weekday: 5,
      ymd: "2027-01-01",
      mmdd: "01-01",
      nthOfWeekday: 1,
    });
    expect(shiftYmd("2026-01-01", -1)).toEqual({
      year: 2025,
      month: 12,
      day: 31,
      weekday: 3,
      ymd: "2025-12-31",
      mmdd: "12-31",
      nthOfWeekday: 5,
    });
    expect(shiftYmd("2028-02-28", 1)).toMatchObject({
      ymd: "2028-02-29",
      weekday: 2,
      mmdd: "02-29",
    });
    expect(shiftYmd("2028-02-29", 1)).toMatchObject({
      ymd: "2028-03-01",
      weekday: 3,
      mmdd: "03-01",
    });
    expect(shiftYmd("2027-02-28", 1)).toMatchObject({
      ymd: "2027-03-01",
      weekday: 1,
      mmdd: "03-01",
    });
    expect(shiftYmd("2026-11-29", 0)).toMatchObject({
      ymd: "2026-11-29",
      weekday: 0,
      nthOfWeekday: 5,
    });
  });

  it("isInMmddRange handles inclusive normal and year-wrapping ranges", () => {
    expect(isInMmddRange("04-15", "04-15", "11-15")).toBe(true);
    expect(isInMmddRange("11-15", "04-15", "11-15")).toBe(true);
    expect(isInMmddRange("11-16", "04-15", "11-15")).toBe(false);
    expect(isInMmddRange("04-14", "04-15", "11-15")).toBe(false);

    expect(isInMmddRange("12-29", "12-29", "01-03")).toBe(true);
    expect(isInMmddRange("01-01", "12-29", "01-03")).toBe(true);
    expect(isInMmddRange("01-03", "12-29", "01-03")).toBe(true);
    expect(isInMmddRange("01-04", "12-29", "01-03")).toBe(false);
    expect(isInMmddRange("12-28", "12-29", "01-03")).toBe(false);
  });
});
