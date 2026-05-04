# Hook Guidelines

> How hooks are used in this project.

---

## Overview

This codebase mainly uses React built-in hooks plus Zustand store hooks.

Preferred split:

- `useLayoutStore()` for shared application state
- `useState()` for local drafts and transient UI state
- `useEffect()` for browser / DOM subscriptions, extension bridges, and async side effects
- `useMemo()` only for derived values that are rebuilt from layout arrays or large objects

Do not start side effects during render.

---

## Custom Hook Patterns

There are no project-specific shared hooks yet. Before adding one:

1. confirm the logic is reused by at least two components
2. keep browser / extension side effects out of render
3. prefer store selectors / actions when the shared concern is state ownership, not DOM wiring

If the logic is component-local, keep it in the component.

---

## Data Fetching

Two locations are allowed:

1. store actions for persisted or cache-like remote data
2. component effects / event handlers for view-local work

Examples:

- `fetchBingWallpaper()` and `cacheUnsplashImage()` belong in the store
- `fetchMetadata()` in `AddShortcutModal` belongs in the component
- hydration checks against `chrome.storage.local` belong in `useEffect()`

Never fetch during render.

---

## Convention: Event Listener Effects Must Reuse the Same Function Reference

When an effect subscribes to DOM or window events, `addEventListener()` and `removeEventListener()` must receive the same handler reference.

Required pattern:

```ts
useEffect(() => {
  const handleScroll = () => setVisible(false);

  document.addEventListener('scroll', handleScroll);

  return () => {
    document.removeEventListener('scroll', handleScroll);
  };
}, []);
```

Wrong:

```ts
document.addEventListener('scroll', () => setVisible(false));

return () => {
  document.removeEventListener('scroll', () => setVisible(false));
};
```

Why:

- the inline arrow in cleanup is a different function object
- the original listener stays attached
- repeated mount / unmount cycles create duplicated handlers

This is especially important for global menu behavior, wheel navigation, and document-level click handling.

### Timer Cleanup Follows the Same Rule

If an effect creates timers, clear them in cleanup.

```ts
return () => {
  window.removeEventListener('wheel', handleWheel);
  if (scrollTimeout) clearTimeout(scrollTimeout);
};
```

### Verification Points

- Reopening or remounting a menu does not create duplicate global listeners.
- Scroll / wheel handlers stop after unmount.
- No stale listener continues mutating state after the component is removed.

---

## Naming Conventions

- hook-created handlers use `handleX`
- effect comments should describe the external system being bridged
- destructure only the store fields the component actually uses

---

## Common Mistakes

- inline lambdas in `addEventListener()` / `removeEventListener()`
- missing timer cleanup in effects
- starting async work in render instead of an effect or event handler
- moving one-field form drafts into global store without a cross-component need
