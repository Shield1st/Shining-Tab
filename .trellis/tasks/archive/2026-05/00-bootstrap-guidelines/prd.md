# Bootstrap Guidelines Spec Backfill

## Goal

Use Trellis to bring the project's current reality into `.trellis/spec/frontend/`, with existing source code, `docs/` documents, and git history as evidence. The outcome is not a perfect future-state architecture document; it is an executable, repo-aligned spec baseline that future `trellis-implement` and `trellis-check` runs can rely on.

## What I already know

- The repo already contains an active bootstrap task: `.trellis/tasks/00-bootstrap-guidelines`.
- Existing product / architecture context lives in `docs/PRD.md`, `docs/ROADMAP.md`, and `docs/TECH_SPEC.md`.
- Existing AI/runtime conventions are documented in `AGENTS.md`.
- The current spec directory has partially filled frontend specs; `hook-guidelines.md` and `state-management.md` now contain initial project-specific content, while other files still contain placeholders.
- The frontend stack in actual code is React 19 + TypeScript + Vite 7 + Zustand + Tailwind CSS 4 + Framer Motion + react-grid-layout.
- The repo has real implementation evidence under `src/components/`, `src/widgets/`, `src/layout/`, `src/store/`, `src/utils/`, and `src/background.ts`.

## Assumptions (temporary)

- Current source code is the primary source of truth when docs and implementation differ.
- Existing `docs/` files may include some historical or aspirational content and must be filtered through actual repo state before entering spec.
- This task should capture stable conventions and executable contracts, not every unfinished idea on the roadmap.

## Open Questions

- None blocking. The user has already confirmed the desired direction: manage spec backfill as a Trellis task and use docs + git as evidence.

## Requirements (evolving)

- Populate the frontend spec files with project-specific rules taken from real code.
- Reconcile `docs/` descriptions with current implementation before writing spec.
- Use git history to infer stable patterns that have survived multiple commits.
- Prefer concrete signatures, state shapes, component patterns, file placement rules, and validation / error behavior over abstract principles.
- Document current reality even when the project still has tech debt or partial implementation.
- Keep Trellis task artifacts up to date: `prd.md`, `research/`, `implement.jsonl`, `check.jsonl`.

## Acceptance Criteria (evolving)

- [x] All frontend spec files are project-specific and no longer contain placeholder text.
- [x] Each updated spec file contains concrete examples or file references from the repo.
- [x] Docs-derived statements copied into spec are checked against actual code.
- [x] Research notes exist under `research/` capturing docs / git / codebase findings.
- [x] Task context manifests exist and validate for later Trellis runs.

## Definition of Done (team quality bar)

- Spec updates reflect current repository reality
- Placeholders removed from targeted spec files
- Task artifacts saved under `.trellis/tasks/00-bootstrap-guidelines/`
- Validation checks run for Trellis task context and changed docs summarized

## Out of Scope (explicit)

- Implementing roadmap features that do not exist yet
- Refactoring application code only to make the spec look cleaner
- Rewriting historical docs in `docs/` beyond what is needed to extract conventions

## Research References

- `research/repo-baseline.md` — docs, git history, and codebase findings used to backfill spec

## Technical Notes

- Primary source of truth order: runtime code > manifest / config > task/runtime instructions > historical docs
- Important evidence files include `src/store/layoutStore.ts`, `src/layout/GridWrapper.tsx`, `src/components/WidgetContainer.tsx`, `src/components/SettingsPanel.tsx`, `src/widgets/*`, `src/utils/storage.ts`, and `public/manifest.json`

## Verification Notes

- `python3 ./.trellis/scripts/task.py validate .trellis/tasks/00-bootstrap-guidelines` ✅ passed
- `npm run lint` ❌ reports pre-existing repo code issues in `src/**`; no spec-file lint errors were introduced by this task
- `npm run build` ✅ passed after refreshing local dependencies with `npm install`
- Root cause of the earlier build failure: the checked-in working tree was using a mixed-OS `node_modules` state under WSL (`node_modules/@rollup` only had Win32 Rollup binaries at first, while the current runtime is Linux x64)
