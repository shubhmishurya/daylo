import { daysInclusive } from "./dates";

export type GoalFacts = {
  startDate: string;
  endDate: string;
  targetActiveDays: number;
  state: "active" | "paused" | "completed";
  archivedAt: Date | null;
};

export type GoalStatus =
  | "archived"
  | "completed"
  | "finished_early"
  | "ended"
  | "paused"
  | "upcoming"
  | "running";

/** G1: may tasks of this goal be added to this date? */
export function canPlan(goal: GoalFacts, date: string, today: string): boolean {
  if (goal.archivedAt) return false;
  if (date < goal.startDate || date > goal.endDate) return false;
  return date < today || goal.state === "active";
}

/** 5.6: the first match wins. */
export function goalStatus(goal: GoalFacts, active: number, today: string): GoalStatus {
  if (goal.archivedAt) return "archived";
  if (goal.state === "completed") return active >= goal.targetActiveDays ? "completed" : "finished_early";
  if (today > goal.endDate) return "ended";
  if (goal.state === "paused") return "paused";
  if (today < goal.startDate) return "upcoming";
  return "running";
}

/** P6: days that can still be used. `counted` is how many dates from today on already count. */
export function usableDays(goal: Pick<GoalFacts, "startDate" | "endDate">, today: string, counted: number): number {
  const from = today > goal.startDate ? today : goal.startDate;
  return Math.max(0, daysInclusive(from, goal.endDate) - counted);
}

function daysToGo(target: number, active: number): number {
  return Math.max(0, target - active);
}

/** P7, P8: below 0 means that many days short. */
export function daysToSpare(target: number, active: number, usable: number): number {
  return usable - daysToGo(target, active);
}

/** P6: whole days a week. null if the target is reached or out of reach. */
export function pacePerWeek(target: number, active: number, usable: number): number | null {
  const toGo = daysToGo(target, active);
  if (toGo === 0 || toGo > usable) return null;
  return Math.ceil((toGo * 7) / usable);
}
