# Directory Structure

> How frontend code is organized in this project.

---

## Overview

The repo is organized by technical responsibility, not by one-folder-per-feature.

Current reality:

- `components/` holds reusable UI shells, overlays, panels, and shared interaction surfaces
- `widgets/` holds dashboard widgets rendered inside the grid
- `layout/` holds grid orchestration and layout-level rendering glue
- `store/` holds the persisted Zustand source of truth
- `utils/` holds browser-storage helpers and other non-visual support code
- `config/` holds static configuration / catalog data
- `background.ts` is the extension service worker and is intentionally separate from React UI code

---

## Directory Layout

```
src/
├── App.tsx
├── background.ts
├── components/
│   ├── AddShortcutModal.tsx
│   ├── AddWidgetMenu.tsx
│   ├── ContextMenu.tsx
│   ├── DeletePageDialog.tsx
│   ├── PageIndicator.tsx
│   ├── SettingsPanel.tsx
│   └── WidgetContainer.tsx
├── config/
│   └── wallpapers.ts
├── layout/
│   └── GridWrapper.tsx
├── store/
│   └── layoutStore.ts
├── utils/
│   ├── imageStorage.ts
│   └── storage.ts
├── widgets/
│   ├── ClockWidget.tsx
│   ├── SearchWidget.tsx
│   ├── ShortcutWidget.tsx
│   └── WeatherWidget.tsx
└── main.tsx
```

---

## Module Organization

### `components/`

Use for shared shells and overlay-style UI that are not end-user widgets themselves.

Examples:

- `src/components/WidgetContainer.tsx` — common shell, edit-mode controls, pin/delete affordances
- `src/components/SettingsPanel.tsx` — settings surface
- `src/components/ContextMenu.tsx` — shared context-menu behavior

### `widgets/`

Use for dashboard content units that occupy grid cells and are selected by `item.type`.

Examples:

- `src/widgets/ClockWidget.tsx`
- `src/widgets/SearchWidget.tsx`
- `src/widgets/ShortcutWidget.tsx`
- `src/widgets/WeatherWidget.tsx`

When adding a new widget, keep the widget file in `widgets/` and wire the rendering / default sizing / layout behavior through `GridWrapper` and `layoutStore`.

### `layout/`

Use for grid-specific orchestration, page switching, and layout-to-component mapping.

Current example:

- `src/layout/GridWrapper.tsx`

Do not move widget business logic here. `layout/` decides placement/rendering, while widget internals stay in `widgets/`.

### `store/`

Use for shared application state and actions.

Current example:

- `src/store/layoutStore.ts`

This project currently uses one central store file rather than many feature stores.

### `utils/`

Use for non-visual helpers that bridge browser storage or persistence layers.

Examples:

- `src/utils/storage.ts` — Zustand persist adapter for `chrome.storage.local` with `localStorage` fallback
- `src/utils/imageStorage.ts` — IndexedDB helpers for local wallpaper blobs

### `config/`

Use for static data catalogs rather than runtime logic.

Current example:

- `src/config/wallpapers.ts`

### Root app files

- `src/App.tsx` owns top-level orchestration, hydration gating, wallpaper rendering, and global overlay composition
- `src/main.tsx` only bootstraps React
- `src/background.ts` is the Manifest V3 service worker and should stay outside UI folders

---

## Naming Conventions

- React components and widget files use `PascalCase.tsx`
- store / config / utility files use `camelCase.ts` (`layoutStore.ts`, `imageStorage.ts`, `storage.ts`, `wallpapers.ts`)
- exported prop interfaces use `<ComponentName>Props`
- static config interfaces use descriptive domain names (`UnsplashImage`, `WallpaperDefinition`)

Current repo reality does **not** use a shared `src/types/` directory, even though older docs mention one. Prefer colocating types with the owning module unless the same type is reused across multiple files.

Examples of colocated types:

- `WidgetContainerProps` in `src/components/WidgetContainer.tsx`
- `WeatherData` in `src/widgets/WeatherWidget.tsx`
- `LayoutItem`, `WallpaperConfig`, `GeneralConfig` in `src/store/layoutStore.ts`

Avoid creating placeholder directories that are only described in docs but not used by the codebase.

---

## Examples

Good reference files for this structure:

- `src/App.tsx` — top-level composition and app orchestration
- `src/layout/GridWrapper.tsx` — layout orchestration separated from widget internals
- `src/store/layoutStore.ts` — centralized state ownership
- `src/components/WidgetContainer.tsx` — shared widget shell
- `src/widgets/WeatherWidget.tsx` — widget-local async UI plus variant rendering
