import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Eraser, X } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutStore, type PageIcon } from '../store/layoutStore';
import { MAX_PAGE_NAME_LENGTH, sanitizePageIcon } from '../store/migrations';
import { Z_INDEX, useOverlayEscape } from '../utils/overlayGuard';
import {
  clampCoordinate,
  computeAnchoredPosition,
  type PopoverPosition,
  type PopoverSize,
  type ViewportSize,
} from '../utils/popoverPosition';
import { WORKSPACE_EMOJI_PRESETS, WORKSPACE_ICON_OPTIONS } from '../utils/workspacePages';
import { WorkspaceIcon } from './WorkspaceIcon';

interface WorkspaceMetaPopoverProps {
  pageIndex: number;
  position: 'bottom' | 'top';
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}

const POPOVER_OFFSET_PX = 12;
const VIEWPORT_PADDING_PX = 12;

export function WorkspaceMetaPopover({
  pageIndex,
  position,
  anchorRef,
  onClose,
}: WorkspaceMetaPopoverProps) {
  const pageMeta = useLayoutStore((state) => state.pageMeta[pageIndex]);
  const updatePageMeta = useLayoutStore((state) => state.updatePageMeta);

  const [draftName, setDraftName] = useState(pageMeta?.name ?? '');
  const [customEmoji, setCustomEmoji] = useState(
    pageMeta?.icon?.type === 'emoji' ? pageMeta.icon.value : '',
  );
  const [coords, setCoords] = useState<PopoverPosition | null>(null);

  const popoverRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const nameInputId = useId();
  const emojiInputId = useId();

  useOverlayEscape('workspace-meta-popover', true, () => {
    if (composingRef.current) return true;
    onClose();
    return true;
  });

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const popoverEl = popoverRef.current;
    if (!popoverEl) return;

    const popoverRect = popoverEl.getBoundingClientRect();
    const popoverSize: PopoverSize = {
      width: popoverRect.width || popoverEl.offsetWidth || 308,
      height: popoverRect.height || popoverEl.offsetHeight || 340,
    };
    const viewport: ViewportSize = {
      width: window.innerWidth,
      height: window.innerHeight,
    };

    const anchorEl = anchorRef?.current;
    if (!anchorEl) {
      const fallbackLeft = clampCoordinate(
        (viewport.width - popoverSize.width) / 2,
        VIEWPORT_PADDING_PX,
        viewport.width - VIEWPORT_PADDING_PX - popoverSize.width,
      );
      const rawFallbackTop =
        position === 'top'
          ? 76
          : viewport.height - 96 - popoverSize.height;
      const fallbackTop = clampCoordinate(
        rawFallbackTop,
        VIEWPORT_PADDING_PX,
        viewport.height - VIEWPORT_PADDING_PX - popoverSize.height,
      );
      const fallback = { top: Math.round(fallbackTop), left: Math.round(fallbackLeft) };
      setCoords((prev) =>
        prev && prev.top === fallback.top && prev.left === fallback.left ? prev : fallback,
      );
      return;
    }

    const anchorRect = anchorEl.getBoundingClientRect();
    const next = computeAnchoredPosition(anchorRect, popoverSize, viewport, {
      placement: position === 'top' ? 'bottom-center' : 'top-center',
      offset: POPOVER_OFFSET_PX,
      viewportPadding: VIEWPORT_PADDING_PX,
    });
    setCoords((prev) =>
      prev && prev.top === next.top && prev.left === next.left ? prev : next,
    );
  }, [anchorRef, position]);

  useLayoutEffect(() => {
    updatePosition();

    const rafId = window.requestAnimationFrame(() => {
      updatePosition();
    });

    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    let resizeObserver: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined' && popoverRef.current) {
      resizeObserver = new ResizeObserver(handleReposition);
      resizeObserver.observe(popoverRef.current);
      if (anchorRef?.current) {
        resizeObserver.observe(anchorRef.current);
      }
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      resizeObserver?.disconnect();
    };
  }, [updatePosition, anchorRef]);

  useEffect(() => {
    nameInputRef.current?.focus();
    nameInputRef.current?.select();
  }, [pageIndex]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      onClose();
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [onClose]);

  const currentIcon = pageMeta?.icon;
  const charCount = Array.from(draftName).length;

  const handleNameChange = (value: string) => {
    const capped = Array.from(value).slice(0, MAX_PAGE_NAME_LENGTH).join('');
    setDraftName(capped);
    updatePageMeta(pageIndex, { name: capped });
  };

  const handleNameKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !composingRef.current) {
      event.preventDefault();
      updatePageMeta(pageIndex, { name: draftName });
      onClose();
    }
  };

  const handleSelectIcon = (icon: PageIcon) => {
    updatePageMeta(pageIndex, { icon });
    if (icon.type === 'emoji') {
      setCustomEmoji(icon.value);
    } else {
      setCustomEmoji('');
    }
  };

  const handleCustomEmojiChange = (value: string) => {
    setCustomEmoji(value);
    const parsed = sanitizePageIcon({ type: 'emoji', value });
    if (parsed) {
      updatePageMeta(pageIndex, { icon: parsed });
    } else if (!value.trim()) {
      updatePageMeta(pageIndex, { icon: null });
    }
  };

  const handleClearIcon = () => {
    setCustomEmoji('');
    updatePageMeta(pageIndex, { icon: null });
  };

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="重命名页面"
      data-testid="workspace-meta-popover"
      data-overlay-layer="workspace-meta-popover"
      className="w-[308px] max-w-[calc(100vw-24px)] rounded-[min(var(--widget-radius),24px)] border border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] p-4 text-zinc-800 shadow-2xl backdrop-blur-[length:var(--glass-blur)] dark:text-zinc-100"
      style={{
        position: 'fixed',
        top: coords?.top ?? -9999,
        left: coords?.left ?? -9999,
        visibility: coords ? 'visible' : 'hidden',
        zIndex: Z_INDEX.workspaceMetaPopover,
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {currentIcon && (
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <WorkspaceIcon icon={currentIcon} size={14} />
            </span>
          )}
          <span>重命名页面</span>
        </div>
        <button
          type="button"
          aria-label="关闭"
          onClick={onClose}
          className="rounded-full p-1 text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X size={15} />
        </button>
      </div>

      {/* Name input */}
      <div className="mb-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <label
            htmlFor={nameInputId}
            className="text-xs font-medium text-zinc-600 dark:text-zinc-300"
          >
            工作区名称
          </label>
          <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
            {charCount}/{MAX_PAGE_NAME_LENGTH}
          </span>
        </div>
        <input
          ref={nameInputRef}
          id={nameInputId}
          type="text"
          data-testid="workspace-name-input"
          value={draftName}
          placeholder={`第 ${pageIndex + 1} 页`}
          maxLength={MAX_PAGE_NAME_LENGTH}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          onChange={(event) => handleNameChange(event.target.value)}
          onKeyDown={handleNameKeyDown}
          className="w-full rounded-xl border border-black/10 bg-white/75 px-3 py-2 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500"
        />
      </div>

      {/* Lucide icon grid */}
      <div className="mb-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">选择图标</span>
          <button
            type="button"
            data-testid="workspace-clear-icon"
            disabled={!currentIcon}
            onClick={handleClearIcon}
            className={clsx(
              'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium transition-colors',
              currentIcon
                ? 'text-zinc-600 hover:bg-black/5 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white'
                : 'cursor-not-allowed text-zinc-400/60 dark:text-zinc-600',
            )}
          >
            <Eraser size={12} />
            <span>清除图标</span>
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {WORKSPACE_ICON_OPTIONS.map((option) => {
            const isSelected =
              currentIcon?.type === 'lucide' && currentIcon.name === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-label={option.label}
                aria-pressed={isSelected}
                title={option.label}
                data-testid={`workspace-icon-lucide-${option.id}`}
                onClick={() => handleSelectIcon({ type: 'lucide', name: option.id })}
                className={clsx(
                  'flex h-8 w-8 items-center justify-center rounded-lg border transition-all active:scale-95',
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm'
                    : 'border-transparent bg-black/[0.04] text-zinc-600 hover:bg-black/[0.08] hover:text-zinc-900 dark:bg-white/[0.07] dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-white',
                )}
              >
                <WorkspaceIcon icon={{ type: 'lucide', name: option.id }} size={15} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Emoji presets + custom input */}
      <div className="mb-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor={emojiInputId}
            className="text-xs font-medium text-zinc-600 dark:text-zinc-300"
          >
            快捷表情
          </label>
          <input
            id={emojiInputId}
            type="text"
            data-testid="workspace-emoji-input"
            value={customEmoji}
            placeholder="自定义 Emoji"
            aria-label="自定义 Emoji"
            onChange={(event) => handleCustomEmojiChange(event.target.value)}
            className="w-24 rounded-lg border border-black/10 bg-white/75 px-2 py-0.5 text-center text-xs text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-[var(--accent)] dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500"
          />
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {WORKSPACE_EMOJI_PRESETS.map((emoji, index) => {
            const isSelected = currentIcon?.type === 'emoji' && currentIcon.value === emoji;
            return (
              <button
                key={emoji}
                type="button"
                aria-label={`选择表情 ${emoji}`}
                aria-pressed={isSelected}
                data-testid={`workspace-icon-emoji-${index}`}
                onClick={() => handleSelectIcon({ type: 'emoji', value: emoji })}
                className={clsx(
                  'flex h-8 items-center justify-center rounded-lg border text-sm transition-all active:scale-95',
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-sm'
                    : 'border-transparent bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/15',
                )}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-all hover:brightness-110 active:scale-95"
        >
          完成
        </button>
      </div>
    </div>,
    document.body,
  );
}
