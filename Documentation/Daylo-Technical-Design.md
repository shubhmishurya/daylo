# Daylo technical design

Version 2.0 · 23 December 2026 · Status: **draft for your review**

The [product specification](Daylo-Specification-v5.2.docx) says **what** Daylo does. This document says **how** we build it and **why**. Nothing has been built yet.

Codes such as G6 or P8 are rules in the specification. "Test 49" is an acceptance test in its section 17.

**The plan in one line:** one TypeScript project, one deployment, one copy of every rule.

## Contents

1. [Decisions](#1-decisions)
2. [The whole system](#2-the-whole-system)
3. [One tap, from start to finish](#3-one-tap-from-start-to-finish)
4. [Folders](#4-folders)
5. [Rules and types](#5-rules-and-types)
6. [Server code](#6-server-code)
7. [Database](#7-database)
8. [Screens](#8-screens)
9. [Sign-in and security](#9-sign-in-and-security)
10. [Dates and time zones](#10-dates-and-time-zones)
11. [Repeated taps and two devices](#11-repeated-taps-and-two-devices)
12. [Tests](#12-tests)
13. [Running it and going live](#13-running-it-and-going-live)
14. [How we work together](#14-how-we-work-together)
15. [Build plan](#15-build-plan)
16. [Questions for you](#16-questions-for-you)
17. [Words used here](#17-words-used-here)

## 1. Decisions

| # | Decision | Why | What we give up |
|---|---|---|---|
| 1 | **TypeScript everywhere** | One language to learn well, and faster to deliver | Practice with Java and Spring |
| 2 | **Next.js** for screens and server together | One project to run and deploy. No separate server to host, wake up or connect | We follow its way of organising files |
| 3 | **Rules are plain functions**, shared by both sides | The form and the server use the same code, so they cannot disagree | Nothing |
| 4 | **Drizzle** for the database | It looks like SQL, and TypeScript knows every column | A few special constraints are still written in SQL |
| 5 | **Totals are counted, never stored** | Any past day can be edited, so a stored total could go out of date | A small query each time |
| 6 | **Supabase only for Postgres and sign-in** | We never handle passwords | Tied to its sign-in service |
| 7 | **No offline saving** | Merging offline edits is a project of its own | No saving without internet |

### The tools

| Tool | Its job in Daylo | Version |
|---|---|---|
| Next.js and React | Screens, and the server that saves data | 16.5 and 19.3 |
| TypeScript | The language, in strict mode | 5.9 |
| Tailwind CSS and shadcn/ui | Styling, and ready-made parts such as pop-up sheets | 4.3 |
| TanStack Query | Loads data and makes taps feel instant | 5 |
| Zod | Checks everything that comes from outside | 4.6 |
| Drizzle, with the `pg` driver | Talks to Postgres | 0.45 |
| Supabase | Postgres database and sign-in | – |
| Vitest and PGlite | Tests, with a real Postgres inside the test | 5.1 and 0.6 |
| Playwright | Tests complete journeys in a browser | 1.66 |
| Vercel | Hosting | – |
| Node.js | Runs everything | 26 |

I tried the main tools together in a throwaway project on 23 December 2026: type checks, database tests and the production build all passed. TypeScript 5.9 is the version Next.js sets up, although a newer one exists. One thing to know: Next.js also adds old Node types that stop Vitest from installing. `npm i -D @types/node@24` fixes it.

**Left out on purpose:** Docker, Redux, Redis, microservices, GraphQL and a separate API server. None solves a problem Daylo has.

## 2. The whole system

```mermaid
flowchart LR
    subgraph Phone["Phone or computer"]
        UI["Daylo screens<br/>React"]
    end
    subgraph Vercel["Vercel: one Next.js project"]
        API["Server code<br/>/api/…"]
    end
    subgraph Supabase
        Auth["Sign-in<br/>Google, later email"]
        DB[("PostgreSQL")]
    end
    UI -- "tap: JSON" --> API
    API -- "SQL" --> DB
    UI -- "sign in" --> Auth
    API -. "checks who you are" .-> Auth
```

| Part | Does | Does not |
|---|---|---|
| Screens | Show data, send what the user wants | Have the final say |
| Server code | Applies the rules, checks who owns what | Handle passwords |
| Database | Stores the facts, refuses impossible data | Know what today is |

The screens use the shared rules to show an answer **quickly**. The server uses the same rules to **decide**. We never trust a number sent by the browser, because anyone can change it.

## 3. One tap, from start to finish

This is **Mark today** on Go to the gym. If you can explain this diagram, you understand most of Daylo.

```mermaid
sequenceDiagram
    actor U as User
    participant S as Screen
    participant R as Route
    participant F as Service
    participant D as Postgres
    U->>S: Taps Mark today
    S->>S: Shows ✓ Counted at once
    S->>R: PUT /api/days/2026-12-23/goals/{id}/done
    R->>R: Signed in? Body valid?
    R->>F: setDone(userId, date, goalId, true)
    Note over F,D: One transaction starts
    F->>D: Lock the profile, then the goal
    F->>F: Goal allowed (G1)? Not in the future (D4)?
    F->>D: Add the task, or check the existing one
    F->>D: Count this day and this goal again
    Note over F,D: Transaction commits
    F-->>S: Day 3 of 5, goal 121 of 250
    S->>S: Replaces its guess with the real numbers
```

| If this goes wrong | This happens |
|---|---|
| No internet | The button goes back and the app says "Couldn't save. Try again." |
| The reply is lost and the app tries again | The task is already checked, so nothing changes |
| The goal belongs to someone else | 404, and nothing changes |
| The server fails halfway | The transaction is undone. No half-saved day |

The interesting step is "add the task, or check the existing one":

```ts
const [row] = await tx
  .insert(dayTasks)
  .values({ userId, localDate, goalId, goalTaskId, title, sortOrder, completedAt: new Date() })
  .onConflictDoUpdate({
    target: [dayTasks.goalTaskId, dayTasks.localDate],
    targetWhere: sql`goal_task_id is not null and deleted_at is null`,
    set: { completedAt: sql`coalesce(${dayTasks.completedAt}, now())` },
  })
  .returning({ id: dayTasks.id });
```

- **On conflict:** if the task is already on that day, Postgres updates it instead. Two taps at the same moment cannot create two tasks.
- **Coalesce:** if it was already done, the first completion time stays.
- Before this step, the service has loaded the goal **with the user's id**. If nothing came back, it has already answered 404.

I ran this twice in a test: one row, same id.

## 4. Folders

```text
daylo/
├── Documentation/
├── src/
│   ├── app/                 pages and routes (Next.js decides these names)
│   │   ├── (app)/           My Day, Goals, Calendar, Stats, Settings
│   │   ├── sign-in/
│   │   └── api/             one folder for each address
│   ├── features/            the parts of each screen
│   │   ├── today/  goals/  calendar/  stats/
│   ├── components/          shared parts: Tile, Sheet, Button, Toast
│   ├── rules/               plain functions: percent, pace, days to spare
│   ├── shared/              Zod schemas and the types made from them
│   └── server/              database code. Never sent to the browser
│       ├── schema.ts        tables
│       ├── goals.ts  days.ts  progress.ts  profile.ts
│       ├── auth.ts          who is signed in
│       └── errors.ts
├── drizzle/                 database changes, as numbered SQL files
├── tests/                   database and journey tests
├── .env.example             names of settings, never real values
└── package.json
```

**Which folder does my code belong in?**

| Ask | Then |
|---|---|
| Would it still be true if Daylo were a paper notebook? | `rules` |
| Does it touch the database? | `server` |
| Does it describe data that travels between screen and server? | `shared` |
| Can the user see it? | `features` or `components` |

Every file in `server` starts with `import "server-only"`. The build then fails if a screen imports it by accident, so passwords and SQL cannot reach the browser.

That same line also stops our tests from loading the file. The fix is one setting in `vitest.config.ts` that replaces `server-only` with an empty file during tests. I tried it, and it works.

## 5. Rules and types

### A rule

```ts
/** null means nothing was planned, which is not the same as 0%. */
export function percent(done: number, planned: number): number | null {
  if (planned === 0) return null;
  if (done === 0) return 0;
  return Math.max(1, Math.floor((done * 100) / planned));
}
```

No React, no database, no current time. It gets values and returns a value, so its test is one line. You will write the other rules this way.

`number | null` is useful TypeScript: whoever calls this function **must** handle "no plan", or the code does not compile.

### Data from outside

TypeScript checks our code, but it disappears when the app runs. It cannot check what a browser really sends. Zod does that, and gives us the type for free:

```ts
export const setDoneSchema = z.object({
  done: z.boolean(),
  goalTaskId: z.uuid().optional(),
});
export type SetDone = z.infer<typeof setDoneSchema>;
```

The screen uses the type, the server uses the check, and both come from one place.

### TypeScript habits we keep

- **`strict` stays on.** No `any`. If a type is truly unknown, use `unknown` and check it.
- **No `as` to silence an error.** The error is usually right.
- **Fixed choices are unions**, such as `"active" | "paused" | "completed"`, not plain strings.
- **Let TypeScript work it out** inside functions. Write types for what goes in and out.

## 6. Server code

There are three small layers. Each has one job.

| Layer | Where | Job |
|---|---|---|
| Route | `app/api/…/route.ts` | Who is asking? Is the input valid? Call one service function, return JSON |
| Service | `server/*.ts` | Start the transaction, load data, call the rules, save |
| Rule | `rules/*.ts` | Calculate or decide |

A route stays about this short:

```ts
export async function PUT(request: Request, { params }: Props) {
  const userId = await requireUser(request);
  const { date, goalId } = await params;
  const input = setDoneSchema.parse(await request.json());
  return Response.json(await setDone(userId, date, goalId, input));
}
```

A small wrapper catches errors, so each route does not repeat it. Known problems become the codes in specification section 13, such as `goal_not_selectable`. Anything unexpected becomes `server_error` for the user, with details only in our log.

**Why routes and not Server Actions?** Next.js can also call server functions directly from a form. Routes are ordinary HTTP: you can test them, see them in the browser's network tab, and use what you learn in any other job.

### Transactions and locks

A transaction means all of a change is saved, or none of it.

| Change | Lock first | Reason |
|---|---|---|
| Add tasks to a day | The user's `profiles` row | Two requests cannot both take the last of 100 places |
| Check a task, or delete a goal | The `goals` row | A goal cannot be deleted while its first task is being checked |
| Both | `profiles`, then `goals` | Always the same order, so two requests cannot wait for each other forever |

## 7. Database

```mermaid
erDiagram
    profiles ||--o{ goals : owns
    profiles ||--o{ day_tasks : owns
    goals ||--|{ goal_tasks : "is split into"
    goals ||--o{ day_tasks : "is worked on by"
    goals ||--o{ goal_changes : remembers
    goals ||--o{ goal_milestones : reaches
    goal_tasks ||--o{ day_tasks : "is copied to"
    day_tasks |o--o{ day_tasks : "carried forward from"
```

`account_deletions` stands alone on purpose, because it must outlive the profile. The complete SQL is in Appendix A of the specification.

**The idea to remember:** `day_tasks` is the only record of what someone did. Day completion, active days, the calendar and Stats are all questions we ask that table.

### Changing the database

1. Edit `server/schema.ts`.
2. Run `npm run db:generate`. Drizzle writes a numbered SQL file in `drizzle/`.
3. **Read the SQL**, and add by hand the few constraints Drizzle cannot express. They are in Appendix A.
4. Run `npm run db:migrate`.

Never edit a file that has reached `main`. Make a new one. Each step of the build plan adds only the tables it needs.

### What the database checks for itself

Code can have bugs, so the most important rules are also in Postgres: one copy of a goal task per day, one carried copy, a target that fits its window, and no link to another user's goal. If our TypeScript is wrong, Postgres refuses.

### Connection

Each Vercel function opens its own connection, so we go through Supabase's **transaction pooler** (port 6543), which shares a small number of them. It does not support named prepared statements. [[1]](#sources) We use the `pg` driver, which does not use them unless we ask. Migrations use the session pooler on port 5432.

## 8. Screens

### Where each kind of data lives

| Kind | Example | Kept in |
|---|---|---|
| From the server | Tasks, goals, totals | TanStack Query |
| Part of the address | Which day or month is open | The URL, so Back works |
| Only on this screen | Is the sheet open? Half-typed text | `useState` |

### Server and client components

Next.js runs components on the server unless a file starts with `"use client"`. We keep it simple:

- **A page file** reads the address and shows one feature. No `"use client"`.
- **Anything you tap or type in** has `"use client"` and gets data through TanStack Query.

### Making a tap feel instant

This is called an **optimistic update**:

1. Remember what the screen shows now.
2. Change the screen straight away.
3. Send the request.
4. If it works, use the server's numbers.
5. If it fails, put back what we remembered and show a message.

We use it for checking, marking, reordering and removing. Forms wait for the server.

### Habits

- Build at 360 px wide first, then widen.
- Use real buttons and labels, so keyboards and screen readers work.
- Colours and sizes from specification section 8 are set once, in `globals.css`.
- "115 days to spare" on the New goal form comes from the shared rule, so it changes with every key and needs no request.

## 9. Sign-in and security

1. The user signs in with Google through Supabase.
2. Supabase puts a signed session in the browser's cookies.
3. `proxy.ts` renews it before it expires.
4. Every route calls `requireUser`. It checks the signature with Supabase's `getClaims()` and returns the user's id.

On the server we never use `getSession()`. It reads the cookie without checking it. [[2]](#sources)

| Danger | Our protection |
|---|---|
| Reading someone else's data | Every query includes the user's id. A test with two accounts covers every route |
| Another website sending requests as the user | `requireUser` refuses a change whose `Origin` is not our own address |
| Harmful scripts on the page | React shows text as text. A content security policy blocks unknown scripts |
| Skipping our server and reading tables through Supabase | Row-level security is on for every table, with no public access |
| Secrets in the repository | It is **public**. Secrets live only in Vercel and in `.env.local`, which Git ignores |
| SQL injection | Drizzle always passes values as parameters |

Two values look alike but are very different:

- The Supabase **publishable** key is meant to be in the browser. It gives no access to our tables.
- The Supabase **secret** key and the database address can do anything. If one is ever committed, we replace it at once. Deleting the commit is not enough.

Next.js sends every setting that starts with `NEXT_PUBLIC_` to the browser. Never give a secret that name.

## 10. Dates and time zones

Most bugs in an app like this would be about dates, so there are three fixed ideas:

| Idea | TypeScript | Postgres |
|---|---|---|
| **A day** in the user's life | text, `"2026-12-23"` | `date` |
| **A moment** in time | `Date` | `timestamptz` |
| **A time zone** | text, `"Asia/Kolkata"` | `text` |

- A task belongs to a **day**. We never turn a day into a `Date` and back. `new Date("2026-12-23")` means midnight in UTC, which is still the 22nd in New York.
- **Today** comes from one function. The moment is passed in, so a test can set it to one second before midnight:

```ts
export function todayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}
```

- Counting days between two dates is a small helper in `rules/dates.ts`. You will write it.

**Example.** At 19:00 UTC on 23 December it is the 24th in Kolkata and the 23rd in New York. The same moment is two different days, so the server must know who is asking.

## 11. Repeated taps and two devices

| Situation | Solution |
|---|---|
| A tick is sent twice | Send the wanted result (`done: true`), never "switch it" (G6) |
| The reply to "create goal" is lost, and the app tries again | **The app makes the new goal's id itself.** The same id arrives twice, and the second one is ignored (Test 56) |
| Add all is tapped twice | A unique index on source task and date (D5) |
| Notes on the phone, a tick on the laptop | Only changed fields are sent, so both survive (Test 54) |
| The same notes changed on both | `revision` no longer matches: 409, and the user chooses (Test 55) |
| The target is reached on two devices | Only the request that adds the milestone row gets `celebrate: true` (P10) |

An id made with `crypto.randomUUID()` is safe to create in the browser. If someone sends an id that belongs to another user, the server answers 404 and changes nothing. I tested both cases.

## 12. Tests

| Kind | Tool | Checks |
|---|---|---|
| Rules | Vitest | Every calculation, including edge cases |
| Server | Vitest and PGlite | Service functions with real SQL |
| Journeys | Playwright | Specification journeys 6.1 to 6.5 at phone size |

**PGlite is real Postgres that runs inside the test.** There is nothing to install and each test file starts with an empty database. All tables from Appendix A work in it.

Its limit is one connection, so it cannot show two requests arriving together. The few tests about that (such as Test 69) run against the Postgres that GitHub Actions provides.

Every bug gets a failing test before its fix. We do not chase a coverage number, but every rule in section 5 of the specification needs a test.

## 13. Running it and going live

### On your computer

You need Git, Node.js 26 and an editor such as VS Code. After step 0:

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # lint, types and tests
```

### Three places

| | Your computer | Preview | Live |
|---|---|---|---|
| Made by | `npm run dev` | Vercel, for every pull request | Merging to `main` |
| Supabase project | `daylo-dev` | `daylo-dev` | `daylo` |
| Data | Made up | Made up | Real |

A preview is a private link to your change, so you can try it on your phone before merging. GitHub Actions runs `npm run check` on every pull request. Red means we do not merge.

### Settings

| Name | Secret? |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | No |
| `DATABASE_URL`, `MIGRATION_DATABASE_URL` | **Yes** |
| `SUPABASE_SECRET_KEY`, only for deleting accounts | **Yes** |
| `CRON_SECRET`, so only Vercel can start the daily job | **Yes** |

### Free limits that matter

| Limit | What we do |
|---|---|
| Vercel's free plan is for non-commercial use [[3]](#sources) | Fine for learning and a portfolio. Upgrade before charging anyone |
| Free scheduled jobs run once a day [[4]](#sources) | One daily job does all the clean-up. An interrupted account deletion continues the next day. The account is already locked by then |
| Supabase pauses a free project after a week without activity [[5]](#sources) | The daily job uses the live database, which should count. We confirm that it does. `daylo-dev` may pause, and can be restored from the dashboard |
| No backups on Supabase's free plan [[5]](#sources) | A daily backup, encrypted and stored somewhere private. **Never in this repository or its Actions files, because it is public** |
| Supabase's built-in email sends about 2 messages an hour, and only to your own team [[6]](#sources) | Start with Google sign-in, which needs no email. Add email sign-up later with an outside email service |

### Knowing when it breaks

Logs hold a request id, the address, the result and the time taken. **Never** titles, notes, emails or keys. A health address checks the database, and a free uptime service calls it.

## 14. How we work together

You want to deliver fast **and** understand every line. So we save time on setup, never on understanding.

| Part | Who writes it |
|---|---|
| Rules, service functions, important queries | **You.** I give hints first, and the answer only if you ask |
| Project setup, configuration, styling, repeated patterns | **Me.** I explain what each part does and why |
| The first of anything new | **Together**, slowly |
| The second and third of the same thing | **You**, and I review |

For each piece:

1. I explain the problem. You say how you would solve it.
2. We write a failing test from the rule.
3. We write the code and review each other's part.
4. You explain it back, then you merge.

**Git:** `main` always works. Each piece gets a small branch and a pull request, about 200 lines or fewer where possible. Commit messages say what and why, such as `Count usable days without dates already done (P6)`.

**A piece is finished when**

- [ ] its rule has a test, and `npm run check` passes
- [ ] you can explain it without looking
- [ ] errors and empty cases are handled
- [ ] a query on user data is limited to that user, with a two-account test
- [ ] it works on your phone, in the preview

## 15. Build plan

Each step ends with something you can open and try. The site is online from step 0, so going live is never one big scary day.

| Step | We build | TypeScript and other ideas you learn | Done when |
|---|---|---|---|
| **0** | Project, checks, first deployment | How the project fits together, strict mode | A page with the Daylo logo opens on your phone |
| **1** | All rules: percent, shades, usable days, spare days, pace, status, dates | Functions, unions, `null`, tests first | The examples in specification section 11 pass |
| **2** | Google sign-in and profile | Async code, cookies, Zod, Drizzle, first table | Test 1; only signed-in people get in |
| **3** | My Day with personal tasks | Full path from tap to database, TanStack Query, typed errors | Tests 2–12, 29, 46, 53–55, 57. **You can use it daily** |
| **4** | Goals: create, edit, pause, finish, archive | Forms, longer transactions, shared rules on both sides | Tests 13–18, 47, 51, 56, 58–62 |
| **5** | **Mark today**, goals in a day, progress, celebration | Locks, on conflict, two requests at once | Tests 19–28, 30–35, 48–50, 63–72. **Share it with a few friends** |
| **6** | Calendar and Stats | Grouped queries, accessible grids | Tests 36–45 |
| **7** | Settings, export, account deletion, home-screen install, backup | Work that can stop halfway and continue | Tests 52, 74 |
| **8** | Launch check: phones, accessibility, speed, restoring a backup | How to judge "ready" | Tests 1–74 pass, including the full two-account check (73). **Launch** |
| **9** | Add past days | A large change that is all or nothing | Tests 75–77 |

From step 3 on, every new route gets its two-account test straight away.

**Before friends use it in step 5**, the backup from step 7 must already run, and there must be a way to delete an account, even if we do it by hand. Their data is real.

**If you need to launch sooner**, the year calendar and Stats can follow later. Sign-in, privacy, backup and account deletion cannot.

## 16. Questions for you

Think about each one before reading my suggestion. In an interview you would be asked why, not what.

| # | Question | My suggestion | Needed by |
|---|---|---|---|
| 1 | Will this repository stay public? | Yes, it helps your portfolio. The rules about secrets then matter even more | Step 0 |
| 2 | How much React have you used: a little, or real projects? | If a little, I explain more in steps 2 and 3 | Step 0 |
| 3 | Launch with Google sign-in only? | Yes. It avoids paying for or setting up an email service | Step 2 |

## 17. Words used here

| Word | Meaning |
|---|---|
| **Route** | Server code for one address, such as `/api/goals` |
| **Schema** | A description of data: a table in Drizzle, or an input in Zod |
| **Migration** | A numbered file that changes the database structure |
| **Transaction** | Several changes saved together, or not at all |
| **Optimistic update** | Showing the result before the server confirms it |
| **Union** | A type with a fixed list of choices |
| **Pooler** | Shares a few database connections between many functions |
| **Preview** | A private copy of the site for one pull request |

## Sources

1. [Supabase: Disabling prepared statements](https://supabase.com/docs/guides/troubleshooting/disabling-prepared-statements-qL8lEL) and [Drizzle: Connect to Supabase](https://orm.drizzle.team/docs/connect-supabase)
2. [Supabase: Server-side sign-in with Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs) and its [advanced guide](https://supabase.com/docs/guides/auth/server-side/advanced-guide)
3. [Vercel: Fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)
4. [Vercel: Cron usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing)
5. [Supabase: Pricing](https://supabase.com/pricing)
6. [Supabase: Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits) and [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
