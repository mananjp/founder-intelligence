# Coverage Ratchet & Non-Drop Guard

**Owner:** Platform / DevOps (Sprint 2 Task #9)
**Policy:** Upward-only. Coverage thresholds may be raised, never lowered.

## What it does

Every PR runs two gates:

1. **Per-package threshold gate** — each workspace enforces its own coverage
   floor through its test runner (`vitest ... --coverage` for Node packages,
   `pytest --cov-fail-under` for the Python AI service). A PR whose coverage
   falls below the floor fails `pnpm test`.
2. **Ratchet / non-drop guard** — [`scripts/check-coverage-ratchet.mjs`](../../scripts/check-coverage-ratchet.mjs)
   runs in CI after the test step (`if: always()`) and:
   - **Upward-only audit:** reads the threshold declared in each config file and
     fails if any has been lowered below the Sprint 2 floor. This prevents a PR
     from "fixing" red CI by dropping the bar.
   - **Non-drop check:** reads each package's `coverage-summary.json` and fails
     if measured coverage is below the floor.

## Floors — current (Wk1) and the Wk3 target

The **Wk1** deliverable (this PR) installs the guard and locks the floors at the
**current Sprint 1 baseline** — it does not raise any bar, so CI behaviour is
unchanged. The **Wk3** "raise" PR bumps the starred values to the DoD targets.

| Package            | statements | branches | functions | lines | Note                  |
| ------------------ | ---------- | -------- | --------- | ----- | --------------------- |
| `apps/api`         | 80         | 70       | 80        | 80    | DoD: API ≥ 80% stmts/lines |
| `apps/web`         | 20         | 50       | 35        | 20    | DoD: +10 pts          |
| `packages/scoring` | 85         | 85       | 85        | 85    | already met (100%)    |
| `apps/ai`          | 85 (`--cov-fail-under`) | — | — | — | already met        |

> DoD target per Sprint 2 plan: **API ≥ 80% statements/lines, Web +10 pts, AI/Scoring ≥ 85%.**

## Current state (Sprint 2, Wk3 — raise applied)

All packages clear their raised Sprint 2 DoD floors (`apps/api` ~90.6% statements/lines, ~70.9% branches, ~90.3% functions; `apps/web` ~39.7% statements/lines, ~59.6% branches, ~39.2% functions; `packages/scoring` 100%; `apps/ai` ≥ 85%).

## How to run locally

```bash
pnpm test                       # generates coverage-summary.json per package
node scripts/check-coverage-ratchet.mjs   # or: pnpm check:coverage
```

## Raising a floor

1. Confirm the new measured coverage is at or above the proposed floor.
2. Raise the number in the package's config **and** in the matching entry of
   `scripts/check-coverage-ratchet.mjs`.
3. Never lower a floor — the upward-only audit will fail the PR.
