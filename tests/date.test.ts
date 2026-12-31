import { expect, test } from "vitest";
import {
  addDays,
  budapestDate,
  isIsoDate,
  weekday,
} from "../lib/clock/date";

test.each([
  ["2026-12-31", true],
  ["2028-02-29", true],
  ["2026-02-29", false],
  ["2026-13-01", false],
  ["2026-1-1", false],
  ["", false],
])("%s is a date: %s", (value, expected) => {
  expect(isIsoDate(value)).toBe(expected);
});

test("the week starts on Monday", () => {
  expect(weekday("2026-12-28")).toBe(0);
  expect(weekday("2027-01-03")).toBe(6);
});

test("days follow each other over a year end and a clock change", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
});

test("the date is the one in Budapest", () => {
  expect(budapestDate(new Date("2026-12-31T22:59:00Z"))).toBe("2026-12-31");
  expect(budapestDate(new Date("2026-12-31T23:01:00Z"))).toBe("2027-01-01");
  expect(budapestDate(new Date("2026-07-01T22:01:00Z"))).toBe("2026-07-02");
});
