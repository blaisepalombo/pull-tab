# Workflow

The goal: the owner makes taste calls and settles disagreements; agents do everything else.

## The feature loop
1. **Spec:** a short entry for the feature: what it does, acceptance criteria and which D-xx decisions apply. The owner approves it, or writes it in one line and the architect expands it.
2. **Plan:** the `architect` agent produces a plan: files, data changes, API contract, risks, and at least one alternative it rejected and why.
3. **Build:** the main session implements on a feature branch, with tests written alongside.
4. **Review (in parallel):**
   - `staff-reviewer`: correctness, security, tests, API contract, conventions.
   - `design-critic`: screenshots of the running app (Expo web in the browser pane) checked against `design-principles.md`. Only for UI changes.
   - `ux-skeptic`: walks through each flow as a new user and tries the unhappy paths. Only for UI or flow changes.
5. **Fix:** blocking findings are fixed. Disagreements between reviewers go to the owner, with the tradeoff stated in one paragraph.
6. **Record:** any new lasting decision gets a D-xx file.
7. **Merge:** the owner approves.

## Running work in parallel
Once `packages/shared` exists, independent tracks run as separate sessions, each in its own git worktree and branch:
- API (milestone 1)
- Catalog pipeline (milestone 2)
- App shell + design system (milestone 3)

Two sessions never edit the same files at the same time.

## Automatic checks
Once code exists, hooks in `.claude/settings.json` run typecheck, lint and the relevant tests after edits. Reviewers don't spend time on anything a tool can catch.

## Owner checkpoints
- Approve a spec (or write it in one line)
- Pick between options when reviewers disagree
- Approve the merge
- Taste calls: visual direction, app name, the feel of the stamp moment
