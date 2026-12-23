# Daylo technical design

Version 1.0 · 23 December 2026 · Status: **draft for your review**

The [product specification](Daylo-Specification-v5.1.docx) says **what** Daylo does. This document says **how** we build it and **why** we chose each part. Nothing has been built yet.

Codes such as G6 or P8 are rules in the specification. "Test 49" is an acceptance test in its section 17.

**If the two documents disagree on technology, this one is right.** The specification still names Python, FastAPI, SQLAlchemy and Alembic. They are replaced by Java, Spring Boot, Spring JDBC and Flyway. Its rules, screens, tables and API stay as they are, plus the small additions in [section 8](#8-api).

## Contents

1. [Decisions](#1-decisions)
2. [The whole system](#2-the-whole-system)
3. [One tap, from start to finish](#3-one-tap-from-start-to-finish)
4. [Repository layout](#4-repository-layout)
5. [Server](#5-server)
6. [Database](#6-database)
7. [App](#7-app)
8. [API](#8-api)
9. [Sign-in and security](#9-sign-in-and-security)
10. [Dates and time zones](#10-dates-and-time-zones)
11. [Repeated taps and two devices](#11-repeated-taps-and-two-devices)
12. [Tests](#12-tests)
13. [Running it on your computer](#13-running-it-on-your-computer)
14. [Going live on free plans](#14-going-live-on-free-plans)
15. [How we work together](#15-how-we-work-together)
16. [Build plan](#16-build-plan)
17. [Questions for you](#17-questions-for-you)
18. [Words used here](#18-words-used-here)

## 1. Decisions

| # | Decision | Why | What we give up |
|---|---|---|---|
| 1 | **Java and Spring Boot** for the server | You know Java and want to learn Spring | Slower to start and heavier to host than TypeScript |
| 2 | **React and TypeScript** for the app | You know the language. One app covers phone and desktop | Types are written on both sides |
| 3 | **One server application**, not microservices | One person can run it and one transaction can cover a whole change | Parts cannot be scaled separately, which Daylo does not need |
| 4 | **Rules in plain Java**, with no Spring or database inside | Quick to test and easy to explain | A little extra code to pass data in and out |
| 5 | **We write the SQL** (Spring JDBC) | You see exactly what runs. Several of our rules depend on precise SQL | More typing than JPA/Hibernate |
| 6 | **Totals are counted, never stored** | Any past day can be edited, so a stored total could go out of date | A small query each time |
| 7 | **Supabase only for Postgres and sign-in** | We never handle passwords. The app does not read tables directly | Tied to its sign-in service |
| 8 | **One repository** for app and server | One pull request can hold a complete feature | Automated checks need two parts |
| 9 | **No offline saving** | Merging offline edits is a project of its own | No saving without internet |

If you disagree with one, say so before we build on it. Changing 1 or 5 later is expensive.

**Left out on purpose:** Redis, Kafka, Kubernetes, GraphQL and microservices. None solves a problem Daylo has. JPA/Hibernate is worth learning once you have written the SQL yourself.

### Versions

These were current on 23 December 2026. We pin exact versions when we create each project.

| Tool | Version | Tool | Version |
|---|---|---|---|
| Java | 25 (long-term support) | Node.js | 26 (long-term support) |
| Spring Boot | 4.2 | React | 19.3 |
| JUnit | 6.1 | TypeScript | 7.1 |
| Flyway | 12.11 | Vite | 8.4 |
| Testcontainers | 2.0 | Tailwind CSS | 4.3 |
| PostgreSQL | same as our Supabase project, 15 or later | TanStack Query | 5 |

Spring Boot chooses versions of JUnit, Flyway, Testcontainers and the Postgres driver that work together. We do not set those ourselves.

## 2. The whole system

```mermaid
flowchart LR
    subgraph Phone["Phone or computer"]
        App["Daylo app<br/>React + TypeScript"]
    end
    Vercel["Vercel<br/>serves the app's files"]
    API["Daylo server<br/>Java + Spring Boot"]
    subgraph Supabase
        Auth["Supabase Auth<br/>email and Google sign-in"]
        DB[("PostgreSQL")]
    end
    Vercel -- "HTML, CSS, JavaScript" --> App
    App -- "1. sign in, get a token" --> Auth
    App -- "2. JSON + token" --> API
    API -- "SQL" --> DB
    API -. "public keys, to check tokens" .-> Auth
```

| Part | Does | Does not |
|---|---|---|
| App | Shows data, sends what the user wants | Decide what counts, or what day it is |
| Server | Applies every rule, checks who owns what | Draw screens, or handle passwords |
| Database | Stores the facts, refuses impossible data | Know what today is |
| Supabase Auth | Passwords, Google, confirmation emails | Know about goals or tasks |

## 3. One tap, from start to finish

This is **Mark today** on Go to the gym. If you can explain this diagram, you understand most of Daylo.

```mermaid
sequenceDiagram
    actor U as User
    participant A as App
    participant C as Controller
    participant S as Service
    participant R as Repository
    participant D as Postgres
    U->>A: Taps Mark today
    A->>A: Shows ✓ Counted at once
    A->>C: PUT /v1/days/2026-12-23/goals/{id}/done<br/>{ "done": true } + token
    C->>C: Token valid? Date and body valid?
    C->>S: setDone(user, date, goal, true)
    Note over S,D: One transaction starts
    S->>R: Lock the profile row, then the goal row
    S->>S: Rules: G1 goal allowed? D4 not in the future?
    S->>R: Add the task if missing, and check it
    R->>D: INSERT … ON CONFLICT … DO UPDATE
    S->>R: Count this day and this goal again
    Note over S,D: Transaction commits
    S-->>A: Day 3 of 5, goal 121 of 250
    A->>A: Replaces its guess with the real numbers
```

**If something goes wrong**

| Problem | What happens |
|---|---|
| No internet | The app puts the button back and says "Couldn't save. Try again." |
| The reply is lost and the app retries | The task is already checked, so nothing changes and the same totals return |
| The goal belongs to someone else | 404. Nothing changes |
| The server fails halfway | The transaction is undone. No half-saved day |

This is the SQL that adds the task or checks an existing one. We ran it on Postgres 16: sending it twice leaves one row, and another user's id changes nothing.

```sql
insert into day_tasks (user_id, local_date, goal_id, goal_task_id, title, sort_order, completed_at)
select g.user_id, :date, g.id, t.id, t.title,
       (select coalesce(max(sort_order), 0) + 1 from day_tasks
        where user_id = :user_id and local_date = :date),
       now()
from goal_tasks t
join goals g on g.id = t.goal_id
where g.user_id = :user_id and g.id = :goal_id and t.id = :goal_task_id
on conflict (goal_task_id, local_date)
  where goal_task_id is not null and deleted_at is null
do update set completed_at = coalesce(day_tasks.completed_at, now())
returning id;
```

- `on conflict` handles "the task is already on this day" in one step, so two taps at the same moment cannot create two tasks.
- `coalesce` keeps the first completion time if it is already done.
- `g.user_id = :user_id` is the ownership check. No match means no row, and the service answers 404.

The full service also sets `first_completed_at` (L5) and checks for a reached target (P10) in the same transaction.

## 4. Repository layout

```text
daylo/
├── Documentation/          specification, designs, this document
├── server/                 Java and Spring Boot
│   ├── pom.xml             Maven: libraries and build
│   ├── Dockerfile
│   └── src/
│       ├── main/java/app/daylo/
│       ├── main/resources/db/migration/     Flyway SQL files
│       └── test/java/app/daylo/
├── web/                    React and TypeScript
│   ├── package.json
│   ├── src/
│   └── e2e/                Playwright journeys
├── .github/workflows/      automated checks
├── compose.yaml            local Postgres
├── .env.example            names of settings, never real values
└── README.md               how to run it
```

We create each folder when we need it, not all at the start.

## 5. Server

### Packages

Code is grouped by **feature**, so everything about goals is in one place.

```text
app.daylo
├── rules/        plain Java: percent, shade, pace, spare days, status
├── profile/      name, time zone, week start, account deletion
├── goals/        goals, goal tasks, actions, change history
├── days/         day tasks, mark, move, copy, carry forward
├── progress/     calendar and stats queries
└── common/       errors, signed-in user, clock, retry keys
```

### Layers inside a feature

| Layer | Example | Allowed to | Not allowed to |
|---|---|---|---|
| Controller | `GoalController` | Read the request, check its shape, choose the status code | Contain rules or SQL |
| Service | `GoalService` | Start the transaction, load data, call rules, save | Know about HTTP |
| Rules | `GoalMath` | Calculate from the values it is given | Use Spring, SQL or the current time |
| Repository | `GoalRepository` | Run SQL and turn rows into Java objects | Decide anything |

Calls go one way: controller → service → rules and repository. When you are unsure where code belongs, ask: "Would this still be true if Daylo were a paper notebook?" If yes, it goes in `rules`.

### What the rules look like

This is rule C3, percentages round down. The others you will write yourself, starting from the tests.

```java
package app.daylo.rules;

import java.util.OptionalInt;

public final class DayMath {
    private DayMath() {}

    /** Empty when nothing was planned: "no plan" is not the same as 0%. */
    public static OptionalInt percent(int done, int planned) {
        if (planned == 0) return OptionalInt.empty();
        if (done == 0) return OptionalInt.of(0);
        return OptionalInt.of(Math.max(1, done * 100 / planned));
    }
}
```

Three things to notice: there is no Spring here, "no plan" has its own value instead of a magic -1, and Java's whole-number division already rounds down.

### Coding rules

- **Records** for data that does not change, such as requests, replies and rows.
- **Constructor injection** only. A class shows what it needs in its constructor, and tests can pass in their own version.
- **`@Transactional` goes on service methods**, never on controllers or repositories.
- **Database rows are never sent to the app directly.** Each reply has its own record, so a new column cannot leak out by accident.
- **No Lombok.** Records cover most of it, and hidden code is harder to learn from.

### Transactions and locks

A transaction means all of a change is saved, or none of it. Anything touching more than one row runs in one.

| Change | Lock first | Reason |
|---|---|---|
| Add tasks to a day | The user's `profiles` row | Two requests cannot both take the last of 100 places |
| Check a task, or delete a goal | The `goals` row | A goal cannot be deleted while its first task is being checked |
| Both | `profiles`, then `goals` | Always the same order, so two requests cannot wait for each other forever |

A lock is `select … for update`. It lasts until the transaction ends and only holds up that one user's changes.

### Errors

The service throws one exception type with a code, such as `goal_not_selectable`. One `@RestControllerAdvice` class turns it into the reply described in specification section 13. Anything unexpected becomes `server_error` for the user, with details only in our log.

## 6. Database

### Tables

```mermaid
erDiagram
    profiles ||--o{ goals : owns
    profiles ||--o{ day_tasks : owns
    profiles ||--o{ request_keys : has
    goals ||--|{ goal_tasks : "is split into"
    goals ||--o{ day_tasks : "is worked on by"
    goals ||--o{ goal_changes : remembers
    goals ||--o{ goal_milestones : reaches
    goal_tasks ||--o{ day_tasks : "is copied to"
    day_tasks |o--o{ day_tasks : "carried forward from"
```

`account_deletions` stands alone on purpose, because it must outlive the profile. The complete SQL is in Appendix A of the specification.

**The idea to remember:** `day_tasks` is the only record of what someone did. Day completion, active days, the calendar and Stats are all questions we ask that table.

### Migrations

A migration is a numbered SQL file. Flyway runs new ones in order and remembers which have run.

```text
V1__profiles_and_day_tasks.sql
V2__goals_and_goal_tasks.sql
V3__request_keys.sql
```

- **Never edit a migration that has reached `main`.** Write a new one.
- Each step of the build plan adds only the tables it needs, so you learn them a few at a time. The end result must match Appendix A.
- Try a migration on a copy of real data before running it live, once there is real data.

### What the database checks for itself

Code can have bugs and two requests can arrive together, so the most important rules are also in the database: one copy of a goal task per day, one carried copy, a target that fits its window, and no link to another user's goal. If our Java is wrong, Postgres refuses.

### Connection

- The server keeps a small pool of open connections (HikariCP, built into Spring Boot). We start with 5.
- Supabase's **direct** address needs IPv6 unless you buy an add-on. If our host only has IPv4, we use the **session pooler** on port 5432 instead. We avoid the transaction pooler on port 6543, because it does not support prepared statements, which the Java driver uses. [[1]](#sources)

## 7. App

### Structure

```text
web/src/
├── api/          one file that calls the server, plus request and reply types
├── features/
│   ├── today/    My Day
│   ├── goals/    list, form, detail, add past days
│   ├── calendar/
│   ├── stats/
│   └── account/  sign-up, sign-in, settings
├── components/   shared parts: Tile, Sheet, Button, Toast
├── lib/          dates and small helpers
└── main.tsx
```

### Where each kind of data lives

| Kind | Example | Kept in |
|---|---|---|
| From the server | Tasks, goals, totals | TanStack Query |
| Part of the address | Which day or month is open | The URL, so Back and sharing work |
| Only on this screen | Is the sheet open? Half-typed text | `useState` |

We do not add Redux. Those three cover everything.

### Making a tap feel instant

This is called an **optimistic update**:

1. Remember what the screen shows now.
2. Change the screen straight away.
3. Send the request.
4. Success: replace our guess with the server's numbers.
5. Failure: go back to step 1 and show a message.

We use it for checking, marking, reordering and removing. Forms wait for the server, because their answers can be "no".

### Rules for the app

- **No business rules here.** The app never calculates days to spare or shades. Two versions of a rule will one day disagree.
- **Dates stay as text** such as `2026-12-23`. `new Date("2026-12-23")` means midnight in UTC, which is still the 22nd in New York.
- **Build at 360 px wide first**, then widen.
- **Real buttons and labels**, so keyboards and screen readers work.
- Colours and sizes from specification section 8 are set once, in the Tailwind theme.

## 8. API

Requests, replies and error codes are in specification section 13. While planning the server I found two things missing:

| New request | Why it is needed |
|---|---|
| `PUT /v1/me` | A person who has just signed up has a login but no profile. The set-up step saves name and time zone here |
| `GET /v1/goals/preview?start=&end=&target=` | The New goal form shows "115 days to spare" while the user types. The rules live on the server, so the form has to ask it. The app waits 300 ms after the last key before asking |

Habits we follow for every request:

| Method | Use | Repeating it |
|---|---|---|
| `GET` | Read | Always safe |
| `PUT` | Make it be this way | Safe: the result is the same |
| `PATCH` | Change only the fields sent | Safe for ticks; text edits carry a `revision` |
| `POST` | Create or copy | Safe only with an `Idempotency-Key` |
| `DELETE` | Remove | Safe: it stays removed |

The request and reply types are written by hand in Java and in TypeScript at first, so you see both sides. If keeping them the same becomes a chore, we can generate one from the other.

## 9. Sign-in and security

```mermaid
sequenceDiagram
    participant A as App
    participant S as Supabase Auth
    participant V as Daylo server
    A->>S: Email and password, or Google
    S-->>A: Access token (short life) + refresh token
    A->>V: Request with "Authorization: Bearer token"
    V->>S: Get public keys (first time, then kept)
    V->>V: Signature, expiry, issuer, audience correct?
    V->>V: User id = the token's "sub"
    V-->>A: Reply
```

A token is a signed note saying "this is user X, until 15:00". Our server checks the signature with Supabase's public key, so it does not have to ask Supabase on every request. [[2]](#sources)

| Danger | Our protection |
|---|---|
| Reading someone else's data | Every query includes the user's id. A test with two accounts covers every endpoint |
| Forged or expired token | Spring Security checks it before our code runs |
| Someone else's website calling our API | Only our own web address is allowed (CORS). We send tokens in a header, not in cookies, so another site cannot use a signed-in user's session |
| Harmful scripts on the page | React shows text as text. A content security policy blocks unknown scripts. This matters because the token is stored in the browser |
| Skipping our server and reading tables through Supabase | Row-level security is on for every table, with no public access |
| Passwords in the repository | It is **public**. Secrets live only in the host's settings and in a local `.env` file that Git ignores |
| SQL injection | Values are always passed as parameters, never joined into the SQL text |

Two values look alike but are very different:

- The Supabase **publishable** key is meant to be in the app. It gives no access to our tables.
- The Supabase **secret** key and the database password can do anything. Only the server has them. If one is ever committed, we replace it at once. Deleting the commit is not enough.

**During early steps there is no sign-in yet.** We use one fixed test user, which works only in the `local` profile and in tests. The server refuses to start with it anywhere else, and nothing goes online before real sign-in works.

## 10. Dates and time zones

Most bugs in an app like this would be about dates, so there are three fixed ideas:

| Idea | Java | Postgres | JSON |
|---|---|---|---|
| **A day** in the user's life | `LocalDate` | `date` | `"2026-12-23"` |
| **A moment** in time | `Instant` | `timestamptz` | `"2026-12-23T09:30:00Z"` |
| **A time zone** | `ZoneId` | `text` | `"Asia/Kolkata"` |

- A task belongs to a **day**. We never convert it, so it cannot move.
- **Today** is worked out in one place: the current moment in the user's saved time zone.
- We inject a `Clock` instead of calling `LocalDate.now()`. Tests can then set it to one second before midnight.

**Example.** At 19:00 UTC on 23 December it is 00:30 on the 24th in Kolkata and 14:00 on the 23rd in New York. The same moment is two different days, so the server must know which user is asking.

## 11. Repeated taps and two devices

| Situation | Solution | Rule |
|---|---|---|
| A tick is sent twice | Send the wanted result (`done: true`), never "switch it" | G6 |
| The reply to "create goal" is lost | The app sends the same `Idempotency-Key` again. The server finds it in `request_keys` and returns the first goal | Test 56 |
| Add all is tapped twice | A unique index on source task and date | D5 |
| Notes on the phone, a tick on the laptop | Only changed fields are sent, so both survive | Test 54 |
| The same notes changed on both | `revision` no longer matches: 409, and the user chooses | Test 55 |
| The target is reached on two devices | Only the request that inserts the milestone row gets `celebrate: true` | P10 |

The retry key is saved **in the same transaction** as the goal. Saving it separately would leave a gap where one exists without the other.

## 12. Tests

| Kind | Tool | Checks | Speed |
|---|---|---|---|
| Rules | JUnit | Every calculation, including edge cases | Milliseconds |
| Server | JUnit, Testcontainers | Request → SQL → reply, on a real Postgres in Docker | Seconds |
| App logic | Vitest | Date helpers, undoing a failed tap | Milliseconds |
| Journeys | Playwright | Specification journeys 6.1 to 6.5 at phone size | Slowest, so few |

- We use real Postgres, not an in-memory database, because our partial indexes and `on conflict` would not behave the same.
- Test names say the rule: `percent_roundsDown_soOnly100IsComplete`.
- Every bug gets a failing test before its fix.
- We do not chase a coverage number. Every rule in section 5 of the specification needs a test.

## 13. Running it on your computer

You need Git, Java 25, Node.js 26, Docker and an editor. Node and Docker can wait until the steps that use them.

Once those parts exist, a normal day looks like this:

```bash
docker compose up -d            # Postgres
cd server && ./mvnw spring-boot:run   # server on http://localhost:8080
cd web && npm run dev           # app on http://localhost:5173
```

On Windows, use `mvnw.cmd` instead of `./mvnw`. The `mvnw` file downloads the right Maven version, so you do not install Maven yourself.

| Setting | Used by | Secret? |
|---|---|---|
| `DATABASE_URL`, `DATABASE_USER` | Server | No, but keep private |
| `DATABASE_PASSWORD` | Server | **Yes** |
| `SUPABASE_URL` | Server and app | No |
| `SUPABASE_SECRET_KEY` | Server, only to delete accounts | **Yes** |
| `ALLOWED_ORIGIN` | Server | No |
| `VITE_API_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | App | No. Everything starting with `VITE_` is visible to users |

## 14. Going live on free plans

### Automated checks

On every pull request, GitHub Actions formats, builds and tests the server and the app. Red means we do not merge. After a merge to `main`, both are deployed.

### Environments

| | Local | Live |
|---|---|---|
| Database | Postgres in Docker | Supabase project "daylo" |
| Sign-in | Supabase project "daylo-dev" | Supabase project "daylo" |
| Data | Made up | Real |

The specification also asks for a staging copy. Supabase's free plan allows two active projects, and these two use them up, so staging waits until we pay for a plan.

### Free limits that change our design

| Limit | Effect on Daylo | What we do |
|---|---|---|
| Free servers sleep. Render's stops after about 15 minutes and needs about a minute to wake [[3]](#sources) | The first visit is slow, and timed jobs inside the server do not run | The app shows "Waking up…" instead of an error. GitHub Actions calls a protected address to run the clean-up jobs. GitHub turns off scheduled runs in a public repository after 60 days without activity, so we check on it |
| Free server memory is about 512 MB [[3]](#sources) | Tight for Java | Limit Java's memory and keep the connection pool small. We measure it before launch |
| Supabase pauses a free project after a week without activity [[4]](#sources) | The site would stop working | The daily clean-up job uses the database, which should count as activity. We confirm that it does |
| No backups on Supabase's free plan [[4]](#sources) | One mistake could lose everything | A daily backup, encrypted and stored somewhere private. **Never in this repository or its Actions files, because it is public** |
| Supabase's built-in email sends about 2 messages an hour, and only to your own team [[5]](#sources) | Real users could not confirm their address | Google sign-in works without it. Email sign-up needs an outside email service first |
| Vercel's free plan is for non-commercial use [[6]](#sources) | Fine for learning and a portfolio | Move to a paid plan before charging anyone |

Limits change and some of these come from comparison sites, so we check each provider's own page before signing up.

**Server host:** not decided. I would try Render first because it is simple. Google Cloud Run is the alternative: more generous, but it needs a billing account, so a mistake could cost money.

### Knowing when it breaks

- A health address that also checks the database, called every few minutes once the host does not sleep.
- Logs with a request id, the path, the result and the time taken. **Never** titles, notes, emails or tokens.
- Error reports from both app and server, with the same restriction.

## 15. How we work together

The aim is that **you can explain every line**. Speed comes second.

### One small piece at a time

1. **Understand.** I explain the problem and the options. You choose and say why.
2. **Test.** We turn the rule into a failing test.
3. **Code.** You write the main logic. I give hints first, and the answer only if you ask.
4. **Set-up code.** I write the repetitive parts, such as configuration, and explain each line.
5. **Review.** We review each other's work.
6. **Explain it back.** You explain it in your own words, then you commit.

### Git

- `main` always works. Each piece gets its own branch, such as `feat/days-to-spare`.
- Pull requests stay small, about 200 lines or fewer where possible, so they can really be read.
- Commit messages say what and why: `Count usable days without dates already done (P6)`.
- You merge.

### A piece is finished when

- [ ] its rule has a test, and all tests pass
- [ ] you can explain it without looking
- [ ] errors and empty cases are handled
- [ ] a query on user data is limited to that user, with a two-account test
- [ ] this document is still true

## 16. Build plan

This changes the order in the specification so that you meet one new idea at a time. Sign-in moves later, and nothing goes online before it.

| Step | We build | New ideas for you | Done when |
|---|---|---|---|
| **0** | Maven project, one test, GitHub Actions | Maven, how a build works, automated checks | A push shows a green tick |
| **1** | All rules in plain Java: percent, shades, usable days, spare days, pace, six months, status | Tests first, `LocalDate`, records, edge cases | All calculations in specification section 11 pass |
| **2** | First endpoint: `GET /v1/goals/preview` | What Spring does, controllers, injection, JSON, validation, errors | It returns 115 days to spare for the gym goal |
| **3** | Personal tasks for any day, with a database | Docker, Flyway, SQL, transactions, Testcontainers, `Clock` | Server side of tests 2–12, 29, 53–55, 57 |
| **4** | My Day on screen | React with a server, TanStack Query, instant taps, Tailwind | You can use it as a daily list on your own computer |
| **5** | Sign-up, sign-in, profile | Tokens, Spring Security, CORS, ownership | Tests 1 and 46, and two accounts cannot see each other's tasks |
| **6** | Goals: create, edit, pause, complete, archive | Longer transactions, retry keys, revisions | Tests 13–18, 47, 51, 56, 58–62 |
| **7** | Goals in a day: **Mark today**, goal progress, celebration | Locks, `on conflict`, two requests at once | Tests 19–28, 30–35, 48–50, 63–72 |
| **8** | Calendar | Grouped SQL, indexes, accessible grids | Tests 36–42 |
| **9** | Stats, settings, export, account deletion | Work that can stop halfway and continue | Tests 43–45, 52, 74 |
| **10** | Going live | Docker images, secrets, backups, monitoring | Tests 1–74 pass, including the full two-account check (73). One backup has been restored |
| **11** | Add past days | A large change that is all or nothing | Tests 75–77 |

From step 5 on, every new endpoint gets its two-account test straight away.

**After step 4 you have something you can open and use.** After step 7, Daylo's main idea works.

## 17. Questions for you

Think about each one before reading my suggestion. In an interview you would be asked why, not what.

| # | Question | My suggestion | Needed by |
|---|---|---|---|
| 1 | Are you happy with Spring Boot, now that you have seen the plan? | Yes | Step 2 |
| 2 | Are your Java basics fresh: records, streams, `Optional`, JUnit? | If not, we go slower in step 1 | Step 1 |
| 3 | Should the package name be `app.daylo`? It normally follows a domain you own | Fine for now. Easy to rename early | Step 0 |
| 4 | Will this repository stay public? | Yes, it helps your portfolio. The rules about secrets above then matter even more | Step 0 |
| 5 | Email sign-up at launch, or Google only? | Google only at first, and email once we have an email service | Step 5 |
| 6 | Render or Google Cloud Run? | Render | Step 10 |

## 18. Words used here

| Word | Meaning |
|---|---|
| **API** | The list of requests the server accepts |
| **CORS** | The browser rule that decides which websites may call our server |
| **Endpoint** | One address and method, such as `GET /v1/goals` |
| **Idempotent** | Doing it twice has the same result as doing it once |
| **Injection** | A class receives what it needs instead of creating it |
| **Migration** | A numbered file that changes the database structure |
| **Optimistic update** | Showing the result before the server confirms it |
| **Pool** | Database connections kept open and shared |
| **Token** | A signed note that proves who the user is |
| **Transaction** | Several changes saved together, or not at all |

## Sources

1. [Supabase: Connect to your database](https://supabase.com/docs/guides/database/connecting-to-postgres)
2. [Supabase: JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys)
3. [Comparison of free backend hosting](https://gregale.dev/articles/free-backend-hosting-tiers-compared) and [free Docker hosting](https://xcloud.host/best-free-docker-hosting/), not the providers' own pages
4. [Supabase: Pricing](https://supabase.com/pricing)
5. [Supabase: Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits) and [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
6. [Vercel: Fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)

Spring Boot's supported Java versions: [compatibility guide](https://stevenpg.com/references/spring-version-compatibility/). Library versions were read from Maven Central, the npm registry and nodejs.org.
