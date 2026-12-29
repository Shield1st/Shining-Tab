import { useLayoutStore } from '../store/layoutStore';

/** Variant id of the layout item with `id` (falls back for detached widgets). */
export function useWidgetVariant(id: string | undefined, fallback = 'default'): string {
  return useLayoutStore((state) => {
    if (!id) return fallback;
    for (const page of state.pages) {
      const item = page.find((entry) => entry.i === id);
      if (item) return typeof item.data?.variant === 'string' ? item.data.variant : fallback;
    }
    return fallback;
  });
}
