import { Check, Settings2 } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  BUILTIN_SEARCH_ENGINE_OPTIONS,
  isValidCustomSearchTemplate,
  type BuiltinSearchEngineId,
  type SearchEngineId,
} from '../../utils/searchEngine';
import { openSettingsTab } from '../../components/settings/navigation';
import { AnchoredPopover } from '../../components/AnchoredPopover';
import { markEscapeEventHandled } from '../../utils/overlayGuard';
import { SearchEngineIcon } from './engineIcons';

export interface EngineSelection {
  searchEngine: SearchEngineId;
  activeCustomEngineId: string | null;
}

interface EngineMenuProps {
  id?: string;
  anchorRef?: RefObject<HTMLElement | null>;
  onSelect: (selection: EngineSelection) => void;
  onClose: (restoreFocus?: boolean) => void;
}

type EngineMenuItem =
  | {
      kind: 'builtin';
      key: string;
      engine: BuiltinSearchEngineId;
      label: string;
      testId: string;
    }
  | {
      kind: 'custom';
      key: string;
      customEngineId: string;
      label: string;
      keyword: string;
      testId: string;
    }
  | {
      kind: 'manage';
      key: 'manage';
      label: string;
      testId: string;
    };

/** DESIGN §10.5 engine dropdown, portaled via AnchoredPopover. */
export function EngineMenu({ id, anchorRef, onSelect, onClose }: EngineMenuProps) {
  const general = useLayoutStore((state) => state.general);

  const validCustomEngines = useMemo(
    () =>
      (general.customSearchEngines ?? []).filter((engine) =>
        isValidCustomSearchTemplate(engine.template),
      ),
    [general.customSearchEngines],
  );

  const menuItems = useMemo<EngineMenuItem[]>(() => {
    const items: EngineMenuItem[] = BUILTIN_SEARCH_ENGINE_OPTIONS.map((option) => ({
      kind: 'builtin',
      key: option.id,
      engine: option.id,
      label: option.label,
      testId: `search-engine-option-${option.id}`,
    }));

    for (const customEngine of validCustomEngines) {
      items.push({
        kind: 'custom',
        key: `custom:${customEngine.id}`,
        customEngineId: customEngine.id,
        label: customEngine.name,
        keyword: customEngine.keyword,
        testId: `search-engine-option-custom-${customEngine.id}`,
      });
    }

    items.push({
      kind: 'manage',
      key: 'manage',
      label: '管理引擎',
      testId: 'search-engine-manage',
    });

    return items;
  }, [validCustomEngines]);

  const initialIndex = useMemo(() => {
    const found = menuItems.findIndex((item) => {
      if (item.kind === 'builtin') {
        return general.searchEngine === item.engine;
      }
      if (item.kind === 'custom') {
        return (
          general.searchEngine === 'custom' &&
          general.activeCustomEngineId === item.customEngineId
        );
      }
      return false;
    });
    return Math.max(0, found);
  }, [menuItems, general.searchEngine, general.activeCustomEngineId]);

  const [focusedIndex, setFocusedIndex] = useState(initialIndex);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    itemRefs.current[initialIndex]?.focus();
  }, [initialIndex]);

  const moveFocus = (nextIndex: number) => {
    setFocusedIndex(nextIndex);
    itemRefs.current[nextIndex]?.focus();
  };

  const activateItem = (item: EngineMenuItem) => {
    if (item.kind === 'manage') {
      onClose(false);
      openSettingsTab('search');
      return;
    }
    if (item.kind === 'custom') {
      onSelect({ searchEngine: 'custom', activeCustomEngineId: item.customEngineId });
      return;
    }
    onSelect({ searchEngine: item.engine, activeCustomEngineId: null });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = menuItems.length;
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
        activateItem(menuItems[focusedIndex]);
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

  const firstCustomIndex = BUILTIN_SEARCH_ENGINE_OPTIONS.length;
  const manageIndex = menuItems.length - 1;

  return (
    <AnchoredPopover
      open
      anchorRef={anchorRef}
      onClose={() => onClose(false)}
      onEscape={() => onClose(true)}
      layer="search-engine-menu"
      placement="bottom-start"
      offset={8}
      id={id}
      role="menu"
      ariaLabel="搜索引擎"
      testId="search-engine-menu"
      onKeyDown={handleKeyDown}
      className="w-56 overflow-hidden rounded-2xl border border-white/60 bg-white/85 p-1.5 shadow-[0_16px_24px_-12px_rgba(0,0,0,0.32)] backdrop-blur-xl dark:border-white/10 dark:bg-zinc-900/80"
    >
      {menuItems.map((item, index) => {
        const showCustomDivider = validCustomEngines.length > 0 && index === firstCustomIndex;
        const showManageDivider = index === manageIndex;

        if (item.kind === 'manage') {
          return (
            <div key={item.key}>
              {showManageDivider && (
                <div
                  role="separator"
                  className="my-1 border-t border-black/[0.06] dark:border-white/10"
                />
              )}
              <button
                ref={(element) => {
                  itemRefs.current[index] = element;
                }}
                type="button"
                role="menuitem"
                tabIndex={index === focusedIndex ? 0 : -1}
                data-testid={item.testId}
                onFocus={() => setFocusedIndex(index)}
                onMouseEnter={() => setFocusedIndex(index)}
                onClick={() => activateItem(item)}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-zinc-600 outline-none transition-colors hover:bg-black/5 hover:text-zinc-900 focus:bg-black/[0.08] focus:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white dark:focus:bg-white/15 dark:focus:text-white"
              >
                <Settings2 size={16} className="shrink-0 opacity-80" aria-hidden="true" />
                <span className="flex-1 truncate">{item.label}</span>
              </button>
            </div>
          );
        }

        const isSelected =
          item.kind === 'builtin'
            ? general.searchEngine === item.engine
            : general.searchEngine === 'custom' &&
              general.activeCustomEngineId === item.customEngineId;

        return (
          <div key={item.key}>
            {showCustomDivider && (
              <div
                role="separator"
                className="my-1 border-t border-black/[0.06] dark:border-white/10"
              />
            )}
            <button
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={isSelected}
              tabIndex={index === focusedIndex ? 0 : -1}
              data-testid={item.testId}
              onFocus={() => setFocusedIndex(index)}
              onMouseEnter={() => setFocusedIndex(index)}
              onClick={() => activateItem(item)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-zinc-800 outline-none transition-colors hover:bg-black/5 focus:bg-black/[0.08] dark:text-zinc-100 dark:hover:bg-white/10 dark:focus:bg-white/15"
            >
              <SearchEngineIcon
                engine={item.kind === 'builtin' ? item.engine : 'custom'}
                size={18}
              />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.kind === 'custom' && !isSelected && (
                <span className="shrink-0 font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                  !{item.keyword}
                </span>
              )}
              {isSelected ? <Check size={15} className="shrink-0" /> : null}
            </button>
          </div>
        );
      })}
    </AnchoredPopover>
  );
}
