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

### Backup / restore contract

Extension storage is bound to the extension ID, and an unpacked extension's ID changes when its folder moves, so user data must stay portable through `src/utils/backup.ts`:

- Decision (user-confirmed, 2026-11-17): do not pin the extension ID with a manifest `key`. Changing the load path in Edge requires removing and re-adding the extension, and uninstall clears its storage anyway, so portability relies on backup export/import.

- Backup format v2 covers the persisted envelope under `shining-layout-storage` (chrome.storage.local) plus `wallpaperLibrary` from the wallpaper engine (`src/wallpaper/engine.ts` `exportForBackup`): every local image as a data URL (its favorite flag lives in its meta) and remote favorites as metadata only (re-downloaded after restore). Downloaded remote wallpapers, provider caches/cursors and the Unsplash rate ledger are not user data and are not backed up. v1 files (`localWallpaper: {type, dataUrl}`) still import.
- Import replaces, not merges: `importFromBackup(lib, { replace: true })` deletes existing local images, unmarks existing favorites and resets current/history/queues before writing the backup.
- When a new field is added to the persist `partialize`, it is included in backups automatically; a field that must not travel across installs has to be stripped explicitly in `createBackup`.
- When data lives outside these two keys (new storage key, new IndexedDB entry), extend `createBackup` / `restoreBackup` in the same change, or that data will not survive a reinstall.
- Restore keeps the backed-up persist `version` so `migrate` upgrades older backups; restore writes storage, flushes the debounced storage adapter (`flushPending`) and then reloads the page instead of mutating the live store.
- The persist `merge` re-runs `migrateLayoutState` on every load, so a partial or hand-edited state is normalized before components read it. Persisted settings: `pages`, `currentPage`, `general`, `wallpaper` (incl. `unsplashKey`), `appearance`, `widgets` (v4, see `src/store/migrations.ts`).

### Local component state

Keep these inside components with `useState()`:

- draft form values in `AddShortcutModal`
- search query text in `SearchWidget`
- menu visibility / position in `ContextMenu`
- animation-only state in `GridWrapper`
- folder rename draft text in `ShortcutFolderPanel`
- shortcut edit-modal icon preview / fetch flags before commit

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

## Scenario: Shortcut folder state and extraction

### 1. Scope / Trigger
- Trigger: shortcut folders span grid widgets, overlay UI, persisted layout state, and drag/drop extraction.

### 2. Signatures
- Store state:

```ts
openFolderId: string | null
draggingFolderShortcut: { folderId: string; shortcutId: string } | null
```

- Store actions:

```ts
mergeItemsIntoFolder(sourceId: string, targetId: string): void
extractShortcutFromFolder(
  folderId: string,
  shortcutId: string,
  desiredPosition?: { x: number; y: number },
): void
```

### 3. Contracts
- Only `shortcut` items may be merged into a folder.
- Merge is allowed only when source and target are on the same persisted page and share the same `pinned` scope.
- Dragging a shortcut onto another shortcut creates a `folder` item with `data.title` + `data.items`.
- Dragging a shortcut onto an existing folder appends to `data.items`.
- Extracting from a folder only commits when the drop lands on empty grid space; dropping over an existing widget must no-op.
- When extraction leaves one shortcut in the folder, the folder auto-dissolves back into a plain `shortcut` item.

### 4. Validation & Error Matrix
- source item missing -> ignore
- target item missing -> ignore
- source item not `shortcut` -> ignore
- source/target page mismatch -> ignore
- pinned scope mismatch -> ignore
- extraction target over existing widget -> ignore
- folder item count after extraction = 1 -> replace folder with shortcut

### 5. Good/Base/Bad Cases
- Good: drag shortcut A onto shortcut B -> create folder with two items
- Base: drag shortcut onto existing folder -> append item and keep folder position
- Bad: drag pinned shortcut onto non-pinned shortcut -> do nothing

### 6. Tests Required
- Merging two shortcuts creates one `folder` item with two stored shortcut entries.
- Extracting onto empty space creates a standalone `shortcut` at the requested or next available position.
- Extracting while the folder would drop to one remaining item dissolves the folder automatically.
- Dropping over an existing `.react-grid-item` does not extract the shortcut.

### 7. Wrong vs Correct
#### Wrong

```ts
// Dragging over any point in <main> extracts immediately.
onDrop={() => extractShortcutFromFolder(folderId, shortcutId, position)}
```

#### Correct

```ts
// Only extract when the pointer is not over an existing grid widget.
if (!isPointOverExistingWidget(clientX, clientY)) {
  extractShortcutFromFolder(folderId, shortcutId, position);
}
```

