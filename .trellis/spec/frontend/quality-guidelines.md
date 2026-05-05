# Quality Guidelines

> Code quality standards for frontend development.

---

## Overview

Current enforced baseline:

- TypeScript strict mode in `tsconfig.app.json`
- ESLint flat config via `eslint.config.js`
- manual review against actual repo patterns

Current repo reality:

- `npm run lint` exists
- no automated test runner is configured yet
- browser-extension behavior, storage fallbacks, and global listener cleanup are high-risk areas and deserve explicit review

## Legacy Baseline Note

This repo appears to have grown feature-first before lint became a regularly enforced quality gate.

That means two things can both be true:

- the project has valid historical build outputs and working features
- `npm run lint` can still fail on older source files

For this project, treat lint as the **current and future** quality gate, not as proof that past work was invalid.

Practical rule:

- new code and touched code should move toward lint-clean
- repo-wide legacy lint debt can be handled in a separate cleanup task rather than blocking spec backfill work

---

## Forbidden Patterns

- Side effects during render
- mismatched `addEventListener()` / `removeEventListener()` handler references
- duplicating store mutation APIs with overlapping semantics
- promoting roadmap-only ideas to “current convention”
- broadening existing `any` usage without a real boundary reason

Examples:

### Don’t: inline cleanup handler that does not match the subscribed function

```ts
document.addEventListener('scroll', () => setVisible(false));

return () => {
  document.removeEventListener('scroll', () => setVisible(false));
};
```

Why it is bad:

- cleanup does not remove the original listener
- remounting can stack duplicate handlers

### Don’t: document planned patterns as if they already exist

`docs/TECH_SPEC.md` mentions `React.memo`, `React.lazy`, and debounce work as plans. They are **not** established repo-wide conventions yet, so spec and reviews must not require them by default.

---

## Required Patterns

### Respect the repo’s real fallbacks and environment guards

Examples:

- `src/utils/storage.ts` guards `chrome.storage.local` and falls back to `localStorage`
- `src/App.tsx` wraps `chrome.storage.local` access in `try/catch`
- `src/widgets/WeatherWidget.tsx` checks `navigator.geolocation` availability

### Prefer early-return state branches

Examples:

- `SettingsPanel`: hidden state
- `WeatherWidget`: initial / loading / error / search branches
- `GridWrapper`: edit-mode gated layout persistence

### Keep extension-facing changes aligned with manifest / storage reality

When adding browser capabilities, review:

- `public/manifest.json` permissions / CSP
- `src/background.ts` for service-worker integration
- storage choice (`chrome.storage.local`, `localStorage`, IndexedDB)

### Reconcile docs against code before codifying behavior

Source-of-truth order for this repo:

1. runtime code
2. manifest / config
3. active Trellis spec
4. historical docs under `docs/`

---

## Testing Requirements

Current reality:

- there is no configured unit/integration test runner yet
- the minimum automated check available today is `npm run lint`

Until a test harness exists:

- run `npm run lint` for code changes
- run `npm run build` for behavior-affecting frontend or manifest changes when practical
- for docs/spec-only tasks, validate Trellis task context files and ensure placeholders are removed from updated specs

Manual verification is still important for:

- new-tab boot
- edit mode / drag behavior
- folder create / merge / extract behavior
- folder open / close animation and overlay behavior
- folder extraction + add-widget placement on at least one narrow breakpoint and one wide breakpoint
- context menu flows
- storage-backed settings
- wallpaper switching
- extension context-menu to new-tab handoff

---

## Code Review Checklist

- Does the change match actual repo structure instead of an imagined future architecture?
- Are global listeners / timers cleaned up correctly?
- Did the change add browser APIs that also require manifest or CSP changes?
- Did it preserve existing fallback behavior for extension vs dev environments?
- Did it expand `any` / assertion usage, or keep type debt contained?
- For spec/docs updates: were claims checked against real code before being written down?
- If lint fails, is it caused by the current change or by pre-existing legacy files?
