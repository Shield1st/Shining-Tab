export const switchClass =
  'h-5 w-9 shrink-0 appearance-none rounded-full bg-zinc-300 transition-colors before:block before:h-4 before:w-4 before:translate-x-0.5 before:translate-y-0.5 before:rounded-full before:bg-white before:transition-transform checked:bg-[var(--accent)] checked:before:translate-x-[1.15rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 dark:bg-zinc-700 dark:focus-visible:ring-offset-zinc-900';

export const inputClass =
  'w-full rounded-[10px] border border-transparent bg-white px-4 py-2.5 text-sm text-zinc-800 outline-none transition-all focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] dark:bg-zinc-800 dark:text-zinc-100';

export const selectClass =
  'rounded-[10px] border-none bg-white/80 px-3 py-1.5 text-sm text-zinc-700 focus:ring-2 focus:ring-[var(--accent)] disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200';

export const smallButtonClass =
  'flex items-center gap-1.5 rounded-[10px] bg-white/80 px-3 py-1.5 text-xs text-zinc-700 hover:bg-white dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/15';

/**
 * DESIGN §7.0: thumbnail frame (wallpaper previews, colour tiles). The border is drawn as an
 * inset ring on an ::after overlay, so it covers child images and never extends past the
 * tile's own box (an outer ring pokes outside the content margin and gets clipped by the scroll area).
 */
export function thumbFrameClass(selected = false): string {
  return selected
    ? 'relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-2 after:ring-inset after:ring-[var(--accent)]'
    : 'relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-black/5 dark:after:ring-white/10';
}
