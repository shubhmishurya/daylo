---
name: daylo
description: Shows where the Daylo project stands (done, in progress, to do, blockers) and what to do next, or saves the current progress. Use at the start of a session, or when the user asks for the status, what is pending, where we left off, or to continue or save progress.
argument-hint: "[continue | save]"
---

# Daylo progress

The state of the project lives in `Documentation/Progress.md`. Git shows what really happened. Argument given: "$ARGUMENTS"

## No argument: show the status

1. Read `Documentation/Progress.md`.
2. Run `git status -sb`, `git log --oneline -8` and `git branch -vv`.
3. If they disagree, trust git and the files, correct `Progress.md`, and tell the user what differed. Uncommitted changes usually mean the last session was cut off: look at `git diff` and describe them. Never discard them.
4. Reply with a short summary in simple words:
   - **Done**: one line per finished step
   - **In progress**: the task, and what is left of it
   - **To do**: the next three things
   - **Blockers**: what is needed from the user, or "None"
   - **Next**: the one thing to do now, ending with a question asking whether to start it

Do not read the specification or technical design for a summary. Read only the sections a task needs, once work starts.

## `continue`: carry on working

Do the steps above with a two-line summary, then start the "Next" task without asking. Still ask before pushing or merging.

## `save`: record progress now

Update `Progress.md` as described at the top of that file, then say in one line what was saved.
