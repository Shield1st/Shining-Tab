import { ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useGridMetrics } from '../../layout/gridMetrics';
import { useLayoutStore } from '../../store/layoutStore';
import {
  buildSearchUrl,
  getActiveSearchEngineLabel,
  isLikelyUrl,
  matchSearchPrefixToken,
  normalizeUrl,
  parseSearchPrefix,
} from '../../utils/searchEngine';
import { EngineMenu, type EngineSelection } from './EngineMenu';
import { SearchEngineIcon } from './engineIcons';
import { useSuggestions } from './useSuggestions';
import { openExternalUrl } from '../../utils/safeUrl';
import { AnchoredPopover } from '../../components/AnchoredPopover';
import { Z_INDEX, markEscapeEventHandled } from '../../utils/overlayGuard';

/** DESIGN §10.5: engine pill, URL direct-open, suggestions and keyboard navigation. */
export function SearchWidget() {
  const general = useLayoutStore((state) => state.general);
  const suggestEnabled = useLayoutStore((state) => state.widgets.search.suggest);
  const isEditMode = useLayoutStore((state) => state.isEditMode);
  const setGeneralConfig = useLayoutStore((state) => state.setGeneralConfig);
  const metrics = useGridMetrics();

  const [query, setQuery] = useState('');
  const [baseQuery, setBaseQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  // Esc closes the dropdown until the user types or focuses again (DESIGN §10.5.1).
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const engineButtonRef = useRef<HTMLButtonElement>(null);
  const composingRef = useRef(false);

  const idPrefix = useId();
  const listboxId = `${idPrefix}-suggestions`;
  const engineMenuId = `${idPrefix}-engine-menu`;
  const optionId = (index: number) => `${idPrefix}-suggestion-${index}`;

  const suggestionsActive =
    suggestEnabled && focused && !isEditMode && !engineMenuOpen && !suggestionsDismissed;
  const suggestions = useSuggestions(baseQuery, suggestionsActive);
  const showSuggestions = suggestionsActive && suggestions.length > 0;
  const activeIndex =
    selectedIndex >= 0 && selectedIndex < suggestions.length ? selectedIndex : -1;

  const activePrefix = parseSearchPrefix(query, general.customSearchEngines);
  const basePrefix = parseSearchPrefix(baseQuery, general.customSearchEngines);

  const pillHeight = Math.round(metrics.S * 0.62);
  const inputFontSize = Math.max(12, Math.round(pillHeight * 0.34));
  const submitSize = Math.round(pillHeight * 0.74);
  const canSubmit = activePrefix ? activePrefix.query.length > 0 : query.trim().length > 0;

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;

      const insideSuggestions =
        target instanceof Element && Boolean(target.closest('[data-testid="search-suggestions"]'));
      if (!rootRef.current?.contains(target) && !insideSuggestions) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const open = (url: string) => {
    openExternalUrl(url, general.openInNewTab);
  };

  const submit = (raw: string) => {
    const prefixMatch = parseSearchPrefix(raw, general.customSearchEngines);
    const value = raw.trim();
    if (!value) return;
    if (prefixMatch && !prefixMatch.query) return;

    if (!prefixMatch && isLikelyUrl(value)) {
      open(normalizeUrl(value));
    } else {
      const url = buildSearchUrl(general, raw);
      if (url) open(url);
    }

    setSelectedIndex(-1);
    setFocused(false);
    setEngineMenuOpen(false);
    inputRef.current?.blur();
  };

  const formatSuggestionValue = (suggestion: string) =>
    basePrefix ? `${basePrefix.rawPrefix}${suggestion}` : suggestion;

  const submitFromButton = () => {
    // DESIGN §10.5 revised: the button is the mouse equivalent of Enter, including the
    // currently highlighted suggestion; empty input does nothing.
    if (!canSubmit) return;
    const selected = activeIndex >= 0 ? formatSuggestionValue(suggestions[activeIndex]) : undefined;
    submit(selected ?? query);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      composingRef.current ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.nativeEvent.keyCode === 229
    ) {
      return;
    }

    if (event.key === 'Tab' && !activePrefix) {
      const matched = matchSearchPrefixToken(query, general.customSearchEngines);
      if (matched) {
        event.preventDefault();
        setQuery(matched.rawPrefix);
        setBaseQuery(matched.rawPrefix);
        setSelectedIndex(-1);
        setSuggestionsDismissed(false);
        return;
      }
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!showSuggestions) return;
      event.preventDefault();
      const next =
        event.key === 'ArrowDown'
          ? activeIndex < 0 || activeIndex >= suggestions.length - 1
            ? 0
            : activeIndex + 1
          : activeIndex <= 0
            ? suggestions.length - 1
            : activeIndex - 1;
      setSelectedIndex(next);
      setQuery(formatSuggestionValue(suggestions[next]));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const selected =
        activeIndex >= 0 ? formatSuggestionValue(suggestions[activeIndex]) : undefined;
      submit(selected ?? query);
      return;
    }

    if (event.key === 'Escape') {
      if (engineMenuOpen) {
        event.preventDefault();
        markEscapeEventHandled(event.nativeEvent);
        setEngineMenuOpen(false);
        return;
      }
      if (showSuggestions || activeIndex >= 0 || suggestionsDismissed) {
        event.preventDefault();
        markEscapeEventHandled(event.nativeEvent);
        setSelectedIndex(-1);
        setSuggestionsDismissed(true);
        setQuery(baseQuery);
      }
    }
  };

  const effectiveBaseQuery = basePrefix ? basePrefix.query : baseQuery.trim();
  const prefixLength = effectiveBaseQuery.length;
  const prefix = effectiveBaseQuery.toLowerCase();

  return (
    <div
      ref={rootRef}
      data-testid="search-widget"
      className={`relative h-full w-full select-none ${isEditMode ? 'pointer-events-none' : ''}`}
    >
      <div className="flex h-full w-full items-center">
        <div
          ref={pillRef}
          className="relative w-full rounded-[var(--widget-radius)] shadow-[0_8px_32px_rgba(0,0,0,0.10)] transition-shadow focus-within:shadow-[0_18px_46px_-14px_rgba(0,0,0,0.35)] focus-within:ring-2 focus-within:ring-[var(--glass-border)]"
          style={{ height: pillHeight }}
        >
          <div
            data-testid="search-pill-surface"
            className="absolute inset-0 rounded-[var(--widget-radius)] border border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-[length:var(--glass-blur)]"
          />

          <div className="relative z-10 flex h-full items-center px-1">
            <div className="relative flex h-full items-center">
              <button
                ref={engineButtonRef}
                type="button"
                data-testid="search-engine-button"
                title={getActiveSearchEngineLabel(general)}
                aria-label="搜索引擎"
                aria-haspopup="menu"
                aria-expanded={engineMenuOpen}
                aria-controls={engineMenuOpen ? engineMenuId : undefined}
                onClick={() => {
                  setEngineMenuOpen((value) => !value);
                }}
                onKeyDown={(event) => {
                  if (!engineMenuOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                    event.preventDefault();
                    setEngineMenuOpen(true);
                  }
                }}
                // Same height and inset as the submit button, so the hover background is a capsule inside the pill instead of a bulge against its edge.
                className={`ml-0.5 flex items-center gap-1 rounded-full pl-2 pr-1.5 text-zinc-600 transition-colors duration-150 hover:bg-zinc-900/[0.06] dark:text-zinc-200 dark:hover:bg-white/10 ${
                  engineMenuOpen ? 'bg-zinc-900/[0.06] dark:bg-white/10' : ''
                }`}
                style={{ height: submitSize }}
              >
                <SearchEngineIcon
                  engine={general.searchEngine}
                  size={Math.round(pillHeight * 0.5)}
                />
                <ChevronDown size={Math.round(pillHeight * 0.3)} className="opacity-70" />
              </button>
              {engineMenuOpen && (
                <EngineMenu
                  id={engineMenuId}
                  anchorRef={engineButtonRef}
                  onSelect={({ searchEngine, activeCustomEngineId }: EngineSelection) => {
                    setGeneralConfig({ searchEngine, activeCustomEngineId });
                    setEngineMenuOpen(false);
                    inputRef.current?.focus();
                  }}
                  onClose={(restoreFocus = false) => {
                    setEngineMenuOpen(false);
                    if (restoreFocus) {
                      engineButtonRef.current?.focus();
                    }
                  }}
                />
              )}
            </div>

            {activePrefix && (
              <span
                data-testid="search-prefix-badge"
                title={`临时使用 ${activePrefix.label} 搜索`}
                className="ml-1 flex max-w-[148px] shrink-0 items-center gap-1 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] py-0.5 pl-2 pr-1 text-xs font-medium text-[var(--accent)] backdrop-blur-md"
              >
                <SearchEngineIcon
                  engine={activePrefix.engine}
                  size={Math.max(12, Math.round(pillHeight * 0.32))}
                />
                <span className="truncate">{activePrefix.label}</span>
                <button
                  type="button"
                  data-testid="search-prefix-remove"
                  aria-label={`移除 ${activePrefix.label} 前缀`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    const stripped = activePrefix.query;
                    setQuery(stripped);
                    setBaseQuery(stripped);
                    setSelectedIndex(-1);
                    setSuggestionsDismissed(false);
                    inputRef.current?.focus();
                  }}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[var(--accent)] opacity-75 transition-opacity hover:bg-[var(--accent-soft)] hover:opacity-100"
                >
                  <X size={11} strokeWidth={2.4} />
                </button>
              </span>
            )}

            <input
              ref={inputRef}
              data-search-input
              type="text"
              role="combobox"
              aria-label="搜索"
              aria-autocomplete="list"
              aria-expanded={showSuggestions}
              aria-controls={showSuggestions ? listboxId : undefined}
              aria-activedescendant={
                showSuggestions && activeIndex >= 0 ? optionId(activeIndex) : undefined
              }
              value={query}
              placeholder="搜索或输入网址"
              autoComplete="off"
              spellCheck={false}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={() => {
                composingRef.current = false;
              }}
              onChange={(event) => {
                setQuery(event.target.value);
                setBaseQuery(event.target.value);
                setSelectedIndex(-1);
                setSuggestionsDismissed(false);
              }}
              onFocus={() => {
                setEngineMenuOpen(false);
                setFocused(true);
                setSuggestionsDismissed(false);
              }}
              onBlur={() => setFocused(false)}
              onKeyDown={handleKeyDown}
              className="min-w-0 flex-1 bg-transparent px-2 text-zinc-900 outline-none placeholder:text-zinc-500/80 dark:text-white dark:placeholder:text-white/60"
              style={{ fontSize: inputFontSize }}
            />

            <button
              type="button"
              data-testid="search-submit"
              title="搜索"
              aria-label="搜索"
              disabled={!canSubmit}
              onMouseDown={(event) => event.preventDefault()}
              onClick={submitFromButton}
              className={
                canSubmit
                  ? 'mr-0.5 flex flex-none cursor-pointer items-center justify-center rounded-full bg-[var(--accent)] text-white transition-all hover:brightness-95'
                  : 'mr-0.5 flex flex-none cursor-default items-center justify-center rounded-full bg-zinc-500/15 text-zinc-500/70 dark:bg-white/10 dark:text-white/50'
              }
              style={{ width: submitSize, height: submitSize }}
            >
              <Search size={Math.round(submitSize * 0.5)} strokeWidth={2.4} />
            </button>
          </div>

          <AnchoredPopover
            open={showSuggestions}
            anchorRef={pillRef}
            onClose={() => {
              setSelectedIndex(-1);
              setFocused(false);
            }}
            onEscape={() => {
              if (composingRef.current) return true;
              setSelectedIndex(-1);
              setSuggestionsDismissed(true);
              setQuery(baseQuery);
              return true;
            }}
            layer="search-suggestions"
            placement="bottom-start"
            offset={8}
            matchAnchorWidth
            zIndex={Z_INDEX.popover}
            id={listboxId}
            role="listbox"
            ariaLabel="搜索建议"
            testId="search-suggestions"
            onMouseDown={(event) => event.preventDefault()}
            className="overflow-hidden rounded-[min(var(--widget-radius),24px)] border border-[var(--glass-border)] bg-[var(--glass-bg-elevated)] py-1 shadow-[0_16px_24px_-12px_rgba(0,0,0,0.32)] backdrop-blur-[length:var(--glass-blur)]"
          >
            {suggestions.map((suggestion, index) => {
              const isActive = index === activeIndex;
              const matched =
                prefix.length > 0 && suggestion.toLowerCase().startsWith(prefix)
                  ? prefixLength
                  : 0;
              return (
                <button
                  key={suggestion}
                  id={optionId(index)}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => submit(formatSuggestionValue(suggestion))}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors ${
                    isActive
                      ? 'bg-black/[0.08] text-zinc-950 dark:bg-white/15 dark:text-white'
                      : 'text-zinc-800 hover:bg-black/5 dark:text-zinc-100 dark:hover:bg-white/10'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {matched > 0 ? (
                      <>
                        <strong className="font-semibold text-[var(--accent)]">
                          {suggestion.slice(0, matched)}
                        </strong>
                        {suggestion.slice(matched)}
                      </>
                    ) : (
                      suggestion
                    )}
                  </span>
                </button>
              );
            })}
          </AnchoredPopover>
        </div>
      </div>
    </div>
  );
}
