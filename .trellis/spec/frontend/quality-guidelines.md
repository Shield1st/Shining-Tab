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

### Register every external host

The user runs a rule-based proxy in mainland China, so an overseas host only works once it is in their proxy rules. When code starts calling a new external host, add it to the external-domain table in `docs/DEV.md` in the same change. Also tell the user which domains to add. (User-confirmed 2026-11-17.)

### Third-party API usage: Unsplash

- Unsplash runs on the user's own Demo Access Key (50 requests/hour) for personal use. The key is entered in settings and is never written into source, docs or tests.
- Automated tests and E2E scenarios must not call the real `api.unsplash.com`; mock it. Manual live checks stay at 3 requests or fewer per round.
- Attribution is currently plain text (`<author> · Unsplash`), not a link. **Agreed, not implemented:** before any public release, add author/photo-page links with `utm_source=shining_tab&utm_medium=referral` (see `docs/redesign/DESIGN.md` §11.1).

### Reconcile docs against code before codifying behavior

Source-of-truth order for this repo:

1. runtime code
2. manifest / config
3. active Trellis spec
4. historical docs under `docs/`

---

## Testing Requirements

Commands and harness details live in `docs/DEV.md`:

- `npm test`: vitest unit tests, with fake-indexeddb for the wallpaper engine
- `npm run lint`, `npm run build` (`tsc -b` also type-checks the tests)
- `node scripts/e2e/run.mjs all`: Playwright drives the built `dist/` extension. Network is blocked by default and external APIs are served from fixtures.

Behavior-affecting changes run all four. UI changes also need a screenshot review (see component-guidelines, settings drawer spacing).

Manual verification still matters for subjective quality: wallpaper clarity on the user's 4K display, colour and readability, and widget look. The user judges these.

---

## Code Review Checklist

- Does the change match actual repo structure instead of an imagined future architecture?
- Are global listeners / timers cleaned up correctly?
- Did the change add browser APIs that also require manifest or CSP changes?
- Did it preserve existing fallback behavior for extension vs dev environments?
- Did it expand `any` / assertion usage, or keep type debt contained?
- For spec/docs updates: were claims checked against real code before being written down?
- If lint fails, is it caused by the current change or by pre-existing legacy files?
