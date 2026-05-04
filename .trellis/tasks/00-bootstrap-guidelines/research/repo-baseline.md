# Repo Baseline for Bootstrap Guidelines

## Sources inspected

- `docs/PRD.md`
- `docs/ROADMAP.md`
- `docs/TECH_SPEC.md`
- `AGENTS.md`
- `package.json`
- `eslint.config.js`
- `tsconfig.app.json`
- `public/manifest.json`
- `src/store/layoutStore.ts`
- `src/layout/GridWrapper.tsx`
- `src/components/*`
- `src/widgets/*`
- `src/utils/storage.ts`
- `src/utils/imageStorage.ts`
- recent git history (`git log --oneline -12`)

## Stable findings from actual code

### Repo layout

- `src/components/` holds reusable shell / overlay / panel style UI pieces.
- `src/widgets/` holds end-user widgets rendered inside the dashboard grid.
- `src/layout/` currently contains the grid orchestration layer.
- `src/store/` contains the single persisted Zustand store.
- `src/utils/` contains browser-storage helpers.
- `src/config/` contains static config data such as wallpaper definitions.
- `src/background.ts` is the extension service worker and stays outside React UI folders.

### State model

- One Zustand store owns layout, wallpaper, preferences, hydration, and modal state.
- Persist uses a custom storage adapter that prefers `chrome.storage.local` and falls back to `localStorage` in non-extension contexts.
- IndexedDB via `idb-keyval` is used for large local wallpaper blobs.
- Some widget-local data still uses `localStorage` directly, e.g. cached weather.

### Component patterns

- Components are function components with locally declared prop interfaces.
- Shared visual shell behavior is centralized in `WidgetContainer`.
- Styling is Tailwind-first, often composed with `clsx`, and `twMerge` is used when caller overrides must win.
- Motion-heavy overlays and transitions use `framer-motion`.
- Many widgets select their own variant data from the store by locating their `id` across `state.pages`.

### Type-safety reality

- TypeScript strict mode is enabled in `tsconfig.app.json`.
- Interfaces for data structures are often colocated in the owning file.
- There is still active type debt: several `any` uses remain in store and component code, and some event-driven settings casts use `as any`.
- No runtime validation library is present.

### Quality reality

- Lint is available via `npm run lint`.
- The current lint baseline is incomplete: legacy source files still fail ESLint, which suggests lint was not enforced consistently across earlier implementation work.
- No test runner is configured yet.
- The codebase prefers early returns for hidden / loading / error states.
- Browser / document side effects are managed with `useEffect`, and correct cleanup matters because of global listeners.

## Docs-to-code reconciliation notes

- `docs/TECH_SPEC.md` still mentions some planned patterns like `React.memo`, `React.lazy`, and debounce work that are not broadly present in the codebase; these should not be promoted into spec as established conventions.
- `docs/ROADMAP.md` and `docs/PRD.md` are useful for domain vocabulary and intended feature set, but spec must only absorb the implemented or clearly stable subset.
- Git history shows the current architecture formed incrementally around the same core slices: `App.tsx`, `layoutStore.ts`, widgets, settings/context menu, and layout orchestration.
- The repo can appear “historically buildable” while still failing in the current shell if `node_modules` was installed on a different OS. In this session, `node_modules/@rollup` initially only contained Win32 optional packages; running under Linux x64 in WSL required `npm install` to add the Linux Rollup binary before `npm run build` passed.

## Implications for spec backfill

- Document current file placement rules around `components/`, `widgets/`, `layout/`, `store/`, `utils/`, `config/`, and `background.ts`.
- Document current component conventions using real examples instead of idealized architecture.
- Document current type-safety posture honestly: strict TS enabled, but selective `any` debt exists and should not be expanded.
- Document current quality bar as lint + review conventions, while explicitly marking automated tests as not yet established in this repo.
