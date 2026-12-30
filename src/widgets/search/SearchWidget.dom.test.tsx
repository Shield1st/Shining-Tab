// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { Z_INDEX, resetOverlayStackForTests } from '../../utils/overlayGuard';
import { SearchWidget } from './SearchWidget';

const SUGGESTIONS = ['天气预报', '天气查询', '天气雷达', '天气穿衣指南', '天气 15天'];

const opensearchResponse = (query: string, items: string[]) =>
  new Response(JSON.stringify([query, items]), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

async function typeAndLoadSuggestions(input: HTMLInputElement, value = '天气') {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200);
  });
}

describe('SearchWidget and EngineMenu', () => {
  const openSpy = vi.fn();

  beforeEach(() => {
    resetOverlayStackForTests();
    vi.useFakeTimers();
    openSpy.mockReset();
    vi.stubGlobal('open', openSpy);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => opensearchResponse('天气', SUGGESTIONS)),
    );
    useLayoutStore.setState((state) => ({
      isEditMode: false,
      general: {
        ...state.general,
        searchEngine: 'duckduckgo',
        activeCustomEngineId: null,
        customSearchEngines: [],
        openInNewTab: true,
      },
      widgets: {
        ...state.widgets,
        search: { suggest: true },
      },
    }));
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('ignores Enter, ArrowUp, ArrowDown, and Escape during IME composition', async () => {
    render(<SearchWidget />);
    const input = screen.getByRole('combobox', { name: '搜索' }) as HTMLInputElement;
    await typeAndLoadSuggestions(input, '天气');

    expect(screen.getByTestId('search-suggestions')).toBeTruthy();

    // 1. Native isComposing=true
    for (const key of ['Enter', 'ArrowDown', 'ArrowUp', 'Escape']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'isComposing', { value: true });
      fireEvent(input, event);
    }
    expect(openSpy).not.toHaveBeenCalled();
    expect(input.value).toBe('天气');
    expect(screen.getByTestId('search-suggestions')).toBeTruthy();

    // 2. Legacy keyCode=229
    for (const key of ['Enter', 'ArrowDown', 'ArrowUp', 'Escape']) {
      fireEvent.keyDown(input, { key, keyCode: 229 });
    }
    expect(openSpy).not.toHaveBeenCalled();
    expect(input.value).toBe('天气');
    expect(screen.getByTestId('search-suggestions')).toBeTruthy();

    // 3. compositionStart -> keyDown -> compositionEnd
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(openSpy).not.toHaveBeenCalled();
    expect(input.value).toBe('天气');
    expect(screen.getByTestId('search-suggestions')).toBeTruthy();

    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith(
      'https://duckduckgo.com/?q=%E5%A4%A9%E6%B0%94',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('steps ArrowUp/ArrowDown cleanly across all suggestions, highlights active row, and syncs hover', async () => {
    render(<SearchWidget />);
    const input = screen.getByRole('combobox', { name: '搜索' }) as HTMLInputElement;
    await typeAndLoadSuggestions(input, '天气');

    const listbox = screen.getByRole('listbox', { name: '搜索建议' });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(SUGGESTIONS.length);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(listbox.id);
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-activedescendant')).toBeNull();

    // ArrowUp from -1 selects the last suggestion (N - 1)
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe(SUGGESTIONS[4]);
    expect(options[4].getAttribute('aria-selected')).toBe('true');
    expect(options[4].className).toContain('dark:bg-white/15');
    expect(input.getAttribute('aria-activedescendant')).toBe(options[4].id);

    // ArrowDown from N - 1 wraps to 0
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe(SUGGESTIONS[0]);
    expect(options[0].getAttribute('aria-selected')).toBe('true');
    expect(options[4].getAttribute('aria-selected')).toBe('false');
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id);

    // ArrowUp from 0 wraps back to N - 1
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe(SUGGESTIONS[4]);
    expect(options[4].getAttribute('aria-selected')).toBe('true');

    // Pointer hover syncs active row highlight
    fireEvent.mouseEnter(options[2]);
    expect(options[2].getAttribute('aria-selected')).toBe('true');
    expect(options[2].className).toContain('dark:bg-white/15');
    expect(input.getAttribute('aria-activedescendant')).toBe(options[2].id);

    // Enter submits the highlighted suggestion
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      `https://duckduckgo.com/?q=${encodeURIComponent(SUGGESTIONS[2])}`,
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('selects index 0 on ArrowDown from -1 and renders floating-panel surface on suggestions', async () => {
    render(<SearchWidget />);
    const input = screen.getByRole('combobox', { name: '搜索' }) as HTMLInputElement;
    await typeAndLoadSuggestions(input, '天气');

    const dropdown = screen.getByTestId('search-suggestions');
    expect(dropdown.parentElement).toBe(document.body);
    expect(dropdown.getAttribute('data-overlay-layer')).toBe('search-suggestions');
    expect(dropdown.style.zIndex).toBe(String(Z_INDEX.popover));
    expect(dropdown.className).toContain('bg-[var(--glass-bg-elevated)]');
    expect(dropdown.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(dropdown.className).toContain('border-[var(--glass-border)]');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const options = screen.getAllByRole('option');
    expect(input.value).toBe(SUGGESTIONS[0]);
    expect(options[0].getAttribute('aria-selected')).toBe('true');

    // Mouse mousedown + click on a portaled suggestion submits without premature blur
    fireEvent.mouseDown(options[1]);
    expect(screen.getByTestId('search-suggestions')).toBeTruthy();
    fireEvent.click(options[1]);
    expect(openSpy).toHaveBeenCalledWith(
      `https://duckduckgo.com/?q=${encodeURIComponent(SUGGESTIONS[1])}`,
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('supports EngineMenu ARIA roles, custom engines, 管理引擎 link, keyboard navigation, and focus restoration', () => {
    act(() => {
      useLayoutStore.setState((state) => ({
        general: {
          ...state.general,
          searchEngine: 'duckduckgo',
          activeCustomEngineId: null,
          customSearchEngines: [
            {
              id: 'gh',
              name: 'GitHub',
              keyword: 'gh',
              template: 'https://github.com/search?q=%s',
            },
          ],
        },
      }));
    });

    render(<SearchWidget />);
    const trigger = screen.getByTestId('search-engine-button');
    const input = screen.getByRole('combobox', { name: '搜索' });

    fireEvent.click(trigger);

    const menu = screen.getByRole('menu', { name: '搜索引擎' });
    expect(menu.parentElement).toBe(document.body);
    expect(menu.getAttribute('data-overlay-layer')).toBe('search-engine-menu');
    expect(menu.style.zIndex).toBe(String(Z_INDEX.popover));
    expect(menu.className).toContain('dark:bg-zinc-900/80');
    expect(menu.className).toContain('backdrop-blur-xl');
    expect(menu.className).toContain('bg-white/85');
    expect(menu.className).toContain('border-white/60');

    // 4 built-in + 1 custom = 5 menuitemradio, plus 1 trailing 管理引擎 menuitem
    const radioItems = screen.getAllByRole('menuitemradio');
    expect(radioItems).toHaveLength(5);
    const manageItem = screen.getByTestId('search-engine-manage');
    expect(manageItem.getAttribute('role')).toBe('menuitem');
    expect(manageItem.textContent).toContain('管理引擎');

    // Current engine is duckduckgo (index 3) and receives initial focus
    expect(radioItems[3].getAttribute('aria-checked')).toBe('true');
    expect(radioItems[0].getAttribute('aria-checked')).toBe('false');
    expect(document.activeElement).toBe(radioItems[3]);

    // Home jumps to Google (index 0)
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(radioItems[0]);

    // End jumps to 管理引擎 (last item)
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(manageItem);

    // ArrowDown wraps to index 0
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(radioItems[0]);

    // ArrowUp wraps to 管理引擎
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(manageItem);

    // ArrowUp from 管理引擎 focuses GitHub (custom engine)
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(radioItems[4]);

    // Escape closes the menu and restores focus to the trigger button
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Reopen, select custom engine GitHub with Enter -> updates searchEngine + activeCustomEngineId & focuses input
    fireEvent.click(trigger);
    const customMenu = screen.getByRole('menu', { name: '搜索引擎' });
    fireEvent.keyDown(customMenu, { key: 'ArrowDown' });
    fireEvent.keyDown(customMenu, { key: 'Enter' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(useLayoutStore.getState().general.searchEngine).toBe('custom');
    expect(useLayoutStore.getState().general.activeCustomEngineId).toBe('gh');
    expect(trigger.getAttribute('title')).toBe('GitHub');
    expect(document.activeElement).toBe(input);

    // Submitting a normal query now searches GitHub
    fireEvent.change(input, { target: { value: 'zustand' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://github.com/search?q=zustand',
      '_blank',
      'noopener,noreferrer',
    );

    // Reopen, Home -> ArrowDown to Bing -> Enter
    fireEvent.click(trigger);
    const reopenedMenu = screen.getByRole('menu', { name: '搜索引擎' });
    fireEvent.keyDown(reopenedMenu, { key: 'Home' });
    fireEvent.keyDown(reopenedMenu, { key: 'ArrowDown' });
    fireEvent.keyDown(reopenedMenu, { key: 'Enter' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(useLayoutStore.getState().general.searchEngine).toBe('bing');
    expect(useLayoutStore.getState().general.activeCustomEngineId).toBeNull();
    expect(document.activeElement).toBe(input);

    // Reopen, move to Baidu (index 2), and select with Space -> focuses search input
    fireEvent.click(trigger);
    const spaceMenu = screen.getByRole('menu', { name: '搜索引擎' });
    fireEvent.keyDown(spaceMenu, { key: 'ArrowDown' });
    fireEvent.keyDown(spaceMenu, { key: ' ' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(useLayoutStore.getState().general.searchEngine).toBe('baidu');
    expect(document.activeElement).toBe(input);
  });

  it('requires explicit ! prefix, supports Tab activation and removable badge, and never hijacks bare queries', async () => {
    act(() => {
      useLayoutStore.setState((state) => ({
        general: {
          ...state.general,
          searchEngine: 'google',
          activeCustomEngineId: null,
          customSearchEngines: [
            {
              id: 'gh',
              name: 'GitHub',
              keyword: 'gh',
              template: 'https://github.com/search?q=%s',
            },
          ],
        },
      }));
    });

    render(<SearchWidget />);
    const input = screen.getByRole('combobox', { name: '搜索' }) as HTMLInputElement;

    // Bare single-letter queries like "b test" or "g major" do NOT trigger prefix badge or strip letters
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'b test' } });
    expect(screen.queryByTestId('search-prefix-badge')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.google.com/search?q=b%20test',
      '_blank',
      'noopener,noreferrer',
    );

    openSpy.mockClear();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'g major' } });
    expect(screen.queryByTestId('search-prefix-badge')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.google.com/search?q=g%20major',
      '_blank',
      'noopener,noreferrer',
    );

    // Built-in prefix !b shows removable Bing badge and submits stripped query
    openSpy.mockClear();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '!b hello world' } });
    const bingBadge = screen.getByTestId('search-prefix-badge');
    expect(bingBadge.textContent).toContain('Bing');
    expect(bingBadge.className).toContain('backdrop-blur-md');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.bing.com/search?q=hello%20world',
      '_blank',
      'noopener,noreferrer',
    );
    expect(useLayoutStore.getState().general.searchEngine).toBe('google');

    // Pressing Tab on "!gh" activates the removable GitHub prefix badge
    openSpy.mockClear();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '!gh' } });
    expect(screen.queryByTestId('search-prefix-badge')).toBeNull();
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(input.value).toBe('!gh ');
    expect(screen.getByTestId('search-prefix-badge').textContent).toContain('GitHub');

    // Typing after Tab activation submits to GitHub
    fireEvent.change(input, { target: { value: '!gh react' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://github.com/search?q=react',
      '_blank',
      'noopener,noreferrer',
    );
    expect(useLayoutStore.getState().general.searchEngine).toBe('google');

    // Clicking the remove button on the badge strips the prefix while keeping the query
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '!b 天气' } });
    expect(screen.getByTestId('search-prefix-badge').textContent).toContain('Bing');
    fireEvent.click(screen.getByTestId('search-prefix-remove'));
    expect(screen.queryByTestId('search-prefix-badge')).toBeNull();
    expect(input.value).toBe('天气');

    // Prefix without query disables submit and does not open a URL
    openSpy.mockClear();
    fireEvent.change(input, { target: { value: '!g ' } });
    expect(screen.getByTestId('search-prefix-badge').textContent).toContain('Google');
    expect((screen.getByTestId('search-submit') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('closes EngineMenu immediately when clicking or focusing the search input and allows suggestions to render', async () => {
    render(<SearchWidget />);
    const trigger = screen.getByTestId('search-engine-button');
    const input = screen.getByRole('combobox', { name: '搜索' }) as HTMLInputElement;

    // Open EngineMenu
    fireEvent.click(trigger);
    expect(screen.getByTestId('search-engine-menu')).toBeTruthy();

    // Clicking the search input (mousedown + focus) closes EngineMenu immediately
    fireEvent.mouseDown(input);
    expect(screen.queryByTestId('search-engine-menu')).toBeNull();

    // Reopen EngineMenu and test programmatic focus on input (without mousedown)
    fireEvent.click(trigger);
    expect(screen.getByTestId('search-engine-menu')).toBeTruthy();

    fireEvent.focus(input);
    expect(screen.queryByTestId('search-engine-menu')).toBeNull();

    // Typing after focusing input renders search suggestions normally
    fireEvent.change(input, { target: { value: '天气' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(screen.getByTestId('search-suggestions')).toBeTruthy();
  });

  it('dismisses EngineMenu via window-level Escape through overlayGuard', () => {
    render(<SearchWidget />);
    const trigger = screen.getByTestId('search-engine-button');

    fireEvent.click(trigger);
    expect(screen.getByTestId('search-engine-menu')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('search-engine-menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
