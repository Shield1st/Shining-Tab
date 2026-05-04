# Current ESLint Baseline

## Command

- `npm run lint`

## Current error buckets

- `@typescript-eslint/no-explicit-any`
- `@typescript-eslint/no-unused-vars`
- `react-hooks/set-state-in-effect`
- `no-empty`
- `prefer-const`

## Files currently reported

- `src/App.tsx`
- `src/components/AddShortcutModal.tsx`
- `src/components/ContextMenu.tsx`
- `src/components/SettingsPanel.tsx`
- `src/layout/GridWrapper.tsx`
- `src/store/layoutStore.ts`
- `src/widgets/SearchWidget.tsx`
- `src/widgets/ShortcutWidget.tsx`
- `src/widgets/WeatherWidget.tsx`

## Cleanup strategy

- Remove unused error variables or rename the catch form when the value is ignored.
- Replace easy `any` cases with narrow local types.
- Replace effect-driven derived state with render-time derivation where practical.
- Use minimal edits to preserve behavior.
