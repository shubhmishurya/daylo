@AGENTS.md

# Daylo

A mobile-first daily planner and goal tracker. `Documentation/` holds the specification (what it does) and the technical design (how it is built; it wins on technical matters).

## Keep progress up to date

A session can end at any moment, so `Documentation/Progress.md` must always be good enough for a new session to carry on. Update it:

- before starting a task: write it under "In progress", with its parts as a checklist
- after each part: tick it off
- when a decision is made, or something blocks the work
- in the same commit as the work it describes

`/daylo` shows the status, `/daylo continue` carries on, and `/daylo save` records progress.

## Working here

- Use Node 26: run `nvm use` first, or put `~/.nvm/versions/node/v26*/bin` first in `PATH`.
- Work on a branch per step, such as `step-1-rules`. Ask before pushing or merging: merging to `main` updates the live site.
- Before a commit, run `npm run check`. If screens changed, also run `npm run build` and `npm run test:e2e`.
- The repository is public. Never write secrets, passwords or personal details in it.
- Explain things to the user in simple words.
