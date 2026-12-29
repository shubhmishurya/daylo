import { describe, expect, test } from "vitest";
import { canPlan, daysToSpare, goalStatus, pacePerWeek, usableDays, type GoalFacts } from "./goal";

const TODAY = "2026-12-23";
const learnJava: GoalFacts = {
  startDate: "2026-12-23",
  endDate: "2027-03-22",
  targetActiveDays: 50,
  state: "active",
  archivedAt: null,
};
const archivedAt = new Date("2026-12-23T10:00:00Z");

describe("days to spare and pace", () => {
  test.each([
    // what, start, end, today, target, active, counted, usable, spare, pace
    ["250 days in a year (test 47)", "2026-12-23", "2027-12-22", TODAY, 250, 0, 0, 365, 115, 5],
    ["the same from 1 January (test 51)", "2027-01-01", "2027-12-22", TODAY, 250, 0, 0, 356, 106, 5],
    ["gym, today already counted (11)", "2026-07-01", "2027-06-30", TODAY, 250, 121, 1, 189, 60, 5],
    ["Learn Java, new (test 13)", "2026-12-23", "2027-03-22", TODAY, 50, 0, 0, 90, 40, 4],
    ["Learn Java, evening (design H)", "2026-11-01", "2027-01-29", TODAY, 50, 27, 1, 37, 14, 5],
    ["19 days short (test 61)", "2026-01-01", "2026-12-31", "2026-11-01", 80, 0, 0, 61, -19, null],
    ["guitar, 5 days short (design O)", "2026-10-01", "2027-01-10", TODAY, 50, 26, 0, 19, -5, null],
    ["target passed", "2026-12-01", "2026-12-31", TODAY, 5, 6, 0, 9, 9, null],
    ["after the end", "2026-12-01", "2026-12-20", TODAY, 10, 8, 0, 0, -2, null],
  ])("%s", (_what, startDate, endDate, today, target, active, counted, usable, spare, pace) => {
    expect(usableDays({ startDate, endDate }, today, counted)).toBe(usable);
    expect(daysToSpare(target, active, usable)).toBe(spare);
    expect(pacePerWeek(target, active, usable)).toBe(pace);
  });

  test("a tight goal still has days to spare at 7 days a week (test 62)", () => {
    expect(daysToSpare(90, 0, 100)).toBe(10);
    expect(pacePerWeek(90, 0, 100)).toBe(7);
  });

  test("with nothing to spare, every day is needed", () => {
    expect(daysToSpare(30, 0, 30)).toBe(0);
    expect(pacePerWeek(30, 0, 30)).toBe(7);
  });
});

describe("status", () => {
  test.each([
    ["running", {}, 0, TODAY],
    ["running", {}, 50, TODAY], // reaching the target does not close a goal (P10)
    ["running", {}, 0, "2027-03-22"], // the last day
    ["ended", {}, 38, "2027-03-23"], // test 32
    ["upcoming", {}, 0, "2026-12-22"],
    ["paused", { state: "paused" }, 0, TODAY],
    ["paused", { state: "paused" }, 0, "2026-12-22"],
    ["ended", { state: "paused" }, 0, "2027-03-23"],
    ["completed", { state: "completed" }, 50, TODAY],
    ["finished_early", { state: "completed" }, 38, TODAY],
    ["finished_early", { state: "completed" }, 39, "2027-03-23"], // test 66
    ["archived", { archivedAt }, 0, TODAY],
    ["archived", { archivedAt, state: "completed" }, 50, "2027-03-23"],
  ] as const)("%s with %o, %i active days, on %s", (expected, change, active, today) => {
    expect(goalStatus({ ...learnJava, ...change }, active, today)).toBe(expected);
  });
});

describe("which days a goal can be planned on (G1)", () => {
  const started: GoalFacts = { ...learnJava, startDate: "2026-12-01" };
  test.each([
    ["today", started, TODAY, true],
    ["the last day", started, "2027-03-22", true],
    ["after the end", started, "2027-03-23", false],
    ["before the start", started, "2026-11-30", false],
    ["tomorrow, the first day (test 21)", { ...learnJava, startDate: "2026-12-24" }, "2026-12-24", true],
    ["today, starting tomorrow (test 21)", { ...learnJava, startDate: "2026-12-24" }, TODAY, false],
    ["paused, today", { ...started, state: "paused" }, TODAY, false],
    ["paused, tomorrow", { ...started, state: "paused" }, "2026-12-24", false],
    ["paused, a past day (test 30)", { ...started, state: "paused" }, "2026-12-22", true],
    ["completed, today", { ...started, state: "completed" }, TODAY, false],
    ["completed, a past day", { ...started, state: "completed" }, "2026-12-22", true],
    ["archived, a past day (test 68)", { ...started, archivedAt }, "2026-12-22", false],
  ] as [string, GoalFacts, string, boolean][])("%s", (_what, goal, date, expected) => {
    expect(canPlan(goal, date, TODAY)).toBe(expected);
  });
});
