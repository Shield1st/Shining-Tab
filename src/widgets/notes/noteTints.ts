import type { NoteTint } from '../../store/migrations';

export interface NoteTintOption {
  id: NoteTint;
  label: string;
  swatchClass: string;
  dotClass: string;
  cardOverlayClass: string;
  iconClass: string;
  textareaTintClass: string;
}

/** Five subtle glassmorphism tint presets keeping contrast legible in light and dark themes. */
export const NOTE_TINT_OPTIONS: readonly NoteTintOption[] = [
  {
    id: 'default',
    label: '默认',
    swatchClass: 'bg-zinc-200/90 border-zinc-400/60 dark:bg-zinc-600/80 dark:border-zinc-400/50',
    dotClass: 'bg-zinc-400 dark:bg-zinc-400',
    cardOverlayClass: '',
    iconClass: 'text-amber-500 dark:text-amber-400',
    textareaTintClass: '',
  },
  {
    id: 'amber',
    label: '琥珀',
    swatchClass: 'bg-amber-300 border-amber-500/60 dark:bg-amber-400/85 dark:border-amber-300/60',
    dotClass: 'bg-amber-400 dark:bg-amber-400',
    cardOverlayClass: 'bg-amber-500/[0.08] dark:bg-amber-400/[0.11]',
    iconClass: 'text-amber-600 dark:text-amber-300',
    textareaTintClass: 'bg-amber-50/55 dark:bg-amber-400/[0.08]',
  },
  {
    id: 'mint',
    label: '薄荷',
    swatchClass: 'bg-emerald-300 border-emerald-500/60 dark:bg-emerald-400/85 dark:border-emerald-300/60',
    dotClass: 'bg-emerald-400 dark:bg-emerald-400',
    cardOverlayClass: 'bg-emerald-500/[0.08] dark:bg-emerald-400/[0.11]',
    iconClass: 'text-emerald-600 dark:text-emerald-300',
    textareaTintClass: 'bg-emerald-50/55 dark:bg-emerald-400/[0.08]',
  },
  {
    id: 'sky',
    label: '晴空',
    swatchClass: 'bg-sky-300 border-sky-500/60 dark:bg-sky-400/85 dark:border-sky-300/60',
    dotClass: 'bg-sky-400 dark:bg-sky-400',
    cardOverlayClass: 'bg-sky-500/[0.08] dark:bg-sky-400/[0.11]',
    iconClass: 'text-sky-600 dark:text-sky-300',
    textareaTintClass: 'bg-sky-50/55 dark:bg-sky-400/[0.08]',
  },
  {
    id: 'rose',
    label: '玫瑰',
    swatchClass: 'bg-rose-300 border-rose-500/60 dark:bg-rose-400/85 dark:border-rose-300/60',
    dotClass: 'bg-rose-400 dark:bg-rose-400',
    cardOverlayClass: 'bg-rose-500/[0.08] dark:bg-rose-400/[0.11]',
    iconClass: 'text-rose-600 dark:text-rose-300',
    textareaTintClass: 'bg-rose-50/55 dark:bg-rose-400/[0.08]',
  },
] as const;

const NOTE_TINT_MAP: Record<NoteTint, NoteTintOption> = {
  default: NOTE_TINT_OPTIONS[0],
  amber: NOTE_TINT_OPTIONS[1],
  mint: NOTE_TINT_OPTIONS[2],
  sky: NOTE_TINT_OPTIONS[3],
  rose: NOTE_TINT_OPTIONS[4],
};

export function getNoteTintOption(tint: NoteTint | undefined): NoteTintOption {
  return (tint && NOTE_TINT_MAP[tint]) || NOTE_TINT_MAP.default;
}
