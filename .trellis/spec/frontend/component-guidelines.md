# Component Guidelines

> How components are built in this project.

---

## Overview

This repo uses function components with colocated prop interfaces, Tailwind-first styling, and explicit early-return branches for hidden, loading, and error states.

Two broad component classes exist:

- **shell / overlay components** in `src/components/`
- **grid widgets** in `src/widgets/`

Shared widget chrome is centralized in `WidgetContainer`; widgets focus on their own content and state.

---

## Component Structure

Typical component shape:

1. imports
2. local `Props` / data interfaces
3. store selection and local state
4. handlers / effects
5. early-return branches
6. final render

Real examples:

- `src/widgets/WeatherWidget.tsx` — interfaces, local state, async handlers, early returns, then variant rendering
- `src/components/SettingsPanel.tsx` — store-only UI component with `if (!isSettingsOpen) return null`
- `src/components/WidgetContainer.tsx` — shared shell component using `forwardRef`

Prefer explicit branches over deeply nested JSX.

Good:

```tsx
if (!isSettingsOpen) return null;
```

```tsx
if (loading) {
  return <Loader2 className="w-6 h-6 animate-spin" />;
}
```

Why:

- the current codebase is easier to scan when state branches are split early
- widgets often have multiple UI modes (loading / error / variant / hidden)

---

## Props Conventions

Define prop interfaces locally unless they are truly shared.

Patterns already used:

- widget components often accept `id?: string` and resolve their own store item by scanning `state.pages`
- data-driven widgets accept a narrow `data` object instead of the whole store item
- shell components accept override classes and event handlers when needed

Examples:

```tsx
interface ClockWidgetProps {
  id?: string;
}
```

```tsx
interface ShortcutWidgetProps {
  data?: {
    title?: string;
    url?: string;
    iconUrl?: string;
  };
}
```

```tsx
interface WidgetContainerProps {
  id: string;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  pinned?: boolean;
}
```

Rules:

- keep props small and component-specific
- do not pass the full global store state through props
- prefer `id` + local selector for widgets that need their own variant / persisted state
- prefer optional props only when the component already handles a meaningful fallback state

---

## Styling Patterns

Styling is Tailwind utility-first.

Use:

- plain class strings for fixed styles
- `clsx` for conditional styles
- `twMerge` when caller-supplied classes must override defaults
- `framer-motion` for animated overlays and edit affordances

Examples:

- `src/components/WidgetContainer.tsx` combines `clsx` + `twMerge`
- `src/components/SettingsPanel.tsx` uses `clsx` for selected wallpaper mode buttons
- `src/components/DeletePageDialog.tsx` and `WidgetContainer.tsx` use `AnimatePresence` and `motion.*`

Visual conventions already present across the repo:

- glassmorphism surfaces
- rounded, soft-shadowed shells
- dark/light styling through Tailwind `dark:` variants
- hover feedback via scale / background transitions

When a widget should be visually transparent, the current pattern is to override the shared shell from `GridWrapper` by passing `className` / `contentClassName` into `WidgetContainer`.

## Convention: Shortcut icon rendering must share one primitive

Shortcut icon rendering now has a canonical shared component: `src/components/ShortcutIcon.tsx`.

Use it for:

- shortcut cards
- folder preview cells
- shortcut edit-modal preview
- any drag preview that should match the real rendered icon

Rules:

- Do not re-implement separate `<img onError>` / first-letter fallback logic in each surface.
- Auto icon, letter fallback, and custom uploaded icon must stay visually consistent across all shortcut-related UI.
- If a drag preview needs to mirror the live icon exactly, clone the rendered icon root instead of rebuilding a partial fake.

Good:

```tsx
<ShortcutIcon
  title={title}
  url={url}
  iconMode={iconMode}
  base64Icon={base64Icon}
  sizeClassName="h-12 w-12"
/>
```

Bad:

```tsx
{base64Icon ? <img src={base64Icon} /> : <div>{title[0]}</div>}
```

Why:

- prevents “one place fixed, another place still shows broken image” regressions
- keeps folder preview / modal preview / drag preview aligned with the real shortcut card
- makes icon-mode additions (`auto` / `letter` / `custom`) easier to extend safely

### Convention: Shortcut / folder chrome should share composite primitives

When multiple surfaces need to render the same shortcut-or-folder visual language, extract a shared composite primitive instead of rebuilding the icon + label + shell composition in each widget.

Current canonical shared primitives:

- `src/components/ShortcutGlyph.tsx` for a shortcut’s icon + label stack
- `src/components/FolderPreviewGrid.tsx` for the closed-folder 2x2 preview shell

Use them for:

- desktop shortcut widgets
- folder panel shortcut entries when they should keep the same icon / label language
- closed-folder widgets
- drag / merge previews that should look like the eventual folder state

Rules:

- Keep `ShortcutIcon` as the low-level icon primitive, then build higher-level shortcut/folder shells on top of it.
- If a desktop widget and an overlay panel should feel like the same system, prefer sharing the same composite primitive and override size / density through props.
- Closed-folder previews should reuse the same preview-grid component for desktop state and merge-preview state so overflow, spacing, and badge rules stay aligned.
- Merge-preview geometry anchors must sit on the icon shell itself, not on an icon+label wrapper, so folder-create previews stay centered on the target glyph.

Why:

- prevents desktop shortcut, folder preview, and folder-open panel from drifting into separate visual systems
- makes iOS-style folder refactors safer because layout tweaks land in one place
- reduces regressions where 3+ icons fit in one surface but overflow in another

---

## Accessibility

Accessibility is currently lightweight, not a full design-system standard.

Current baseline patterns worth preserving:

- keep interactive elements as native `button`, `a`, `input`, `select`
- provide `alt` text on rendered images (`ShortcutWidget`)
- provide `title` on small icon-only controls when the intent is not obvious (`WidgetContainer`, `PageIndicator`)
- keep form submission on native `<form onSubmit>`

Current reality to document honestly:

- dialogs / overlays are visually clear but do not yet implement a full focus-trap system
- keyboard-first behavior is partial, not comprehensive

New components should match the existing native-element approach instead of replacing everything with non-semantic `div` click targets.

### Convention: Nested overlays must stack above their parent surface

When an overlay can launch another overlay from inside itself, the child overlay must visually and interactively sit above the parent surface.

Current concrete case:

- folder panel is an overlay surface
- folder shortcut edit modal is a child overlay launched from inside that panel

Rules:

- The child overlay must use a higher stacking layer than the parent.
- The user must be able to interact with the child overlay immediately after opening it.
- Do not rely on “close parent first, then operate child” as a workaround for bad stacking.
- Decorative scrims or gradient masks inside the parent overlay must not introduce visible rectangular artifacts behind icon rows.

Good:

```tsx
<div className="fixed inset-0 z-[220]" role="dialog" aria-modal="true">
```

Bad:

```tsx
<div className="fixed inset-0 z-[100]">
```

Why:

- prevents folder-launched dialogs from opening behind the folder panel
- keeps right-click → edit flows direct and unsurprising
- avoids accidental visual artifacts from extra overlay masks

---

## Common Mistakes

- duplicating widget shell visuals instead of reusing `WidgetContainer`
- mixing grid/layout orchestration into widget internals
- burying loading / error / hidden states inside one large JSX tree
- attaching browser or document side effects during render instead of inside `useEffect`
- passing oversized prop bags when `id` or a narrow data object is enough
