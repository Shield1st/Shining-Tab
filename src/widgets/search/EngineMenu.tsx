import { Check } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  SEARCH_ENGINE_OPTIONS,
  isValidCustomSearchTemplate,
  type SearchEngineId,
} from '../../utils/searchEngine';
import { openSettingsTab } from '../../components/settings/navigation';
import {
  Z_INDEX,
  markEscapeEventHandled,
  useOverlayEscape,
} from '../../utils/overlayGuard';
import { SearchEngineIcon } from './engineIcons';

interface EngineMenuProps {
  id?: string;
  menuRef?: RefObject<HTMLDivElement | null>;
  onSelect: (engine: SearchEngineId) => void;
  onClose: (restoreFocus?: boolean) => void;
}

/** DESIGN §10.5 engine dropdown, positioned by the caller. */
export function EngineMenu({ id, menuRef, onSelect, onClose }: EngineMenuProps) {
  const general = useLayoutStore((state) => state.general);
  const customReady = isValidCustomSearchTemplate(general.customSearchTemplate);

  useOverlayEscape('search-engine-menu', true, () => {
    onClose(true);
  });

  const initialIndex = Math.max(
    0,
    SEARCH_ENGINE_OPTIONS.findIndex((option) => option.id === general.searchEngine),
  );
  const [focusedIndex, setFocusedIndex] = useState(initialIndex);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    itemRefs.current[initialIndex]?.focus();
  }, [initialIndex]);

  const moveFocus = (nextIndex: number) => {
    setFocusedIndex(nextIndex);
    itemRefs.current[nextIndex]?.focus();
  };

  const activateOption = (optionId: SearchEngineId) => {
    const needsSettings = optionId === 'custom' && !customReady;
    if (needsSettings) {
      onClose(false);
      openSettingsTab('search');
      return;
    }
    onSelect(optionId);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = SEARCH_ENGINE_OPTIONS.length;
    if (count === 0) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveFocus((focusedIndex + 1) % count);
        return;
      case 'ArrowUp':
        event.preventDefault();
        moveFocus((focusedIndex - 1 + count) % count);
        return;
      case 'Home':
        event.preventDefault();
        moveFocus(0);
        return;
      case 'End':
        event.preventDefault();
        moveFocus(count - 1);
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        activateOption(SEARCH_ENGINE_OPTIONS[focusedIndex].id);
        return;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        markEscapeEventHandled(event.nativeEvent);
        onClose(true);
        return;
      default:
        return;
    }
  };

  return (
    <div
      ref={menuRef}
      id={id}
      role="menu"
      aria-label="搜索引擎"
      data-testid="search-engine-menu"
      data-overlay-layer="search-engine-menu"
      onKeyDown={handleKeyDown}
      style={{ zIndex: Z_INDEX.popover }}
      className="absolute left-0 top-full mt-2 w-56 overflow-hidden rounded-2xl border border-white/60 bg-white/85 p-1.5 shadow-[0_16px_24px_-12px_rgba(0,0,0,0.32)] backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/80"
    >
      {SEARCH_ENGINE_OPTIONS.map((option, index) => {
        const needsSettings = option.id === 'custom' && !customReady;
        const isSelected = !needsSettings && general.searchEngine === option.id;
        return (
          <button
            key={option.id}
            ref={(element) => {
              itemRefs.current[index] = element;
            }}
            type="button"
            role="menuitemradio"
            aria-checked={isSelected}
            tabIndex={index === focusedIndex ? 0 : -1}
            data-testid={`search-engine-option-${option.id}`}
            onFocus={() => setFocusedIndex(index)}
            onMouseEnter={() => setFocusedIndex(index)}
            onClick={() => activateOption(option.id)}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-zinc-800 outline-none transition-colors hover:bg-black/5 focus:bg-black/[0.08] dark:text-zinc-100 dark:hover:bg-white/10 dark:focus:bg-white/15"
          >
            <SearchEngineIcon engine={option.id} size={18} />
            <span className="flex-1">{option.label}</span>
            {needsSettings ? (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">去设置</span>
            ) : isSelected ? (
              <Check size={15} />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
