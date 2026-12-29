import { expect, test } from "vitest";
import { addDays, daysInclusive, sixMonthEnd, todayIn } from "./dates";

test("today depends on the time zone (test 11)", () => {
  const justAfterMidnightInKolkata = new Date("2026-12-23T18:30:00Z");
  expect(todayIn("Asia/Kolkata", justAfterMidnightInKolkata)).toBe("2026-12-24");
  expect(todayIn("America/New_York", justAfterMidnightInKolkata)).toBe("2026-12-23");
  expect(todayIn("Asia/Kolkata", new Date("2026-12-23T18:29:59Z"))).toBe("2026-12-23");
});

test("adding days crosses months, years and leap days", () => {
  expect(addDays("2026-12-23", 89)).toBe("2027-03-22");
  expect(addDays("2026-12-23", 364)).toBe("2027-12-22");
  expect(addDays("2027-01-01", 364)).toBe("2027-12-31"); // test 58
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
});

test("both ends of a period count", () => {
  expect(daysInclusive("2026-12-23", "2026-12-23")).toBe(1);
  expect(daysInclusive("2026-11-01", "2026-12-31")).toBe(61);
  expect(daysInclusive("2026-12-23", "2027-12-22")).toBe(365);
  expect(daysInclusive("2026-03-01", "2026-04-01")).toBe(32); // clocks change in between
});

test.each([
  ["2026-12-23", "2027-06-22"], // test 59
  ["2026-08-31", "2027-02-27"], // test 59
  ["2027-08-31", "2028-02-28"], // leap year
  ["2026-03-31", "2026-09-29"], // September has 30 days
  ["2026-07-01", "2026-12-31"],
  ["2026-01-31", "2026-07-30"],
])("six months from %s end on %s", (start, end) => {
  expect(sixMonthEnd(start)).toBe(end);
});
