import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Eraser, X } from 'lucide-react';
import clsx from 'clsx';
import { useLayoutStore, type PageIcon } from '../store/layoutStore';
import { MAX_PAGE_NAME_LENGTH, sanitizePageIcon } from '../store/migrations';
import { useOverlayEscape } from '../utils/overlayGuard';
import { WORKSPACE_EMOJI_PRESETS, WORKSPACE_ICON_OPTIONS } from '../utils/workspacePages';
import { WorkspaceIcon } from './WorkspaceIcon';

interface WorkspaceMetaPopoverProps {
  pageIndex: number;
  position: 'bottom' | 'top';
  onClose: () => void;
}

export function WorkspaceMetaPopover({
  pageIndex,
  position,
  onClose,
}: WorkspaceMetaPopoverProps) {
  const pageMeta = useLayoutStore((state) => state.pageMeta[pageIndex]);
  const updatePageMeta = useLayoutStore((state) => state.updatePageMeta);

  const [draftName, setDraftName] = useState(pageMeta?.name ?? '');
  const [customEmoji, setCustomEmoji] = useState(
    pageMeta?.icon?.type === 'emoji' ? pageMeta.icon.value : '',
  );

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

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="重命名页面"
      data-testid="workspace-meta-popover"
      data-overlay-layer="workspace-meta-popover"
      className={clsx(
        'absolute left-1/2 z-[70] w-[308px] -translate-x-1/2 rounded-2xl border border-white/45 bg-white/85 p-4 text-zinc-800 shadow-2xl backdrop-blur-2xl dark:border-white/15 dark:bg-zinc-900/90 dark:text-zinc-100',
        position === 'top' ? 'top-full mt-3' : 'bottom-full mb-3',
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {currentIcon && (
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/20 dark:text-indigo-300">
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
          className="w-full rounded-xl border border-black/10 bg-white/75 px-3 py-2 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500"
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
                    ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 shadow-sm dark:border-indigo-400 dark:bg-indigo-400/25 dark:text-indigo-200'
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
            className="w-24 rounded-lg border border-black/10 bg-white/75 px-2 py-0.5 text-center text-xs text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-indigo-500/60 dark:border-white/15 dark:bg-white/10 dark:text-white dark:placeholder:text-zinc-500"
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
                    ? 'border-indigo-500 bg-indigo-500/15 shadow-sm dark:border-indigo-400 dark:bg-indigo-400/25'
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
          className="rounded-xl bg-indigo-500 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-indigo-400 active:scale-95"
        >
          完成
        </button>
      </div>
    </div>
  );
}
