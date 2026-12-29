# Progress

Last updated: 29 December 2026

Read this first in a new session, or run `/daylo`. To save progress: move finished work to Done in one line, keep "In progress" as a checklist that someone new could follow, and refresh Next, Blockers and the date. Keep it short. No secrets: this repository is public.

## Now

- **Branch:** `step-1-rules`, not pushed or merged yet
- **In progress:** nothing half-finished
- **Next:** push and merge `step-1-rules` (ask first), then start step 2

## Done

- **Step 0, foundation:** app with four tabs, design colours, import rules, tests, GitHub checks, live on Vercel
- **Step 1, rules:** percent, shade, dates, six months, days to spare, pace, goal status and `canPlan` in `src/rules`, all tested
- **`/daylo` skill:** shows and saves this progress

## To do

Details of each step are in section 15 of the technical design.

- [ ] **Step 2, sign-in:** `profiles` and `account_deletions` tables, Google sign-in, `proxy.ts`, `route()`, `/api/me`, setup screen
- [ ] **Step 3, My Day:** personal tasks: add, edit, check, reorder, move, copy, remove, Undo, carry forward
- [ ] **Step 4, goals:** list, form, detail, edit, actions, goal tasks
- [ ] **Step 5, goals in a day:** choose goals, Mark today, progress, celebration
- [ ] **Step 6, Calendar and Stats**
- [ ] **Step 7, account:** settings, export, delete account, daily job, backup, install
- [ ] **Step 8, launch:** separate test database, security headers, rate limit, accessibility, privacy policy and terms
- [ ] **Step 9, add past days**

Small things to remember:

- [ ] Step 2: link Settings from the round avatar on phones. Only desktop has a link now
- [ ] Step 2: add the database packages, `vercel-build` with migrations, and a PostgreSQL service in CI
- [ ] Step 3: add shadcn/ui, and hide the bottom bar while the keyboard is open
- [ ] Step 6: make the Calendar tab open `/calendar/{month}`
- [ ] Before publishing: trademark check, because the name is close to Daylio

## Blockers

Needed from the user for step 2. None of these go in the chat or the repository:

- [ ] Google sign-in client (Google Cloud), added to the Supabase project `daylo`
- [ ] Supabase address, publishable key and database address in `.env.local` and in Vercel

## Decisions

- Google is the only sign-in method. The address is `/signin`
- One hosted Supabase project, `daylo`: test data until step 8, then real data only
- Real users are invited only after step 8
- Marking a day returns `taskId`, so Undo can remove a task it added

## Facts

- Live site: https://dayloo.vercel.app, updated on every merge to `main`
- GitHub: `shubhmishurya/daylo`. This Mac pushes as `shubhmoth`, a collaborator. The `gh` tool is not installed
- Node 26 is installed through nvm. The Mac's default is still Node 20
