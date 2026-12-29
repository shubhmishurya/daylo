# Progress

Last updated: 29 December 2026

Read this first in a new session, or run `/daylo`. To save progress: move finished work to Done in one line, keep "In progress" as a checklist that someone new could follow, and refresh Next, Blockers and the date. Keep it short. No secrets: this repository is public.

## Now

- **Branch:** `step-2-sign-in`
- **In progress:** step 2, sign-in
  - [x] Tables, migration, database connection
  - [x] `/api/me`, session checks, proxy, sign-in callback, with tests
  - [x] Sign-in page, setup screen, avatar, sign out
  - [x] Browser test of the whole journey, with a stand-in for Google
  - [x] CI and `vercel-build`
  - [ ] Real Google and Supabase settings, then try it on the live site
- **Next:** the user fills in `.env.local` (see Blockers). Then: check that Supabase signs tokens with asymmetric keys, run `npm run db:migrate`, try sign-in on localhost, add the same settings to Vercel, and only then merge. **Merging before Vercel has the settings breaks the live site**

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

- [ ] Step 3: add a PostgreSQL service in CI for tests of simultaneous requests
- [ ] Grey text on pale sage has too little contrast (4.38, needs 4.5). Use forest text there
- [ ] Step 3: add shadcn/ui, and hide the bottom bar while the keyboard is open
- [ ] Step 6: make the Calendar tab open `/calendar/{month}`
- [ ] Before publishing: trademark check, because the name is close to Daylio

## Blockers

Needed from the user for step 2. None of these go in the chat or the repository:

- [ ] Google sign-in client (Google Cloud), added to the Supabase project `daylo`
- [ ] Redirect addresses in Supabase: `http://localhost:3000/**` and `https://dayloo.vercel.app/auth/callback**`
- [ ] The four values from `.env.example`, in `.env.local` first and in Vercel after that

## Decisions

- Google is the only sign-in method. The address is `/signin`
- One hosted Supabase project, `daylo`: test data until step 8, then real data only
- Real users are invited only after step 8
- Marking a day returns `taskId`, so Undo can remove a task it added

## Facts

- Live site: https://dayloo.vercel.app, updated on every merge to `main`
- GitHub: `shubhmishurya/daylo`. This Mac pushes as `shubhmoth`, a collaborator. The `gh` tool is not installed
- Node 26 is installed through nvm. The Mac's default is still Node 20
