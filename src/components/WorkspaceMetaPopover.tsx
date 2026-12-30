import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import { ChevronLeft, ChevronRight, Eraser, X } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutStore, type PageIcon } from '../store/layoutStore';
import { MAX_PAGE_NAME_LENGTH, sanitizePageIcon } from '../store/migrations';
import { WORKSPACE_EMOJI_PRESETS, WORKSPACE_ICON_OPTIONS } from '../utils/workspacePages';
import { AnchoredPopover } from './AnchoredPopover';
import { WorkspaceIcon } from './WorkspaceIcon';

interface WorkspaceMetaPopoverProps {
  pageIndex: number;
  position: 'bottom' | 'top';
  anchorRef?: RefObject<HTMLElement | null>;
  onPageIndexChange?: (nextIndex: number) => void;
  onClose: () => void;
}

export function WorkspaceMetaPopover({
  pageIndex,
  position,
  anchorRef,
  onPageIndexChange,
  onClose,
}: WorkspaceMetaPopoverProps) {
  const pageMeta = useLayoutStore((state) => state.pageMeta[pageIndex]);
  const totalPages = useLayoutStore((state) => state.pages.length);
  const updatePageMeta = useLayoutStore((state) => state.updatePageMeta);
  const reorderPage = useLayoutStore((state) => state.reorderPage);

  const [draftName, setDraftName] = useState(pageMeta?.name ?? '');
  const [customEmoji, setCustomEmoji] = useState(
    pageMeta?.icon?.type === 'emoji' ? pageMeta.icon.value : '',
  );

  const nameInputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const nameInputId = useId();
  const emojiInputId = useId();

  useEffect(() => {
    nameInputRef.current?.focus();
    nameInputRef.current?.select();
  }, []);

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

  const canMoveLeft = pageIndex > 0;
  const canMoveRight = pageIndex < totalPages - 1;

  const handleMovePage = (delta: -1 | 1) => {
    const targetIndex = pageIndex + delta;
    if (reorderPage(pageIndex, targetIndex)) {
      onPageIndexChange?.(targetIndex);
    }
  };

  return (
    <AnchoredPopover
      open
      anchorRef={anchorRef}
      onClose={onClose}
      onEscape={() => {
        if (composingRef.current) return true;
        onClose();
        return true;
      }}
      layer="workspace-meta-popover"
      placement={position === 'top' ? 'bottom-center' : 'top-center'}
      offset={12}
      role="dialog"
      ariaLabel="重命名页面"
      testId="workspace-meta-popover"
      className="w-[308px] max-w-[calc(100vw-24px)] rounded-[min(var(--widget-radius),24px)] border border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] p-4 text-zinc-800 shadow-2xl backdrop-blur-[length:var(--glass-blur)] dark:text-zinc-100"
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

      {totalPages > 1 && (
        <div className="mb-3.5 flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-black/[0.03] px-3 py-2 dark:border-white/10 dark:bg-white/[0.05]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">页面顺序</span>
            <span className="text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
              {pageIndex + 1} / {totalPages}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="workspace-meta-move-left"
              aria-label="左移页面"
              disabled={!canMoveLeft}
              onClick={() => handleMovePage(-1)}
              className={clsx(
                'inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors',
                canMoveLeft
                  ? 'bg-white/80 text-zinc-700 shadow-sm hover:bg-white hover:text-zinc-900 active:scale-95 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/20 dark:hover:text-white'
                  : 'cursor-not-allowed bg-black/[0.03] text-zinc-400/70 dark:bg-white/[0.04] dark:text-zinc-600',
              )}
            >
              <ChevronLeft size={13} aria-hidden="true" />
              <span>左移</span>
            </button>
            <button
              type="button"
              data-testid="workspace-meta-move-right"
              aria-label="右移页面"
              disabled={!canMoveRight}
              onClick={() => handleMovePage(1)}
              className={clsx(
                'inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors',
                canMoveRight
                  ? 'bg-white/80 text-zinc-700 shadow-sm hover:bg-white hover:text-zinc-900 active:scale-95 dark:bg-white/10 dark:text-zinc-200 dark:hover:bg-white/20 dark:hover:text-white'
                  : 'cursor-not-allowed bg-black/[0.03] text-zinc-400/70 dark:bg-white/[0.04] dark:text-zinc-600',
              )}
            >
              <span>右移</span>
              <ChevronRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-all hover:brightness-110 active:scale-95"
        >
          完成
        </button>
      </div>
    </AnchoredPopover>
  );
}
