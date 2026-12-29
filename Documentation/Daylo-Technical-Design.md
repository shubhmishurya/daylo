# Daylo technical design

Version 3.0 · 23 December 2026

This document defines how Daylo is built. The [product specification](Daylo-Specification-v5.2.docx) defines what it does. Codes such as G6 are rules in the specification, and "test 20" is an acceptance test in its section 17. On technical matters, this document wins.

## Contents

1. [Stack](#1-stack)
2. [Architecture](#2-architecture)
3. [Project structure](#3-project-structure)
4. [Database](#4-database)
5. [Domain rules](#5-domain-rules)
6. [Server](#6-server)
7. [API](#7-api)
8. [Authentication](#8-authentication)
9. [Frontend](#9-frontend)
10. [Concurrency and retries](#10-concurrency-and-retries)
11. [Security](#11-security)
12. [Testing](#12-testing)
13. [Environments and deployment](#13-environments-and-deployment)
14. [Background work](#14-background-work)
15. [Implementation plan](#15-implementation-plan)

## 1. Stack

| Area | Choice | Version |
|---|---|---|
| Runtime | Node.js | 26 |
| Language | TypeScript, `strict` | 5.9 |
| Framework | Next.js App Router, React | 16.5, 19.3 |
| Styling | Tailwind CSS, shadcn/ui | 4.3 |
| Server state | TanStack Query | 5 |
| Validation | Zod | 4.6 |
| Database | PostgreSQL on Supabase | 15 or later |
| Database access | Drizzle ORM, `pg` driver, Drizzle Kit | 0.45, 8.23, 0.31 |
| Sign-in | Supabase Auth with `@supabase/ssr`, Google only | 0.12 |
| Tests | Vitest, PGlite, Playwright | 5.1, 0.6, 1.66 |
| Hosting | Vercel | – |
| CI | GitHub Actions | – |

Constraints that shaped the design:

- One repository, one deployment and one language.
- Any past day can be edited, so totals are calculated on read and never stored.
- Free hosting plans at launch.
- Saving needs a connection. Offline changes are not queued.

## 2. Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["React components"] --> Q["TanStack Query"]
    end
    subgraph Vercel["Next.js on Vercel"]
        P["proxy.ts<br/>renews the session"] --> R["Route handlers<br/>/api"]
        R --> S["Services"]
        S --> D["Drizzle"]
        S --> Rules["Rules"]
    end
    subgraph Supabase
        A["Auth"]
        PG[("PostgreSQL")]
    end
    Q -- "JSON, session cookie" --> P
    UI -. "same rules" .-> Rules
    UI -- "Google sign-in" --> A
    P -- "renew" --> A
    D -- "SQL, pooler" --> PG
```

| Layer | Responsibility | May import |
|---|---|---|
| `features`, `components` | Render and collect input | `rules`, `shared`, `lib` |
| Route handler | Check the session, parse input, call one service | `server`, `shared` |
| Service | Transactions, ownership, loading and saving | `rules`, `shared`, other services |
| Rules | Pure calculations and decisions | Nothing |
| `shared` | Zod schemas and API types | Nothing in the project |

ESLint enforces these directions with `no-restricted-imports`. Files in `server` also import `server-only`, so the build fails if one reaches a client component.

**Writes go through route handlers, not Server Actions.** Plain HTTP endpoints can be tested without React and allow safe retries.

**All user data is loaded by TanStack Query in the browser.** Page files stay static shells, so there is one cache to reason about. For that reason `cacheComponents` and `partialPrefetching`, which `create-next-app` turns on, are removed from `next.config.ts`.

### Request flow: marking a day

```mermaid
sequenceDiagram
    participant C as Component
    participant Q as TanStack Query
    participant H as Route handler
    participant S as setDone service
    participant D as PostgreSQL
    C->>Q: mutate(goalId, done: true)
    Q->>Q: Save a copy, update the cache
    Q->>H: PUT /api/days/2026-12-23/goals/{id}/done
    H->>H: Origin, session, Zod
    H->>S: setDone(db, user, date, goalId, input)
    S->>D: BEGIN, lock profile, lock goal
    S->>S: canPlan (G1), not future (D4)
    S->>D: Update the day task, or insert it
    S->>D: Count the day and the goal
    S->>D: COMMIT
    S-->>Q: SetDoneResult
    Q->>Q: On error restore the copy, then refetch
```

## 3. Project structure

```text
src/
├── app/
│   ├── (app)/                     signed-in layout with the tab bar
│   │   ├── page.tsx               /
│   │   ├── day/[date]/            /day/2026-12-24
│   │   ├── goals/                 /goals, new, archived, [id], [id]/edit
│   │   ├── calendar/[period]/     /calendar/2026-12 and /calendar/2026
│   │   ├── stats/  settings/
│   ├── signin/  privacy/  terms/
│   ├── auth/callback/route.ts
│   ├── api/                       route handlers (section 7)
│   ├── manifest.ts
│   └── globals.css                design tokens
├── proxy.ts
├── features/                      today, goals, calendar, stats, settings
├── components/                    shared UI; ui/ holds shadcn parts
├── lib/                           api.ts, query-client.ts, supabase-browser.ts
├── rules/                         day.ts, goal.ts, dates.ts
├── shared/                        schemas.ts, types.ts
└── server/
    ├── schema.ts  db.ts  errors.ts  route.ts
    ├── auth.ts  supabase.ts
    └── profile.ts  goals.ts  days.ts  day-tasks.ts  progress.ts  calendar.ts  stats.ts  account.ts
drizzle/                           SQL migrations
tests/                             server tests; e2e/ for Playwright
```

Files use kebab-case, types PascalCase, and functions camelCase. Database names are snake_case, and Drizzle maps them. JSON is camelCase, which replaces the snake_case examples in the specification. Rule tests sit beside their file as `*.test.ts`.

## 4. Database

```mermaid
erDiagram
    profiles ||--o{ goals : owns
    profiles ||--o{ day_tasks : owns
    goals ||--|{ goal_tasks : has
    goals ||--o{ day_tasks : "worked on by"
    goals ||--o{ goal_changes : logs
    goals ||--o{ goal_milestones : reaches
    goal_tasks ||--o{ day_tasks : "copied to"
    day_tasks |o--o{ day_tasks : "carried from"
```

| Table | Holds |
|---|---|
| `profiles` | Name, time zone, week start. Same id as the Supabase Auth user |
| `goals` | Window, target, stored state, archive date |
| `goal_tasks` | Reusable tasks of a goal |
| `day_tasks` | Every task on every date. The source for all totals |
| `goal_changes` | History of dates, target, state and archiving |
| `goal_milestones` | Targets already celebrated (P10) |
| `account_deletions` | Progress of each account deletion. No link to `profiles`, because it must outlive it |

A date without tasks has no row. Displayed goal status is calculated (section 5).

### Schema

`src/server/schema.ts`:

```ts
import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, foreignKey, index, integer, pgTable, primaryKey,
  smallint, text, time, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

const moment = (name: string) => timestamp(name, { withTimezone: true });

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(), // Supabase Auth user id
  displayName: text("display_name").notNull(),
  timezone: text("timezone").notNull(),
  weekStart: smallint("week_start").notNull().default(1), // 0 Sunday, 1 Monday
  createdAt: moment("created_at").notNull().defaultNow(),
}, (t) => [
  check("profiles_name_length", sql`char_length(${t.displayName}) between 1 and 50`),
  check("profiles_week_start", sql`${t.weekStart} in (0, 1)`),
]).enableRLS();

export const goals = pgTable("goals", {
  id: uuid("id").primaryKey().defaultRandom(), // normally made by the client
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  category: text("category", {
    enum: ["learning", "fitness", "career", "reading", "project", "health", "finance", "other"],
  }).notNull().default("other"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  targetActiveDays: integer("target_active_days").notNull(),
  state: text("state", { enum: ["active", "paused", "completed"] }).notNull().default("active"),
  archivedAt: moment("archived_at"),
  firstCompletedAt: moment("first_completed_at"), // set once, never cleared (L5)
  revision: integer("revision").notNull().default(1),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
}, (t) => [
  unique("goals_id_user").on(t.id, t.userId),
  index("goals_by_user").on(t.userId, t.archivedAt, t.endDate),
  check("goals_title_length", sql`char_length(${t.title}) between 1 and 80`),
  check("goals_description_length", sql`char_length(${t.description}) <= 500`),
  check("goals_category", sql`${t.category} in ('learning','fitness','career','reading','project','health','finance','other')`),
  check("goals_state", sql`${t.state} in ('active','paused','completed')`),
  check("goals_window", sql`${t.endDate} >= ${t.startDate} and ${t.endDate} - ${t.startDate} + 1 <= 730`),
  check("goals_target", sql`${t.targetActiveDays} between 1 and ${t.endDate} - ${t.startDate} + 1`),
]).enableRLS();

export const goalTasks = pgTable("goal_tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  goalId: uuid("goal_id").notNull().references(() => goals.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  sortOrder: integer("sort_order").notNull(),
  isEnabled: boolean("is_enabled").notNull().default(true),
  revision: integer("revision").notNull().default(1),
  createdAt: moment("created_at").notNull().defaultNow(),
  deletedAt: moment("deleted_at"),
}, (t) => [
  unique("goal_tasks_id_goal").on(t.id, t.goalId),
  index("goal_tasks_by_goal").on(t.goalId, t.sortOrder),
  check("goal_tasks_title_length", sql`char_length(${t.title}) between 1 and 120`),
  check("goal_tasks_description_length", sql`char_length(${t.description}) <= 500`),
]).enableRLS();

export const dayTasks = pgTable("day_tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  localDate: date("local_date").notNull(),
  goalId: uuid("goal_id"), // goalId and goalTaskId are both null for a personal task
  goalTaskId: uuid("goal_task_id"),
  sourceTaskId: uuid("source_task_id"), // only for tasks carried forward (D5)
  title: text("title").notNull(),
  notes: text("notes"),
  dueTime: time("due_time"),
  isImportant: boolean("is_important").notNull().default(false),
  sortOrder: integer("sort_order").notNull(),
  completedAt: moment("completed_at"), // null means not done
  revision: integer("revision").notNull().default(1),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
  deletedAt: moment("deleted_at"),
}, (t) => [
  unique("day_tasks_id_user").on(t.id, t.userId),
  check("day_tasks_title_length", sql`char_length(${t.title}) between 1 and 120`),
  check("day_tasks_notes_length", sql`char_length(${t.notes}) <= 1000`),
  check("day_tasks_goal_pair", sql`(${t.goalId} is null) = (${t.goalTaskId} is null)`),
  foreignKey({ name: "day_tasks_goal_fk", columns: [t.goalId, t.userId], foreignColumns: [goals.id, goals.userId] }).onDelete("cascade"),
  foreignKey({ name: "day_tasks_goal_task_fk", columns: [t.goalTaskId, t.goalId], foreignColumns: [goalTasks.id, goalTasks.goalId] }).onDelete("cascade"),
  uniqueIndex("one_goal_task_per_day").on(t.goalTaskId, t.localDate)
    .where(sql`goal_task_id is not null and deleted_at is null`),
  uniqueIndex("one_carried_copy_per_day").on(t.userId, t.sourceTaskId, t.localDate)
    .where(sql`source_task_id is not null and deleted_at is null`),
  index("day_tasks_by_date").on(t.userId, t.localDate).where(sql`deleted_at is null`),
  index("day_tasks_done_by_goal").on(t.goalId, t.localDate)
    .where(sql`completed_at is not null and deleted_at is null`),
]).enableRLS();

export const goalChanges = pgTable("goal_changes", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  goalId: uuid("goal_id").notNull().references(() => goals.id, { onDelete: "cascade" }),
  field: text("field", { enum: ["start_date", "end_date", "target_active_days", "state", "archived_at"] }).notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  changedAt: moment("changed_at").notNull().defaultNow(),
}, (t) => [
  check("goal_changes_field", sql`${t.field} in ('start_date','end_date','target_active_days','state','archived_at')`),
]).enableRLS();

export const goalMilestones = pgTable("goal_milestones", {
  goalId: uuid("goal_id").notNull().references(() => goals.id, { onDelete: "cascade" }),
  target: integer("target").notNull(),
  reachedAt: moment("reached_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.goalId, t.target] })]).enableRLS();

export const accountDeletions = pgTable("account_deletions", {
  userId: uuid("user_id").primaryKey(), // no foreign key: must outlive the profile
  requestedAt: moment("requested_at").notNull().defaultNow(),
  sessionsEndedAt: moment("sessions_ended_at"),
  dataErasedAt: moment("data_erased_at"),
  loginDeletedAt: moment("login_deleted_at"),
  verifiedAt: moment("verified_at"),
}).enableRLS();
```

Drizzle cannot express `on delete set null` for a single column, so one foreign key is a hand-written migration, made with `drizzle-kit generate --custom --name carried_copy_fk`:

```sql
ALTER TABLE "day_tasks" ADD CONSTRAINT "day_tasks_source_fk"
  FOREIGN KEY ("source_task_id", "user_id") REFERENCES "day_tasks" ("id", "user_id")
  ON DELETE SET NULL ("source_task_id");
```

### What each constraint protects

| Constraint | Guarantees |
|---|---|
| `one_goal_task_per_day` | A goal task appears once per date (G4) |
| `one_carried_copy_per_day` | A task is never carried forward twice (D5) |
| `day_tasks_goal_fk` on `(goal_id, user_id)` | A day task cannot point to another user's goal |
| `day_tasks_goal_task_fk` on `(goal_task_id, goal_id)` | The goal task belongs to that goal |
| `goals_window`, `goals_target` | At most 730 days, and a target that fits |
| `goal_milestones` primary key | One celebration per target |

Limits that need counting (50 goals, 20 tasks per goal, 100 tasks per day) are checked in services under a lock.

### Core queries

Calendar range. Dates without tasks are absent, and the client shows them as empty:

```sql
select local_date, count(completed_at) as done, count(*) as planned
from day_tasks
where user_id = $1 and local_date between $2 and $3 and deleted_at is null
group by local_date
order by local_date;
```

Active days of a goal:

```sql
select count(distinct local_date)
from day_tasks
where user_id = $1 and goal_id = $2
  and completed_at is not null and deleted_at is null;
```

Lists of goals calculate active days for all goals in one grouped query, never one query per goal.

### Migrations

1. Change `schema.ts` and run `npm run db:generate`.
2. Read the generated SQL and commit it.
3. Run `npm run db:migrate` against the test database (section 13).

A migration that has reached `main` is never edited. Migrations run before the new code is live, so each must also work with the previous version. To remove a column, first deploy code that no longer uses it, then drop it in a later release.

## 5. Domain rules

Rules are pure functions in `src/rules`. They never read the clock, the database or React. The server decides with them, and forms use the same functions for previews.

| Function | Result | Rule |
|---|---|---|
| `percent(done, planned)` | `null` without a plan; otherwise rounded down, at least 1 if anything is done | C1–C4 |
| `shade(done, planned)` | 0 none, 1 up to 25%, 2 up to 50%, 3 below 100%, 4 all. Compares the exact fraction, not the rounded percent | 7.9 |
| `usableDays(goal, today, counted)` | Days from the later of today and the start to the end, both included, minus dates that already count | P6 |
| `daysToSpare(target, active, usable)` | Usable days minus days to go. Below 0 means days short | P7, P8 |
| `pacePerWeek(target, active, usable)` | Days to go × 7 ÷ usable, rounded up. `null` if reached or out of reach | P6 |
| `sixMonthEnd(start)` | The day before the same date six months later, limited to that month's last day | 10 |
| `goalStatus(goal, active, today)` | First match: archived, completed or finished early, ended, paused, upcoming, running | 5.6 |
| `canPlan(goal, date, today)` | Whether tasks may be added to that date | G1 |

```ts
/** null means nothing was planned, which is not the same as 0%. */
export function percent(done: number, planned: number): number | null {
  if (planned === 0) return null;
  if (done === 0) return 0;
  return Math.max(1, Math.floor((done * 100) / planned));
}
```

```ts
export type GoalFacts = {
  startDate: string;
  endDate: string;
  targetActiveDays: number;
  state: "active" | "paused" | "completed";
  archivedAt: Date | null;
};
/** G1: may tasks of this goal be added to this date? */
export function canPlan(goal: GoalFacts, date: string, today: string): boolean {
  if (goal.archivedAt) return false;
  if (date < goal.startDate || date > goal.endDate) return false;
  return date < today || goal.state === "active";
}
```

### Dates

| Concept | TypeScript | PostgreSQL | JSON |
|---|---|---|---|
| Calendar day | `string`, `"2026-12-23"` | `date` | `"2026-12-23"` |
| Moment | `Date` | `timestamptz` | ISO 8601 in UTC |
| Time zone | IANA name | `text` | `"Asia/Kolkata"` |

Days in this format compare correctly with `<` and `>`. Only `rules/dates.ts` may convert a day to a number:

```ts
const DAY_MS = 86_400_000;

/** Today's date for someone in this time zone, such as "2026-12-23". */
export function todayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

/** Days since 1970-01-01. The only place where a day becomes a number. */
function toDayNumber(day: string): number {
  return Date.parse(`${day}T00:00:00Z`) / DAY_MS;
}
export function addDays(day: string, count: number): string {
  return new Date((toDayNumber(day) + count) * DAY_MS).toISOString().slice(0, 10);
}
/** Both ends count: the 23rd to the 24th is 2. */
export function daysInclusive(from: string, to: string): number {
  return toDayNumber(to) - toDayNumber(from) + 1;
}
```

"Today" always comes from the **saved** profile time zone, on client and server. Services take `now` as a parameter, so tests can set it.

## 6. Server

### Route wrapper

Every signed-in route uses `route()`. It checks the origin and session, and turns errors into JSON:

```ts
import "server-only";
import { requireLogin, requireUser, type User } from "./auth";
import { AppError, toResponse } from "./errors";

type Context<P> = { params: Promise<P> };
type Input<P> = { request: Request; params: P };

function assertSameOrigin(request: Request) {
  if (request.method === "GET") return;
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    throw new AppError("wrong_origin", "Request refused.");
  }
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError("invalid_field", "The request is not valid JSON.");
  }
}

function handle<P, Who>(identify: () => Promise<Who>, handler: (input: Input<P>, who: Who) => Promise<unknown>) {
  return async (request: Request, context: Context<P>): Promise<Response> => {
    try {
      assertSameOrigin(request);
      const who = await identify();
      const result = await handler({ request, params: await context.params }, who);
      return Response.json(result ?? null, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      return toResponse(error);
    }
  };
}

/** Every signed-in route goes through here: origin, session, errors, JSON. */
export function route<P = object>(handler: (input: Input<P> & { user: User }) => Promise<unknown>) {
  return handle<P, User>(requireUser, (input, user) => handler({ ...input, user }));
}

/** The same, for someone who has signed in but has no profile yet. Only PUT /api/me. */
export function loginRoute<P = object>(handler: (input: Input<P> & { userId: string }) => Promise<unknown>) {
  return handle<P, string>(requireLogin, (input, userId) => handler({ ...input, userId }));
}
```

A handler contains only parsing and one service call:

```ts
import { z } from "zod";
import { setDone } from "@/server/days";
import { db } from "@/server/db";
import { readJson, route } from "@/server/route";
import { daySchema, setDoneSchema } from "@/shared/schemas";

const paramsSchema = z.object({ date: daySchema, goalId: z.uuid() });

export const PUT = route<{ date: string; goalId: string }>(async ({ request, user, params }) => {
  const { date, goalId } = paramsSchema.parse(params);
  const input = setDoneSchema.parse(await readJson(request));
  return setDone(db(), user, date, goalId, input);
});
```

### Services

- Each file starts with `import "server-only"`. Most listings here leave it out.
- The signature is `(db, user, …input, now?)`. Taking `db` as a parameter lets tests pass their own database.
- Every query filters by `user.id`. Child tables without a user column are reached only through a goal already loaded for that user.
- A missing row and another user's row give the same `not_found`.
- Changes that touch several rows run in one transaction.

`setDone` is the reference for all others:

```ts
import { and, asc, eq, isNull, max, sql } from "drizzle-orm";
import { todayIn } from "@/rules/dates";
import { canPlan } from "@/rules/goal";
import type { SetDone, SetDoneResult } from "@/shared/schemas";
import type { User } from "./auth";
import type { Db } from "./db";
import { AppError } from "./errors";
import { dayTotals, goalTotals } from "./progress";
import { dayTasks, goals, goalTasks, profiles } from "./schema";

export async function setDone(
  db: Db, user: User, date: string, goalId: string, input: SetDone, now = new Date(),
): Promise<SetDoneResult> {
  const today = todayIn(user.timezone, now);
  if (input.done && date > today) throw new AppError("future_day", "You can check this off when the day comes.");

  return db.transaction(async (tx) => {
    // Lock order is always profile, then goal.
    await tx.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, user.id)).for("update");
    const [goal] = await tx.select().from(goals)
      .where(and(eq(goals.id, goalId), eq(goals.userId, user.id))).for("update");
    if (!goal) throw new AppError("not_found", "This goal doesn’t exist.");

    const tasks = await tx.select().from(goalTasks)
      .where(and(eq(goalTasks.goalId, goal.id), isNull(goalTasks.deletedAt), eq(goalTasks.isEnabled, true)))
      .orderBy(asc(goalTasks.sortOrder));
    const goalTaskId = input.goalTaskId ?? (tasks.length === 1 ? tasks[0].id : undefined);
    if (!goalTaskId) throw new AppError("invalid_field", "Choose a task.", { field: "goalTaskId" });

    const onDay = and(
      eq(dayTasks.userId, user.id), eq(dayTasks.goalId, goal.id), eq(dayTasks.localDate, date),
      eq(dayTasks.goalTaskId, goalTaskId), isNull(dayTasks.deletedAt),
    );
    const updated = await tx.update(dayTasks)
      .set({ completedAt: input.done ? sql`coalesce(${dayTasks.completedAt}, ${now.toISOString()}::timestamptz)` : null })
      .where(onDay).returning({ id: dayTasks.id });
    let taskId = updated[0]?.id ?? null;

    if (!taskId && input.done) {
      const task = tasks.find((t) => t.id === goalTaskId);
      if (!task) throw new AppError("not_found", "This task doesn’t exist.");
      if (!canPlan(goal, date, today)) throw new AppError("goal_not_selectable", "This goal can’t be added to this day.");
      const { planned } = await dayTotals(tx, user.id, date);
      if (planned >= 100) throw new AppError("limit_reached", "A day can have up to 100 tasks.", { freePlaces: 0 });
      const [last] = await tx.select({ sortOrder: max(dayTasks.sortOrder) }).from(dayTasks)
        .where(and(eq(dayTasks.userId, user.id), eq(dayTasks.localDate, date)));
      const [added] = await tx.insert(dayTasks).values({
        userId: user.id, localDate: date, goalId: goal.id, goalTaskId: task.id,
        title: task.title, sortOrder: (last.sortOrder ?? 0) + 1, completedAt: now,
      }).returning({ id: dayTasks.id });
      taskId = added.id;
    }
    if (input.done && !goal.firstCompletedAt) {
      await tx.update(goals).set({ firstCompletedAt: now }).where(eq(goals.id, goal.id)); // L5
    }
    return { days: [await dayTotals(tx, user.id, date)], goals: [await goalTotals(tx, goal, today)], taskId };
  });
}
```

It updates before it inserts. A task already on the day can therefore be checked even if its goal is now paused or archived (G1, L3). Only adding a new one requires `canPlan`.

### Totals

```ts
import { and, count, countDistinct, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { percent, shade } from "@/rules/day";
import { daysToSpare, usableDays } from "@/rules/goal";
import type { DayTotals, GoalTotals } from "@/shared/schemas";
import type { Db } from "./db";
import { dayTasks, goalMilestones, goals } from "./schema";

export async function dayTotals(db: Db, userId: string, date: string): Promise<DayTotals> {
  const [row] = await db
    .select({ done: count(dayTasks.completedAt), planned: count() })
    .from(dayTasks)
    .where(and(eq(dayTasks.userId, userId), eq(dayTasks.localDate, date), isNull(dayTasks.deletedAt)));
  return { date, ...row, percent: percent(row.done, row.planned), shade: shade(row.done, row.planned) };
}

export async function goalTotals(db: Db, goal: typeof goals.$inferSelect, today: string): Promise<GoalTotals> {
  const [row] = await db
    .select({
      activeDays: countDistinct(dayTasks.localDate),
      counted: sql<number>`count(distinct ${dayTasks.localDate}) filter (where ${gte(dayTasks.localDate, today)})`.mapWith(Number),
    })
    .from(dayTasks)
    .where(and(
      eq(dayTasks.userId, goal.userId), eq(dayTasks.goalId, goal.id),
      isNotNull(dayTasks.completedAt), isNull(dayTasks.deletedAt),
    ));
  const target = goal.targetActiveDays;
  const targetReached = row.activeDays >= target;
  const reached = targetReached
    ? await db.insert(goalMilestones).values({ goalId: goal.id, target }).onConflictDoNothing().returning()
    : [];
  return {
    id: goal.id, activeDays: row.activeDays, target,
    daysToSpare: daysToSpare(target, row.activeDays, usableDays(goal, today, row.counted)),
    targetReached, celebrate: reached.length === 1,
  };
}
```

The insert into `goal_milestones` returns a row only the first time, so exactly one response has `celebrate: true`. When an edit lowers the target to a number already reached, the same row is written without a celebration.

### Errors

```ts
import "server-only";
import { z } from "zod";

const STATUS = {
  not_signed_in: 401, wrong_origin: 403, not_found: 404,
  profile_missing: 409, account_closing: 409, future_day: 409, goal_not_selectable: 409,
  already_on_day: 409, task_done: 409, goal_has_history: 409, finished_outside_window: 409,
  action_not_allowed: 409, last_goal_task: 409, limit_reached: 409, changed_elsewhere: 409,
  invalid_field: 422, too_many_requests: 429, server_error: 500,
} as const;
export type ErrorCode = keyof typeof STATUS;

export class AppError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly details: Record<string, unknown> = {}) {
    super(message);
  }
}

const NO_STORE = { "Cache-Control": "private, no-store" };

export function toResponse(error: unknown): Response {
  if (error instanceof z.ZodError) {
    const [issue] = error.issues;
    return toResponse(new AppError("invalid_field", issue.message, { field: issue.path.join(".") }));
  }
  if (error instanceof AppError) {
    const { code, message, details } = error;
    return Response.json({ error: { code, message, ...details } }, { status: STATUS[code], headers: NO_STORE });
  }
  const requestId = crypto.randomUUID();
  // Database errors can contain titles and notes, so only the names and codes are logged.
  const cause = error instanceof Error ? (error.cause as { code?: unknown } | undefined) : undefined;
  console.error({ requestId, error: error instanceof Error ? error.name : "unknown", code: cause?.code });
  return Response.json(
    { error: { code: "server_error", message: "Something went wrong.", requestId } },
    { status: 500, headers: NO_STORE },
  );
}
```

### Database connection

```ts
import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { connection } from "./connection";
import * as schema from "./schema";

/** Services accept this type, so tests can pass a PGlite database. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let database: Db | undefined;

/** Connects on first use, so a build needs no database. */
export function db(): Db {
  if (!database) {
    const pool = new Pool({ ...connection(process.env.DATABASE_URL), max: 3, idleTimeoutMillis: 10_000 });
    // Without this, a dropped idle connection would stop the whole process.
    pool.on("error", (error) => console.error({ error: error.name }));
    database = drizzle(pool, { schema });
  }
  return database;
}
```

`DATABASE_URL` is the Supabase transaction pooler (port 6543), which suits short-lived functions. It does not support named prepared statements, and `pg` uses them only when a query is given a name. Migrations and backups use the session pooler (port 5432). `src/server/connection.ts` turns the address into settings and checks the server against Supabase's root certificate, so every connection is encrypted and verified.

## 7. API

All paths start with `/api`. The user always comes from the session and never from the request.

- The client creates ids with `crypto.randomUUID()` for new goals, goal tasks, personal tasks and copies.
- A `PATCH` that changes text or settings sends `revision`. Checking and reordering do not.
- Unknown fields are refused (`z.strictObject`), and text is trimmed before length checks.

### Endpoints

| Method and path | Body | Returns |
|---|---|---|
| `GET /me` | – | `Profile` |
| `PUT /me` | `displayName, timezone, weekStart` | `Profile`. Creates it once |
| `PATCH /me` | Any of the same fields | `Profile` |
| `DELETE /me` | `confirm: "DELETE"` | `{ status }` |
| `GET /me/export` | – | JSON file |
| `GET /goals?group=current\|finished\|archived` | – | `GoalSummary[]` |
| `POST /goals` | `id, title, description?, category?, startDate, endDate, targetActiveDays, tasks[]` | `GoalDetail` |
| `GET /goals/{id}` | – | `GoalDetail` |
| `PATCH /goals/{id}` | Changed fields, `revision`, `removeOutside?` | `GoalDetail` |
| `DELETE /goals/{id}` | – | `null` |
| `POST /goals/{id}/actions` | `action, plannedTasks?, endDate?, restoreTaskIds?` | `GoalDetail` and `removedTaskIds` |
| `GET /goals/{id}/active-days?month=` | – | `string[]` |
| `POST /goals/{id}/past-days` | `dates[], goalTaskId, preview` | `toAdd, alreadyCounted, fullDates, activeDays` |
| `POST /goals/{id}/tasks` | `id, title, description?` | `GoalTask` |
| `PUT /goals/{id}/task-order` | `ids[]` | `GoalTask[]` |
| `PATCH /goal-tasks/{id}` | `title?, description?, isEnabled?, revision` | `GoalTask` |
| `DELETE /goal-tasks/{id}` | – | `null` |
| `GET /days/{date}` | – | `DayView` |
| `POST /days/{date}/tasks` | `id, title, notes?, dueTime?, isImportant?` | `ChangeResult` |
| `PUT /days/{date}/order` | `ids[]` | `ChangeResult` |
| `POST /days/{date}/carry-forward` | `ids[]` | `ChangeResult`, `added`, `skipped` |
| `PUT /days/{date}/goals/{goalId}` | `goalTaskIds?` | `ChangeResult` |
| `DELETE /days/{date}/goals/{goalId}` | – | `ChangeResult`, `removedTaskIds` |
| `PUT /days/{date}/goals/{goalId}/done` | `done, goalTaskId?` | `ChangeResult`, `taskId` |
| `PATCH /day-tasks/{id}` | `done`, or changed text with `revision` | `ChangeResult` |
| `DELETE /day-tasks/{id}` | – | `ChangeResult` |
| `POST /day-tasks/{id}/move` | `date` | `ChangeResult` for both dates |
| `POST /day-tasks/copy` | `id, from, date` | `ChangeResult` |
| `POST /day-tasks/restore` | `ids[]` | `ChangeResult`, `skipped` |
| `GET /calendar?from=&to=` | – | `DayTotals[]`, up to 366 days |
| `GET /stats?period=` | – | `Stats` |
| `GET /health` | – | 200 if the database answers. No session |
| `GET /cron/daily` | – | `CRON_SECRET` instead of a session |

### Shared types

Inputs are Zod schemas, and their types are inferred. Responses are plain types:

```ts
export type DayTotals = {
  date: string; done: number; planned: number;
  percent: number | null; shade: 0 | 1 | 2 | 3 | 4;
};

export type GoalTotals = {
  id: string; activeDays: number; target: number;
  daysToSpare: number; targetReached: boolean; celebrate: boolean;
};

/** Returned by every change to a day. */
export type ChangeResult = { days: DayTotals[]; goals: GoalTotals[] };

/** taskId is the day task that was changed or added. null if there was nothing to unmark. */
export type SetDoneResult = ChangeResult & { taskId: string | null };

export type DayTask = {
  id: string; title: string; done: boolean;
  goal: { id: string; title: string; goalTaskId: string } | null;
  notes: string | null; dueTime: string | null; isImportant: boolean; revision: number;
};

export type DayView = DayTotals & {
  when: "past" | "today" | "future";
  tasks: DayTask[];
  goals: (Omit<GoalTotals, "celebrate"> & {
    title: string;
    counted: boolean;                    // this date is an active day
    selected: "none" | "some" | "all";
    canPlan: boolean;
    tasks: { goalTaskId: string; title: string; onDay: boolean; done: boolean }[];
  })[];
  unfinishedYesterday: { id: string; title: string }[];   // filled only for today
};
```

### Error codes

```json
{ "error": { "code": "limit_reached", "message": "A day can have up to 100 tasks.", "freePlaces": 0 } }
```

| Status | Codes |
|---|---|
| 401 | `not_signed_in` |
| 403 | `wrong_origin` |
| 404 | `not_found` |
| 409 | `profile_missing`, `account_closing`, `future_day`, `goal_not_selectable`, `already_on_day`, `task_done`, `goal_has_history`, `finished_outside_window`, `action_not_allowed`, `last_goal_task`, `limit_reached`, `changed_elsewhere` |
| 422 | `invalid_field`, with `field` |
| 429 | `too_many_requests` |
| 500 | `server_error`, with `requestId` |

Clients act on `code`, never on `message`.

## 8. Authentication

Google is the only sign-in method. There is no separate sign-up page: `/signin` serves new and returning users.

1. `/signin` calls `signInWithOAuth({ provider: "google" })` with `redirectTo` set to `/auth/callback`.
2. Google returns to Supabase, which redirects to `/auth/callback?code=…`.
3. The callback exchanges the code for a session. `@supabase/ssr` stores it in cookies.
4. If `GET /api/me` answers `profile_missing`, the app shows the setup screen, prefilled with the Google name and the device time zone, and calls `PUT /api/me`.

`src/app/auth/callback/route.ts`:

```ts
import { NextResponse } from "next/server";
import { supabaseServer } from "@/server/supabase";

/** Where to go after sign-in. Never another site. */
function safeNext(url: URL): URL {
  const home = new URL("/", url.origin);
  const next = url.searchParams.get("next") ?? "/";
  if (!URL.canParse(next, url.origin)) return home;
  const target = new URL(next, url.origin);
  return target.origin === url.origin ? target : home;
}

function redirect(url: URL) {
  // The reply sets the session cookie, so no cache may keep it.
  return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return redirect(safeNext(url));
  }
  return redirect(new URL("/signin?error=1", url.origin));
}
```

`src/proxy.ts` renews the session and redirects signed-out visitors. API routes answer 401 instead:

```ts
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const OPEN = ["/signin", "/auth/", "/privacy", "/terms", "/api/"];

/** Renews the session and sends signed-out visitors to /signin. API routes answer 401 themselves. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items, headers) => {
          items.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          // Stops caches from giving one person's session to another.
          Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
        },
      },
    },
  );
  const { data } = await supabase.auth.getClaims(); // also renews an expiring session
  const { pathname, search } = request.nextUrl;
  if (data || OPEN.some((path) => pathname.startsWith(path))) return response;

  const url = new URL("/signin", request.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  const redirect = NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie)); // clears a dead session
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/|icons/|icon.svg|manifest.webmanifest|favicon.ico).*)"],
};
```

The proxy is a convenience, not the protection. Every route checks the session itself:

```ts
import "server-only";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { AppError } from "./errors";
import { accountDeletions, profiles } from "./schema";
import { supabaseServer } from "./supabase";

export type User = { id: string; timezone: string };

/** The verified user id. Used directly only by PUT /api/me, before a profile exists. */
export async function requireLogin(): Promise<string> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims(); // checks the signature and expiry
  if (!data?.claims.sub) throw new AppError("not_signed_in", "Please sign in.");
  const [closing] = await db().select().from(accountDeletions).where(eq(accountDeletions.userId, data.claims.sub));
  if (closing) throw new AppError("account_closing", "This account is being deleted.");
  return data.claims.sub;
}

export async function requireUser(): Promise<User> {
  const id = await requireLogin();
  const [user] = await db().select({ id: profiles.id, timezone: profiles.timezone }).from(profiles).where(eq(profiles.id, id));
  if (!user) throw new AppError("profile_missing", "Finish setting up your profile.");
  return user;
}
```

- `getClaims()` verifies the token's signature. `getSession()` does not, so it is never used on the server.
- The Supabase project uses asymmetric JWT signing keys, so verification needs no network call.
- `PUT /me` uses `loginRoute()`, which needs only a login, because no profile exists yet. All other routes use `route()`.
- When a session is renewed, `@supabase/ssr` also passes headers that forbid caching. The proxy must copy them, or a cache could give one person's session to another.

## 9. Frontend

### State

| State | Where |
|---|---|
| Server data | TanStack Query |
| Selected day, month, period | URL |
| Open sheets, form drafts | `useState` |

### Query keys

| Key | Data | Refreshed after |
|---|---|---|
| `["me"]` | Profile | Settings change. A new time zone refreshes everything |
| `["day", date]` | `DayView` | Any change to that date, any goal change |
| `["goals", group]`, `["goals", "detail", id]` | Goals | Any goal or day change |
| `["calendar", from, to]` | `DayTotals[]` | Any day change |
| `["stats", period]` | `Stats` | Any day change |

Defaults: `staleTime` 30 seconds, and refetch when the app returns to the foreground. Mutations use `networkMode: "always"`, so they fail at once without a connection instead of waiting to be sent later. A mutation is retried once if no reply arrived, and never after an `ApiError`.

### API client

```ts
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details: Record<string, unknown>) {
    super(message);
  }
}

export async function api<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const { code = "server_error", message = "Couldn’t save. Try again.", ...details } = data?.error ?? {};
    throw new ApiError(response.status, code, message, details);
  }
  return data as T;
}
```

### Optimistic updates

Checking, marking, reordering and removing update the cache first. Forms wait for the server. `useSetDone` is the pattern:

```ts
"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { DayTotals, GoalTotals, SetDoneResult } from "@/shared/schemas";

type DayView = DayTotals & { goals: (Pick<GoalTotals, "id" | "activeDays" | "target"> & { counted: boolean })[] };

export function useSetDone(date: string) {
  const client = useQueryClient();
  const key = ["day", date] as const;
  return useMutation({
    mutationKey: key,
    scope: { id: `day-${date}` }, // changes to one day are sent in order
    mutationFn: (v: { goalId: string; done: boolean; goalTaskId?: string }) =>
      api<SetDoneResult>("PUT", `/days/${date}/goals/${v.goalId}/done`, { done: v.done, goalTaskId: v.goalTaskId }),
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<DayView>(key);
      client.setQueryData<DayView>(key, (day) => day && {
        ...day,
        goals: day.goals.map((g) => (g.id === v.goalId ? { ...g, counted: v.done } : g)),
      });
      return { before };
    },
    onError: (_error, _v, context) => client.setQueryData(key, context?.before),
    onSettled: () => {
      if (client.isMutating({ mutationKey: key }) > 1) return; // the last one refreshes
      return Promise.all([["day", date], ["goals"], ["calendar"], ["stats"]].map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });
}
```

- `scope` sends changes to one day in order, so check then uncheck cannot arrive reversed.
- Only the last running change refetches, so an older response cannot undo a newer tap.
- When the reply has `celebrate: true`, the component opens the celebration.
- Undo uses the state before the tap. If marking added the task, Undo removes it with `DELETE /day-tasks/{taskId}`, using the `taskId` from the reply. If the task was already there, Undo unchecks it (G6).

### Components

- Page files have no `"use client"`. They read the URL and render one feature component, which does.
- `DayScreen` takes a date and serves both `/` and `/day/[date]`.
- `GoalForm` serves create and edit. It calculates pace and days to spare with `rules` on each change.
- Sheets use the shadcn `Drawer` on phones and `Dialog` from 1024 px.
- The calendar is a CSS grid of links with full labels, such as "23 December, 3 of 5 done".
- After midnight the open day stays open and a bar offers Go to Today (D8). A timer and the foreground event both check the date.

Design tokens from specification section 8 are CSS variables in `globals.css`. Components use token names, never colour values.

## 10. Concurrency and retries

| Case | Mechanism |
|---|---|
| Same tick sent twice | The request states the result (`done: true`). The update and unique index make it repeatable |
| Create sent twice | Client-made id with `on conflict (id) do nothing`, then read back by id **and** user |
| An id that belongs to someone else | The read back finds nothing: `not_found` |
| Carry forward sent twice | `source_task_id` with `one_carried_copy_per_day` |
| Two edits of the same text | `update … where id = $1 and user_id = $2 and revision = $3`. No row updated: `changed_elsewhere` with the current version |
| Reorder with an outdated list | The ids must match the day exactly. Otherwise `changed_elsewhere`, and the client refetches |
| Two requests adding the 100th task | Both lock the profile row first |
| Checking a task while its goal is deleted | Both lock the goal row |

**Lock order is always `profiles`, then `goals`.** Keeping one order prevents deadlocks.

```ts
import { and, eq } from "drizzle-orm";
import type { Db } from "./db";
import { AppError } from "./errors";
import { goals, goalTasks } from "./schema";
type NewGoal = Pick<typeof goals.$inferInsert, "title" | "startDate" | "endDate" | "targetActiveDays"> & { id: string; tasks: string[] };

export async function createGoal(db: Db, userId: string, { tasks, ...input }: NewGoal) {
  return db.transaction(async (tx) => {
    const added = await tx.insert(goals).values({ ...input, userId })
      .onConflictDoNothing({ target: goals.id }).returning({ id: goals.id });
    if (added.length === 1) {
      const titles = tasks.length > 0 ? tasks : [input.title];
      await tx.insert(goalTasks).values(titles.map((title, i) => ({ goalId: input.id, title, sortOrder: i + 1 })));
    }
    // A repeated request finds its own goal. Someone else's id finds nothing.
    const [goal] = await tx.select().from(goals).where(and(eq(goals.id, input.id), eq(goals.userId, userId)));
    if (!goal) throw new AppError("not_found", "This goal doesn’t exist.");
    return goal;
  });
}
```

## 11. Security

| Risk | Control |
|---|---|
| Reading or changing another user's data | `user_id` in every query, composite foreign keys, and a two-account test per endpoint |
| Direct access through Supabase's public API | Row-level security on every table with no policies. The server connects as the table owner |
| Cross-site requests | `Origin` must match `Host` on every write. Session cookies are `SameSite=Lax` |
| Open redirect after sign-in | The callback accepts only paths on our own site |
| Script injection | React escaping, no `dangerouslySetInnerHTML`, and a content security policy that blocks scripts from other sites |
| SQL injection | Drizzle parameters. `sql.raw` is not used |
| Too many requests | One Vercel firewall rate limit rule on `/api`, by IP address |
| Personal data in logs | Log request id, route, status, duration and error name. Never bodies, titles, notes, emails or tokens |
| Leaked secrets | The repository is public. Secrets exist only in Vercel and `.env.local`. GitHub secret scanning and push protection are on |

The specification's starting limit of 120 requests a minute is per user. [Vercel's free plan](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) allows one rule and counts by IP address, so the limit applies per IP until we upgrade.

Response headers are set in `next.config.ts`: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `frame-ancestors 'none'` within the policy.

## 12. Testing

| Level | Tool | Scope |
|---|---|---|
| Rules | Vitest | Every function, with the specification's examples and edge cases |
| Services | Vitest and PGlite | Real SQL and migrations, a new database per test file |
| Concurrency | Vitest and PostgreSQL | Simultaneous requests. PGlite has one connection and cannot test this |
| Routes | Vitest | Origin, session, validation and error format |
| Journeys | Playwright | Journeys 6.1 to 6.5 at 360 px. `tests/e2e/services.mts` stands in for Supabase Auth, Google and PostgreSQL, so no keys are needed |

Test database:

```ts
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/server/schema";

export async function testDb() {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db;
}
```

`server-only` throws outside Next.js, so `vitest.config.ts` replaces it with an empty file and sets the `@` alias:

```ts
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({ resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)), "server-only": fileURLToPath(new URL("./tests/stubs/empty.ts", import.meta.url)) } } });
```

Every endpoint needs at least these tests: success, repeated request, another user's id, and each error code it can return.

## 13. Environments and deployment

| | Local | Preview | Production |
|---|---|---|---|
| Trigger | `npm run dev` | Pull request | Merge to `main` |
| Database, steps 0 to 8 | `daylo` | `daylo` | `daylo` |
| Database, once users are invited | Supabase on the developer's computer | None | `daylo` |

There is one hosted Supabase project, `daylo`. It holds only test data until step 8 is finished.

**Before the first user is invited:**

1. Delete all test data and test sign-in accounts from `daylo`.
2. Move development and tests to a local Supabase, run in Docker with the Supabase CLI. CI needs none, because its tests use stand-ins.
3. Replace the database password and secret key, and store the new ones only in Vercel's production settings.
4. Remove the localhost and preview redirect addresses from `daylo`.

From then on, nothing except production connects to `daylo`. Previews have no database, so they show only pages that work without signing in. Phone checks use the local app over the home network.

| Variable | Secret | Use |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | No | Supabase project address |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | No | Sign-in from the browser |
| `DATABASE_URL` | Yes | Transaction pooler |
| `MIGRATION_DATABASE_URL` | Yes | Session pooler |
| `SUPABASE_SECRET_KEY` | Yes | Deleting sign-in accounts |
| `CRON_SECRET` | Yes | Calling `/api/cron/daily` |

Next.js puts every `NEXT_PUBLIC_` variable in the browser bundle, so no secret may use that prefix.

```json
{
  "dev": "next dev",
  "build": "next build",
  "vercel-build": "if [ \"$VERCEL_ENV\" = production ]; then npm run db:migrate; fi && next build",
  "lint": "eslint",
  "typecheck": "next typegen && tsc --noEmit",
  "test": "vitest run",
  "check": "npm run lint && npm run typecheck && npm test",
  "test:e2e": "playwright test",
  "db:generate": "drizzle-kit generate",
  "db:migrate": "drizzle-kit migrate"
}
```

**CI:** each pull request runs `npm run check` with a PostgreSQL service, and Playwright, which builds the app itself. `main` is protected and requires these checks. Previews are for our own branches only.

**Rollback:** redeploy the previous version in Vercel. Migrations stay in place, which works because each supports the previous code.

**Supabase redirect addresses:** the production callback `https://dayloo.vercel.app/auth/callback**` (the ending allows `?next=`), `http://localhost:3000/**`, and the Vercel preview pattern. The last two are removed before users are invited.

**Dependency note:** `create-next-app` installs `@types/node` 20, which conflicts with Vitest 5. Install `@types/node@24` first. `package.json` overrides an old `esbuild` inside `drizzle-kit` that does not run on current macOS.

### Free plan limits

| Limit | Handling |
|---|---|
| [Vercel's free plan](https://vercel.com/docs/limits/fair-use-guidelines) is for non-commercial use | Upgrade before charging users |
| [Cron jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing) run at most once a day | One daily job |
| [Supabase](https://supabase.com/pricing) pauses inactive free projects after a week | The daily job queries production. Confirm during beta that this prevents pausing |
| Supabase's free plan has no backups | Own daily backup (section 14) |

## 14. Background work

### Daily job

Vercel calls `GET /api/cron/daily` with `Authorization: Bearer CRON_SECRET`. The job can be repeated safely:

1. Erase day tasks removed more than 30 days ago.
2. Continue unfinished account deletions.
3. Erase deletion records verified more than 30 days ago.

### Account deletion

| Step | Action | Recorded in |
|---|---|---|
| 1 | Check that the user signed in within the last 10 minutes. Otherwise ask them to sign in again | – |
| 2 | Insert into `account_deletions`. From here every request gets `account_closing` | `requested_at` |
| 3 | Sign out everywhere | `sessions_ended_at` |
| 4 | Delete the profile. All other data goes with it | `data_erased_at` |
| 5 | Delete the Supabase Auth user with the secret key | `login_deleted_at` |
| 6 | Check that both are gone | `verified_at` |

The request tries all steps. If one fails, the daily job continues from the first empty column. Without the user's session, the job skips step 3, because step 5 removes the login anyway.

### Backup

A scheduled workflow in a **separate private repository** runs `pg_dump` daily through the session pooler, encrypts the file, and keeps it for 30 days. The decryption key is stored outside GitHub. Restoring into an empty project is tested before launch. This limits data loss to one day. The privacy policy states that deleted data remains in backups for up to 30 days.

### Monitoring

An uptime service calls `/api/health` every 5 minutes. Failed backups and failed cron runs send an email.

## 15. Implementation plan

We build in vertical slices. Each slice goes from the database to the screen, is deployed, and works on a phone before the next one starts.

Order of work within a slice:

1. Migration, if needed
2. Rule and its tests
3. Zod schema and types
4. Service and its tests
5. Route and its tests, including the second account
6. Query hook and components
7. Check on a phone, then merge

| Step | Deliverable | Specification tests |
|---|---|---|
| **0. Foundation** | Next.js project, ESLint rules, Vitest, CI, Supabase project, Vercel deployment, design tokens, tab bar | – |
| **1. Rules** | All functions in section 5 | Calculations in 5, 11, 13 |
| **2. Sign-in** | `profiles` and `account_deletions`, Google sign-in, proxy, `route()`, `/me`, setup screen | 1 |
| **3. My Day** | `goals`, `goal_tasks` and `day_tasks`; personal tasks: add, edit, check, reorder, move, copy, remove, Undo, carry forward | 2–12, 29, 46, 53–55, 57 |
| **4. Goals** | `goal_changes`, `goal_milestones`; list, form, detail, edit, actions, goal tasks | 13–18, 47, 51, 56, 58–62 |
| **5. Goals in a day** | Select and deselect, Mark today, progress, celebration, planned tasks when closing a goal | 19–28, 30–35, 48–50, 63–72 |
| **6. Calendar and Stats** | Month and year views, day panel, Stats | 36–45 |
| **7. Account** | Settings, export, account deletion, daily job, backup, manifest and install | 52, 74 |
| **8. Launch** | Separate test database (section 13), security headers, rate limit, accessibility, performance, restore test, privacy and terms | All of 1–74, including 73 |
| **9. Past days** | Add many past dates to a goal | 75–77 |

Real users are invited only after step 8. Step 9 may follow launch.

**Definition of done for each slice**

- `npm run check` passes in CI.
- Its specification tests are automated or, for visual ones, checked by hand.
- Loading, empty and error states exist.
- It works at 360 px, by keyboard and with a screen reader.
