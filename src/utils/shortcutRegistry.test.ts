import { describe, expect, it } from 'vitest';
import {
  detectPlatform,
  formatKeyCombo,
  formatKeycaps,
  formatKeyToken,
  getShortcutHelpGroups,
  getToolbarActionTooltip,
  getWorkspaceTabAriaLabel,
  getWorkspaceTabShortcut,
  getWorkspaceTabTooltip,
  isMacPlatform,
} from './shortcutRegistry';

describe('shortcutRegistry', () => {
  it('detects macOS vs Windows/Linux platforms from userAgentData, platform, or userAgent', () => {
    expect(isMacPlatform({ userAgentData: { platform: 'macOS' } })).toBe(true);
    expect(isMacPlatform({ platform: 'MacIntel' })).toBe(true);
    expect(isMacPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)' })).toBe(true);
    expect(isMacPlatform({ userAgentData: { platform: 'Windows' } })).toBe(false);
    expect(isMacPlatform({ platform: 'Linux x86_64' })).toBe(false);
    expect(isMacPlatform(null)).toBe(false);

    expect(detectPlatform({ platform: 'MacIntel' })).toBe('mac');
    expect(detectPlatform({ platform: 'Win32' })).toBe('other');
  });

  it('formats modifier tokens, keycaps, and combos for macOS and Windows/Linux', () => {
    expect(formatKeyToken('mod', true)).toBe('⌘');
    expect(formatKeyToken('alt', true)).toBe('⌥');
    expect(formatKeyToken('shift', true)).toBe('⇧');
    expect(formatKeyToken('ctrl', true)).toBe('⌃');

    expect(formatKeyToken('mod', false)).toBe('Ctrl');
    expect(formatKeyToken('alt', false)).toBe('Alt');
    expect(formatKeyToken('shift', false)).toBe('Shift');
    expect(formatKeyToken('ctrl', false)).toBe('Ctrl');

    expect(formatKeycaps(['mod', 'K'], true)).toEqual(['⌘', 'K']);
    expect(formatKeycaps(['mod', 'K'], false)).toEqual(['Ctrl', 'K']);
    expect(formatKeyCombo(['mod', 'K'], true)).toBe('⌘K');
    expect(formatKeyCombo(['mod', 'K'], false)).toBe('Ctrl+K');
    expect(formatKeyCombo(['alt', 'Z'], true)).toBe('⌥Z');
    expect(formatKeyCombo(['alt', 'Z'], false)).toBe('Alt+Z');
    expect(formatKeyCombo(['?'], true)).toBe('?');
  });

  it('builds platform-aware toolbar action tooltips and workspace tab labels', () => {
    expect(getToolbarActionTooltip('command-palette', true)).toBe('命令面板 (⌘K)');
    expect(getToolbarActionTooltip('command-palette', false)).toBe('命令面板 (Ctrl+K)');
    expect(getToolbarActionTooltip('zen-mode', true)).toBe('纯净壁纸 (⌥Z)');
    expect(getToolbarActionTooltip('zen-mode', false)).toBe('纯净壁纸 (Alt+Z)');
    expect(getToolbarActionTooltip('zen-mode-exit', true)).toBe('退出纯净壁纸 (⌥Z)');
    expect(getToolbarActionTooltip('zen-mode-exit', false)).toBe('退出纯净壁纸 (Alt+Z)');
    expect(getToolbarActionTooltip('productivity', true)).toBe('效率面板 (⌥P)');
    expect(getToolbarActionTooltip('productivity', false)).toBe('效率面板 (Alt+P)');
    expect(getToolbarActionTooltip('settings', true)).toBe('设置 (⌘,)');
    expect(getToolbarActionTooltip('settings', false)).toBe('设置 (Ctrl+,)');

    expect(getWorkspaceTabShortcut(0, true)).toBe('⌥1');
    expect(getWorkspaceTabShortcut(0, false)).toBe('Alt+1');
    expect(getWorkspaceTabTooltip('主页', 0, true)).toBe('主页 (⌥1)');
    expect(getWorkspaceTabTooltip('主页', 0, false)).toBe('主页 (Alt+1)');
    expect(getWorkspaceTabAriaLabel('工作', 2, true)).toBe('切换到 工作 (⌥3)');
    expect(getWorkspaceTabAriaLabel('工作', 2, false)).toBe('切换到 工作 (Alt+3)');
  });

  it('returns three structured groups covering all global shortcuts and command palette syntax', () => {
    const macGroups = getShortcutHelpGroups({ mac: true });
    expect(macGroups.map((group) => group.title)).toEqual([
      '全局控制',
      '工作区导航',
      '命令面板语法',
    ]);

    const globalIds = macGroups[0].items.map((item) => item.id);
    expect(globalIds).toEqual([
      'command-palette',
      'settings',
      'productivity',
      'zen-mode',
      'focus-search',
      'shortcut-help',
      'dismiss-overlay',
    ]);
    expect(macGroups[0].items.find((item) => item.id === 'command-palette')?.combos).toEqual([
      ['⌘', 'K'],
      ['⌃', 'Space'],
    ]);

    const workspaceIds = macGroups[1].items.map((item) => item.id);
    expect(workspaceIds).toEqual(['workspace-jump', 'workspace-step']);
    expect(macGroups[1].items[0].combos).toEqual([['⌥', '1–5']]);

    const winGroups = getShortcutHelpGroups({ mac: false });
    expect(winGroups[0].items.find((item) => item.id === 'settings')?.combos).toEqual([
      ['Ctrl', ','],
    ]);
    expect(winGroups[1].items[0].combos).toEqual([['Alt', '1–5']]);

    const builtinBangs = winGroups[2].items.find((item) => item.id === 'palette-builtin-bangs');
    expect(builtinBangs?.tokens).toEqual([
      { code: '!g', label: 'Google' },
      { code: '!b', label: 'Bing' },
      { code: '!bd', label: 'Baidu' },
      { code: '!ddg', label: 'DuckDuckGo' },
    ]);
    expect(winGroups[2].items.some((item) => item.id === 'palette-custom-bangs')).toBe(false);
  });

  it('includes valid deduplicated custom search engine prefixes dynamically', () => {
    const groups = getShortcutHelpGroups({
      mac: false,
      customSearchEngines: [
        {
          id: 'gh',
          name: 'GitHub',
          keyword: 'GH',
          template: 'https://github.com/search?q=%s',
        },
        {
          id: 'gh-dup',
          name: 'Duplicate',
          keyword: 'gh',
          template: 'https://github.com/search?q=%s',
        },
        {
          id: 'invalid-template',
          name: 'Broken',
          keyword: 'bad',
          template: 'https://example.com/no-placeholder',
        },
        {
          id: 'mdn',
          name: 'MDN',
          keyword: 'mdn',
          template: 'https://developer.mozilla.org/zh-CN/search?q=%s',
        },
      ],
    });

    const customBangs = groups[2].items.find((item) => item.id === 'palette-custom-bangs');
    expect(customBangs?.tokens).toEqual([
      { code: '!gh', label: 'GitHub' },
      { code: '!mdn', label: 'MDN' },
    ]);
  });
});