## Scenario: Shortcut icon mode persistence

### 1. Scope / Trigger
- Trigger: shortcut icons now support automatic favicon resolution, forced letter fallback, and custom uploaded icons across cards, folders, and edit UI.

### 2. Signatures
- Shortcut payload fields:

```ts
data?: {
  title?: string;
  url?: string;
  base64Icon?: string;
  iconMode?: 'auto' | 'letter' | 'custom';
}
```

- Folder payload field:

```ts
items?: FolderShortcutItem[]
```

Each `FolderShortcutItem` must preserve the same icon-related fields needed to rebuild a standalone shortcut.

### 3. Contracts
- `iconMode='auto'` -> try resolved favicon sources; invalid or broken results fall back to letter avatar
- `iconMode='letter'` -> always show the letter avatar even if a favicon exists
- `iconMode='custom'` -> prefer stored `base64Icon`; if missing or invalid, fall back to letter avatar
- merging shortcuts into a folder must preserve each shortcut’s icon-related fields
- extracting shortcuts back out of a folder must preserve the same icon-related fields on the recreated `shortcut` item

### 4. Validation & Error Matrix
- invalid favicon response -> show letter fallback
- edit-modal preview image load failure -> show letter fallback
- `iconMode='custom'` and missing `base64Icon` -> show letter fallback
- missing title + missing url -> show `?` fallback letter

### 5. Good/Base/Bad Cases
- Good: user selects “使用首字母”, saves, and every surface shows the letter avatar
- Base: automatic favicon resolves successfully and shows the same icon in card, folder preview, and modal preview
- Bad: card shows a favicon but folder preview rebuilds a different manual fallback path

### 6. Tests Required
- Editing a shortcut to `iconMode='letter'` persists and survives reload
- Custom uploaded icon persists through merge into folder and extraction back out
- Broken favicon in modal preview does not render a stale broken `<img>`

### 7. Wrong vs Correct
#### Wrong

```ts
// Folder item drops icon metadata during merge.
items: [{ id, title, url }]
```

#### Correct

```ts
items: [{ id, title, url, base64Icon, iconMode }]
```

## Scenario: Folder shortcut context-menu and edit lifecycle

### 1. Scope / Trigger
- Trigger: folder shortcuts now support right-click actions, inline delete, and edit-modal flows while the folder panel stays open.

### 2. Signatures
- Store state:

```ts
contextMenuTarget:
  | { type: 'layout-item'; itemId: string }
  | { type: 'folder-shortcut'; folderId: string; shortcutId: string }
  | null

editingFolderShortcut: { folderId: string; shortcutId: string } | null
```

- Store actions:

```ts
updateFolderShortcut(
  folderId: string,
  shortcutId: string,
  data: Partial<FolderShortcutItem>,
): void

removeShortcutFromFolder(folderId: string, shortcutId: string): void
```

### 3. Contracts
- Right-clicking a top-level widget targets `layout-item`.
- Right-clicking a shortcut inside an open folder targets `folder-shortcut`.
- Editing a folder shortcut updates only that nested shortcut payload and keeps the folder panel open.
- Deleting a folder shortcut follows the same dissolve rules as extraction:
  - remaining count = 0 -> remove folder
  - remaining count = 1 -> dissolve folder into a standalone shortcut
  - remaining count >= 2 -> keep folder and update `data.items`

### 4. Validation & Error Matrix
- folder missing -> ignore
- shortcut missing in folder -> ignore
- deleting target currently shown in context menu -> clear `contextMenuTarget`
- deleting target currently being edited -> clear `editingFolderShortcut`
- deleting target currently being dragged -> clear `draggingFolderShortcut`

### 5. Good/Base/Bad Cases
- Good: right-click folder shortcut -> open menu with open/edit/delete
- Base: choose edit -> modal opens using the nested shortcut data
- Bad: edit nested shortcut by copying it into a fake top-level layout item first

### 6. Tests Required
- Right-clicking a folder shortcut resolves a `folder-shortcut` menu target.
- Saving folder-shortcut edits only mutates that nested item and preserves sibling items.
- Deleting a folder shortcut with one sibling left dissolves the folder into a standalone shortcut.
- Deleting a folder shortcut clears any menu/edit/drag state that points at it.

### 7. Wrong vs Correct
#### Wrong

```ts
setEditingWidgetId(shortcutId);
```

#### Correct

```ts
setEditingFolderShortcut({ folderId, shortcutId });
```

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
