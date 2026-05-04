# Type Safety

> Type safety patterns in this project.

---

## Overview

This repo uses TypeScript with `strict: true` in `tsconfig.app.json`.

Current reality is a mix of:

- solid structural typing for core app models
- colocated prop / data interfaces inside owning files
- some remaining `any` debt around dynamic widget data and migration / event boundaries

No runtime validation library is currently installed.

---

## Type Organization

Prefer colocating types with the module that owns the behavior.

Examples:

- `LayoutItem`, `WallpaperConfig`, `WallpaperDefinition`, `GeneralConfig` live in `src/store/layoutStore.ts`
- `UnsplashImage` lives in `src/config/wallpapers.ts`
- `WidgetContainerProps` lives in `src/components/WidgetContainer.tsx`
- `WeatherData` lives in `src/widgets/WeatherWidget.tsx`

Current repo does **not** maintain a shared `src/types/` layer in practice, even though older docs mention one. Do not introduce a generic dumping-ground types file unless several modules truly reuse the same model.

---

## Validation

Runtime validation is currently manual and guard-based.

Patterns already used:

- guard platform APIs before use (`chrome.storage`, `navigator.geolocation`)
- check `res.ok` on fetches
- wrap JSON parsing / storage reads in `try/catch`
- use optional chaining and null checks for persisted data

Examples:

- `src/utils/storage.ts`
- `src/App.tsx` pending shortcut handoff
- `src/widgets/WeatherWidget.tsx`
- `src/components/AddShortcutModal.tsx`

Do not claim Zod/Yup/io-ts conventions in spec; none are present in the repo today.

---

## Common Patterns

### Colocated props interfaces

```ts
interface SearchWidgetProps {
  id?: string;
}
```

### Type-only imports where the file only needs a type

```ts
import type { StateStorage } from 'zustand/middleware';
```

### Literal narrowing for static catalogs

```ts
export const UNSPLASH_CATEGORIES = [
  { id: 'nature', name: '自然' },
  // ...
] as const;
```

### Root non-null assertion is acceptable at bootstrap

The current app uses:

```ts
createRoot(document.getElementById('root')!).render(...)
```

This is acceptable at the application entry because the root element is part of the controlled HTML shell.

### Keep unavoidable loose types localized

Current loose boundaries exist in:

- `LayoutItem.data?: any`
- `editItem(id: string, data: any)`
- some event / migration paths such as `persistedState: any`

Treat these as legacy boundaries to contain, not as a model to spread across new code.

When possible, prefer narrow interfaces near the call site over more `any`.

---

## Forbidden Patterns

- adding new `any` usage when a local interface or union can express the shape
- using `as any` to silence select/input values instead of narrowing to known unions
- moving repo-specific domain types into a shared global bucket without real reuse
- writing spec text that pretends runtime validation exists when it does not

Current debt that should not expand:

- `src/components/SettingsPanel.tsx` uses `e.target.value as any` for `searchEngine`
- several widget/store selectors still rely on `any` for dynamic item data

Preferred direction for future changes:

- keep the existing app compiling under strict TS
- replace `any` at the touched boundary when the shape is now known
- add narrow helper types before adding another assertion

### Persisted preference unions should stay narrow

Search-engine and folder payload state now rely on explicit unions / interfaces instead of free-form strings:

```ts
type SearchEngineId = 'google' | 'bing' | 'baidu' | 'duckduckgo' | 'custom';

interface FolderShortcutItem {
  id: string;
  title?: string;
  url?: string;
  iconUrl?: string;
  base64Icon?: string;
}
```

Rules:

- `GeneralConfig.searchEngine` must stay typed as `SearchEngineId`, not plain `string`
- custom search templates are only valid when they contain `%s` **and** parse as `http/https` URLs
- folder payloads should use `FolderShortcutItem[]` for `data.items` so extraction / dissolve logic stays typed

Good:

```ts
if (isSearchEngineId(value)) {
  setGeneralConfig({ searchEngine: value });
}
```

Bad:

```ts
setGeneralConfig({ searchEngine: event.target.value as string });
```
