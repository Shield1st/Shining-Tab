// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { SearchTab } from './SearchTab';

const initialGeneral = useLayoutStore.getState().general;

describe('SearchTab custom search engines CRUD and validation', () => {
  beforeEach(() => {
    useLayoutStore.setState((state) => ({
      general: {
        ...initialGeneral,
        searchEngine: 'google',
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
    useLayoutStore.setState({ general: initialGeneral });
  });

  it('displays explicit ! built-in prefix reference hint and keeps form hidden by default', () => {
    render(<SearchTab />);
    const hint = screen.getByTestId('search-prefix-hint');
    expect(hint.textContent).toContain('!g (Google)');
    expect(hint.textContent).toContain('!b (Bing)');
    expect(hint.textContent).toContain('!bd (Baidu)');
    expect(hint.textContent).toContain('!ddg (DuckDuckGo)');
    expect(hint.textContent).toContain('!前缀 + 空格');
    expect(screen.queryByTestId('custom-engine-form')).toBeNull();
    expect(screen.queryByLabelText('自定义搜索 URL')).toBeNull();
  });

  it('adds a custom engine via quick-fill preset chip and exposes it in the default engine ChipGroup', () => {
    render(<SearchTab />);
    fireEvent.click(screen.getByTestId('custom-engine-add-button'));

    expect(screen.getByTestId('custom-engine-presets')).toBeTruthy();
    fireEvent.click(screen.getByTestId('custom-engine-preset-gh'));

    expect((screen.getByTestId('custom-engine-name-input') as HTMLInputElement).value).toBe(
      'GitHub',
    );
    expect((screen.getByTestId('custom-engine-keyword-input') as HTMLInputElement).value).toBe(
      'gh',
    );
    expect((screen.getByTestId('custom-engine-template-input') as HTMLInputElement).value).toBe(
      'https://github.com/search?q=%s',
    );

    fireEvent.click(screen.getByTestId('custom-engine-save'));
    const saved = useLayoutStore.getState().general.customSearchEngines;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      name: 'GitHub',
      keyword: 'gh',
      template: 'https://github.com/search?q=%s',
    });

    // Newly saved custom engine appears in default engine ChipGroup and can be selected as default
    const customChip = screen.getByTestId(`search-engine-chip-custom:${saved[0].id}`);
    expect(customChip.textContent).toBe('GitHub');
    fireEvent.click(customChip);
    expect(useLayoutStore.getState().general.searchEngine).toBe('custom');
    expect(useLayoutStore.getState().general.activeCustomEngineId).toBe(saved[0].id);

    // Deleting the active default custom engine resets default back to google
    fireEvent.click(screen.getByTestId(`custom-engine-delete-${saved[0].id}`));
    expect(useLayoutStore.getState().general.customSearchEngines).toEqual([]);
    expect(useLayoutStore.getState().general.searchEngine).toBe('google');
    expect(useLayoutStore.getState().general.activeCustomEngineId).toBeNull();
  });

  it('validates XSS templates, missing %s, invalid keywords, and duplicate keywords in Simplified Chinese', () => {
    render(<SearchTab />);
    fireEvent.click(screen.getByTestId('custom-engine-add-button'));

    const nameInput = screen.getByTestId('custom-engine-name-input');
    const keywordInput = screen.getByTestId('custom-engine-keyword-input');
    const templateInput = screen.getByTestId('custom-engine-template-input');
    const saveButton = screen.getByTestId('custom-engine-save');

    // XSS javascript: template rejected
    fireEvent.change(nameInput, { target: { value: '恶意站点' } });
    fireEvent.change(keywordInput, { target: { value: 'xss' } });
    fireEvent.change(templateInput, { target: { value: 'javascript:alert(%s)' } });
    fireEvent.click(saveButton);
    expect(screen.getByTestId('custom-engine-error').textContent).toContain(
      '请输入以 http:// 或 https:// 开头且包含 %s 的链接',
    );
    expect(useLayoutStore.getState().general.customSearchEngines).toHaveLength(0);

    // Missing %s rejected
    fireEvent.change(templateInput, { target: { value: 'https://github.com/search' } });
    fireEvent.click(saveButton);
    expect(screen.getByTestId('custom-engine-error').textContent).toContain('%s');

    // Invalid keyword with spaces rejected
    fireEvent.change(keywordInput, { target: { value: 'git hub' } });
    fireEvent.change(templateInput, { target: { value: 'https://github.com/search?q=%s' } });
    fireEvent.click(saveButton);
    expect(screen.getByTestId('custom-engine-error').textContent).toContain('不能包含空格');

    // Valid engine saves cleanly with normalized lowercase keyword
    fireEvent.change(nameInput, { target: { value: 'GitHub' } });
    fireEvent.change(keywordInput, { target: { value: ' GH ' } });
    fireEvent.click(saveButton);
    expect(screen.queryByTestId('custom-engine-form')).toBeNull();
    expect(useLayoutStore.getState().general.customSearchEngines).toEqual([
      expect.objectContaining({
        name: 'GitHub',
        keyword: 'gh',
        template: 'https://github.com/search?q=%s',
      }),
    ]);

    // Duplicate keyword rejected
    fireEvent.click(screen.getByTestId('custom-engine-add-button'));
    fireEvent.change(screen.getByTestId('custom-engine-name-input'), {
      target: { value: 'GitHub Mirror' },
    });
    fireEvent.change(screen.getByTestId('custom-engine-keyword-input'), {
      target: { value: 'GH' },
    });
    fireEvent.change(screen.getByTestId('custom-engine-template-input'), {
      target: { value: 'https://mirror.example.com/search?q=%s' },
    });
    fireEvent.click(screen.getByTestId('custom-engine-save'));
    expect(screen.getByTestId('custom-engine-error').textContent).toContain('已存在');
    expect(useLayoutStore.getState().general.customSearchEngines).toHaveLength(1);
  });

  it('supports editing and deleting existing custom search engines', () => {
    useLayoutStore.setState((state) => ({
      general: {
        ...state.general,
        customSearchEngines: [
          {
            id: 'engine-gh',
            name: 'GitHub',
            keyword: 'gh',
            template: 'https://github.com/search?q=%s',
          },
        ],
      },
    }));

    render(<SearchTab />);
    expect(screen.getByTestId('custom-engine-item-engine-gh').textContent).toContain('GitHub');

    // Edit
    fireEvent.click(screen.getByTestId('custom-engine-edit-engine-gh'));
    fireEvent.change(screen.getByTestId('custom-engine-name-input'), {
      target: { value: 'GitHub Code' },
    });
    fireEvent.change(screen.getByTestId('custom-engine-keyword-input'), {
      target: { value: 'ghc' },
    });
    fireEvent.click(screen.getByTestId('custom-engine-save'));

    expect(useLayoutStore.getState().general.customSearchEngines).toEqual([
      {
        id: 'engine-gh',
        name: 'GitHub Code',
        keyword: 'ghc',
        template: 'https://github.com/search?q=%s',
      },
    ]);

    // Delete
    fireEvent.click(screen.getByTestId('custom-engine-delete-engine-gh'));
    expect(useLayoutStore.getState().general.customSearchEngines).toEqual([]);
    expect(screen.queryByTestId('custom-engine-list')).toBeNull();
  });
});
