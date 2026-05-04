# Fix Existing ESLint Baseline Issues

## Goal

Clean up the repo's current ESLint errors so `npm run lint` passes, without intentionally changing product behavior.

## What I already know

- The repo now builds successfully in the current environment after refreshing dependencies with `npm install`.
- `npm run lint` currently fails with 22 errors across existing source files.
- The errors are concentrated in type looseness (`any`), unused variables, empty catch blocks, `prefer-const`, and React hook rules about synchronous state updates inside effects.
- Several files already have uncommitted local edits in the working tree, so lint cleanup must preserve current behavior and avoid overwriting unrelated changes.

## Assumptions (temporary)

- Fixes should be behavior-preserving and as local as possible.
- Existing app behavior is more important than eliminating every abstraction smell in one pass.
- If a lint rule forces a behavior-adjacent refactor, prefer the smallest safe rewrite that keeps semantics intact.

## Open Questions

- None blocking.

## Requirements

- Make `npm run lint` pass.
- Do not intentionally change user-visible behavior.
- Keep fixes narrow and local to the reported lint errors.
- Preserve current Trellis spec conventions for hooks, type-safety, components, and state management.

## Acceptance Criteria

- [x] `npm run lint` passes
- [x] `npm run build` still passes
- [x] No intentional product behavior changes introduced

## Out of Scope

- New features
- Large refactors unrelated to lint findings
- Converting the whole repo to a new architecture style

## Technical Notes

- This task depends on the frontend specs filled during bootstrap.
- This task should be treated as legacy baseline cleanup, not a feature task.

## Verification Notes

- `npm run lint` ✅ passed
- `npm run build` ✅ passed
- `python3 ./.trellis/scripts/task.py validate .trellis/tasks/05-05-lint-baseline-cleanup` ✅ passed
- Fixes were kept local to the reported lint findings: unused catch variables, explicit `any` removal, effect-derived state cleanup, and minor type narrowing.
