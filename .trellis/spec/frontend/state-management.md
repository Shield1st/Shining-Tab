# State Management

> How state is managed in this project.

---

## Overview

This project uses a single persisted Zustand store in `src/store/layoutStore.ts` for cross-component UI state and extension-facing state.

The store owns:

- multi-page widget layout
- modal / dialog / context-menu state
- wallpaper mode and remote image caches
- general preferences
- hydration state

Local component state is still preferred for ephemeral UI state such as form inputs, open/closed visuals, animation flags, and temporary coordinates.

---

## State Categories

### Global persisted state

Keep these in `useLayoutStore()`:

- `pages`, `currentPage`
- `wallpaper`, `bingCache`, `unsplashCache`, `unsplashHistory`
- `general`
- shared UI flags such as `isSettingsOpen`, `isAddShortcutOpen`, `contextMenuTargetId`

### Local component state

Keep these inside components with `useState()`:

- draft form values in `AddShortcutModal`
- search query text in `SearchWidget`
- menu visibility / position in `ContextMenu`
- animation-only state in `GridWrapper`

### Derived state

Do not persist data that can be recomputed cheaply. Use selectors / helper actions instead.

Authoritative examples:

```ts
getVisibleLayout(): LayoutItem[]
hasNonPinnedItems(pageIndex: number): boolean
```

`getVisibleLayout()` is the canonical composition rule:

- pinned items come from page `0`
- non-pinned items come from `currentPage`

Components should consume this rule instead of rebuilding page-merging logic ad hoc.

---

## When to Use Global State

Promote state to the store only when at least one of these is true:

1. multiple distant components need it
2. it must survive reload / new-tab reopen
3. it bridges browser-extension APIs and UI
4. it changes layout, wallpaper, or page navigation behavior

Otherwise keep it local.

---

## Convention: Widget Mutation API

Use the smallest existing store action that matches the mutation. Do not add near-duplicate actions for the same nested data shape.

Authoritative signatures:

```ts
editItem(id: string, data: any): void
resizeItem(id: string, w: number, h: number): void
removeItem(id: string): void
```

Rules:

- Use `editItem()` for partial `item.data` changes such as shortcut fields and widget `variant`.
- Use `resizeItem()` only for dimension changes.
- Do not introduce a second helper that only wraps `editItem()` semantics with a different name.

Good:

```ts
editItem(targetItem.i, { variant: variantId });
resizeItem(targetItem.i, w, h);
```

Base:

```ts
editItem(editingWidgetId, {
  title,
  url,
  base64Icon,
});
```

Bad:

```ts
updateItemData(id, { variant: variantId });
```

Why:

- duplicated mutation APIs drift over time
- callers should not guess which action is canonical
- one mutation path is easier to type-check, test, and refactor

### Tests Required

- Editing a shortcut updates `item.data` and preserves `x`, `y`, `w`, `h`, `type`.
- Changing a widget variant updates `data.variant` without deleting unrelated `data` fields.
- A removed duplicate helper has no remaining callers.

---

## Server State / Remote Cache Rules

This project does not use a separate server-state library. Remote data that should survive reloads is cached inside the store.

### Scenario: Bing Wallpaper Cache Population

Authoritative signature:

```ts
fetchBingWallpaper(): Promise<void>
```

Contract:

- if the first cached Bing item already matches today, return early
- reuse an existing cached base64 entry when `startdate` matches
- fetch missing image blobs in parallel with `Promise.all`
- convert successful blobs to base64
- discard per-image failures
- call `set({ bingCache: newCache })` once after the result list is complete

Error behavior:

- image-level failure -> log and continue
- list fetch failure -> log and keep previous cache untouched

Wrong:

```ts
for (const img of images) {
  // sequential fetch + shared mutation
  set({ bingCache: newCache });
}
```

Correct:

```ts
const results = await Promise.all(images.map(fetchOrReuse));
const newCache = results.filter((r): r is BingImageItem => r !== null);
set({ bingCache: newCache });
```

### Tests Required

- Existing cached entries with matching `startdate` are reused without refetching their blob.
- One failed image fetch does not block successful images from entering `bingCache`.
- Store state is committed once with a filtered successful result array.

---

## Common Mistakes

- adding a second action for the same nested mutation shape
- persisting derived data instead of computing it
- calling `set()` repeatedly inside a fetch loop
- re-implementing pinned-item merge rules in components instead of using store selectors
