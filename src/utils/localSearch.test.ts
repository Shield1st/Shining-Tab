import { describe, expect, it } from 'vitest';
import type { LayoutItem } from '../store/layoutStore';
import {
  extractHostname,
  getWorkspaceCommands,
  indexLayoutItems,
  parseQuickCapture,
  searchLocalItems,
} from './localSearch';

const samplePages: LayoutItem[][] = [
  [
    { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
    {
      i: 'sc-github',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: {
        title: 'GitHub',
        url: 'https://github.com/explore',
      },
    },
    {
      i: 'sc-myhub',
      x: 3,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: {
        title: 'My GitHub Mirror',
        url: 'https://mirror.example.com/git',
      },
    },
  ],
  [
    {
      i: 'folder-dev',
      x: 2,
      y: 2,
      w: 1,
      h: 1,
      type: 'folder',
      data: {
        title: '开发工具',
        items: [
          {
            id: 'child-mdn',
            title: 'MDN Web Docs',
            url: 'https://developer.mozilla.org/zh-CN/',
          },
          {
            id: 'child-vite',
            title: 'Vite 文档',
            url: 'https://www.vite.dev/guide/',
          },
        ],
      },
    },
  ],
  [
    {
      i: 'folder-read',
      x: 4,
      y: 2,
      w: 1,
      h: 1,
      type: 'folder',
      data: {
        title: '阅读列表',
        items: [
          {
            id: 'child-raycast',
            title: 'Raycast Manual',
            url: 'https://manual.raycast.com/search-bar',
          },
        ],
      },
    },
  ],
  [],
  [
    {
      i: 'sc-page5',
      x: 1,
      y: 1,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: {
        title: 'Figma',
        url: 'https://www.figma.com',
      },
    },
  ],
];

describe('localSearch', () => {
  it('extracts hostnames safely for full URLs and bare domains', () => {
    expect(extractHostname('https://www.github.com/trending')).toBe('www.github.com');
    expect(extractHostname('developer.mozilla.org/en-US')).toBe('developer.mozilla.org');
    expect(extractHostname('')).toBe('');
  });

  it('indexes top-level shortcuts, folders, and nested folder shortcuts across all five pages', () => {
    const { shortcuts, folders } = indexLayoutItems(samplePages);

    expect(folders).toHaveLength(2);
    expect(folders[0]).toMatchObject({
      folderId: 'folder-dev',
      title: '开发工具',
      itemCount: 2,
      pageIndex: 1,
      pageNumber: 2,
    });
    expect(folders[1]).toMatchObject({
      folderId: 'folder-read',
      title: '阅读列表',
      itemCount: 1,
      pageIndex: 2,
      pageNumber: 3,
    });

    expect(shortcuts).toHaveLength(6);
    expect(shortcuts.find((item) => item.title === 'Raycast Manual')).toMatchObject({
      pageIndex: 2,
      pageNumber: 3,
      folderId: 'folder-read',
      folderTitle: '阅读列表',
      hostname: 'manual.raycast.com',
    });
    const figma = shortcuts.find((item) => item.title === 'Figma');
    expect(figma).toMatchObject({
      pageIndex: 4,
      pageNumber: 5,
    });
    expect(figma?.folderId).toBeUndefined();
    expect(figma?.folderTitle).toBeUndefined();
  });

  it('ranks exact prefix matches above substring matches case-insensitively', () => {
    const result = searchLocalItems('git', {
      pages: samplePages,
      isEditMode: false,
      wallpaperSource: 'bing',
    });

    expect(result.shortcuts.map((item) => item.title)).toEqual([
      'GitHub',
      'My GitHub Mirror',
    ]);
  });

  it('matches shortcuts by hostname, full URL, and parent folder name', () => {
    const byHost = searchLocalItems('mozilla.org', {
      pages: samplePages,
      isEditMode: false,
      wallpaperSource: 'bing',
    });
    expect(byHost.shortcuts.map((item) => item.title)).toEqual(['MDN Web Docs']);

    const byFolderName = searchLocalItems('阅读列表', {
      pages: samplePages,
      isEditMode: false,
      wallpaperSource: 'bing',
    });
    expect(byFolderName.folders.map((item) => item.title)).toEqual(['阅读列表']);
    expect(byFolderName.shortcuts.map((item) => item.title)).toEqual(['Raycast Manual']);
  });

  it('filters workspace commands in Chinese and English and omits wallpaper switching in color mode', () => {
    const bingCommands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
    });
    expect(bingCommands.some((cmd) => cmd.commandId === 'wallpaper-next')).toBe(true);
    expect(bingCommands.some((cmd) => cmd.commandId === 'wallpaper-previous')).toBe(true);
    expect(bingCommands.find((cmd) => cmd.commandId === 'toggle-edit-mode')?.title).toBe(
      '进入编辑模式',
    );

    const colorCommands = getWorkspaceCommands({
      isEditMode: true,
      wallpaperSource: 'color',
    });
    expect(colorCommands.some((cmd) => cmd.commandId === 'wallpaper-next')).toBe(false);
    expect(colorCommands.some((cmd) => cmd.commandId === 'wallpaper-previous')).toBe(false);
    expect(colorCommands.find((cmd) => cmd.commandId === 'toggle-edit-mode')?.title).toBe(
      '退出编辑模式',
    );

    const wallpaperQuery = searchLocalItems('壁纸', {
      pages: samplePages,
      isEditMode: false,
      wallpaperSource: 'unsplash',
    });
    expect(wallpaperQuery.commands.map((cmd) => cmd.commandId)).toContain('open-settings-wallpaper');
    expect(wallpaperQuery.commands.map((cmd) => cmd.commandId)).toContain('wallpaper-next');
    expect(wallpaperQuery.commands.map((cmd) => cmd.commandId)).toContain('wallpaper-previous');

    const editQuery = searchLocalItems('编辑', {
      pages: samplePages,
      isEditMode: false,
      wallpaperSource: 'color',
    });
    expect(editQuery.commands.map((cmd) => cmd.commandId)).toEqual(['toggle-edit-mode']);
  });

  it('includes productivity tab commands and state-aware Pomodoro commands', () => {
    const idleCommands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
      pomodoroStatus: 'idle',
      pomodoroPhase: 'focus',
    });
    expect(idleCommands.find((cmd) => cmd.commandId === 'open-productivity-todo')?.productivityTab).toBe(
      'todo',
    );
    expect(idleCommands.find((cmd) => cmd.commandId === 'open-productivity-notes')?.productivityTab).toBe(
      'notes',
    );
    expect(
      idleCommands.find((cmd) => cmd.commandId === 'open-productivity-pomodoro')?.productivityTab,
    ).toBe('pomodoro');
    expect(idleCommands.find((cmd) => cmd.commandId === 'pomodoro-toggle')?.title).toBe('开始番茄钟');
    expect(idleCommands.some((cmd) => cmd.commandId === 'pomodoro-reset')).toBe(true);
    expect(idleCommands.some((cmd) => cmd.commandId === 'pomodoro-skip')).toBe(true);

    const runningCommands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
      pomodoroStatus: 'running',
      pomodoroPhase: 'focus',
    });
    expect(runningCommands.find((cmd) => cmd.commandId === 'pomodoro-toggle')?.title).toBe(
      '暂停番茄钟',
    );

    const pausedCommands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
      pomodoroStatus: 'paused',
      pomodoroPhase: 'shortBreak',
    });
    expect(pausedCommands.find((cmd) => cmd.commandId === 'pomodoro-toggle')?.title).toBe(
      '继续番茄钟',
    );
  });

  it('generates dynamic page switch commands and respects the 5-page limit for add-page', () => {
    const threePageCommands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'color',
      pageCount: 3,
      currentPage: 1,
    });
    expect(threePageCommands.filter((cmd) => cmd.commandId.startsWith('switch-page:')).map((cmd) => cmd.commandId)).toEqual([
      'switch-page:0',
      'switch-page:2',
    ]);
    expect(threePageCommands.some((cmd) => cmd.commandId === 'add-page')).toBe(true);

    const fivePageCommands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'color',
      pageCount: 5,
      currentPage: 0,
    });
    expect(fivePageCommands.filter((cmd) => cmd.commandId.startsWith('switch-page:'))).toHaveLength(4);
    expect(fivePageCommands.some((cmd) => cmd.commandId === 'add-page')).toBe(false);
  });

  it('includes state-aware wallpaper lock and favorite commands only when a non-color wallpaper is active', () => {
    const noCurrent = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
      hasCurrentWallpaper: false,
    });
    expect(noCurrent.some((cmd) => cmd.commandId === 'wallpaper-toggle-pause')).toBe(false);
    expect(noCurrent.some((cmd) => cmd.commandId === 'wallpaper-toggle-favorite')).toBe(false);

    const activeUnlocked = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
      hasCurrentWallpaper: true,
      wallpaperPaused: false,
      wallpaperFavorite: false,
    });
    expect(activeUnlocked.find((cmd) => cmd.commandId === 'wallpaper-toggle-pause')?.title).toBe(
      '固定当前壁纸',
    );
    expect(activeUnlocked.find((cmd) => cmd.commandId === 'wallpaper-toggle-favorite')?.title).toBe(
      '收藏当前壁纸',
    );

    const activeLockedFavorited = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'unsplash',
      hasCurrentWallpaper: true,
      wallpaperPaused: true,
      wallpaperFavorite: true,
    });
    expect(
      activeLockedFavorited.find((cmd) => cmd.commandId === 'wallpaper-toggle-pause')?.title,
    ).toBe('取消固定壁纸');
    expect(
      activeLockedFavorited.find((cmd) => cmd.commandId === 'wallpaper-toggle-favorite')?.title,
    ).toBe('取消收藏壁纸');

    const colorMode = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'color',
      hasCurrentWallpaper: true,
    });
    expect(colorMode.some((cmd) => cmd.commandId === 'wallpaper-toggle-pause')).toBe(false);
    expect(colorMode.some((cmd) => cmd.commandId === 'wallpaper-toggle-favorite')).toBe(false);
  });

  it('parses todo and focus quick-capture prefixes in Chinese and English', () => {
    expect(parseQuickCapture('todo 整理周报')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:todo',
      captureType: 'todo',
      text: '整理周报',
    });
    expect(parseQuickCapture('待办   买牛奶')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:todo',
      captureType: 'todo',
      text: '买牛奶',
    });
    expect(parseQuickCapture('FOCUS 完成发布')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:focus',
      captureType: 'focus',
      text: '完成发布',
    });
    expect(parseQuickCapture('专注 完成评审')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:focus',
      captureType: 'focus',
      text: '完成评审',
    });

    // Empty payload or missing separator should not trigger quick capture
    expect(parseQuickCapture('todo')).toBeNull();
    expect(parseQuickCapture('todo   ')).toBeNull();
    expect(parseQuickCapture('待办')).toBeNull();
    expect(parseQuickCapture('focus ')).toBeNull();
    expect(parseQuickCapture('todoist')).toBeNull();
  });

  it('parses note and 便签 quick-capture prefixes with space or colon separators', () => {
    expect(parseQuickCapture('便签 下午三点同步设计稿')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:note',
      captureType: 'note',
      text: '下午三点同步设计稿',
    });
    expect(parseQuickCapture('便签：核对发布清单')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:note',
      captureType: 'note',
      text: '核对发布清单',
    });
    expect(parseQuickCapture('note: check release notes')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:note',
      captureType: 'note',
      text: 'check release notes',
    });
    expect(parseQuickCapture('NOTE  会议纪要')).toMatchObject({
      kind: 'quick-capture',
      id: 'quick-capture:note',
      captureType: 'note',
      text: '会议纪要',
    });

    expect(parseQuickCapture('note')).toBeNull();
    expect(parseQuickCapture('note:   ')).toBeNull();
    expect(parseQuickCapture('便签')).toBeNull();
    expect(parseQuickCapture('便签：')).toBeNull();
    expect(parseQuickCapture('notebook test')).toBeNull();
  });

  it('surfaces up to 5 recentShortcuts in frecency order on empty query and hides when history is empty', () => {
    const emptyHistory = searchLocalItems('', {
      pages: samplePages,
      isEditMode: false,
      wallpaperSource: 'bing',
      launchHistory: {},
    });
    expect(emptyHistory.recentShortcuts).toEqual([]);
    expect(emptyHistory.shortcuts.length).toBeGreaterThan(0);

    const nowMs = 1_700_000_000_000;
    const withHistory = searchLocalItems('', {
      pages: samplePages,
      isEditMode: false,
      wallpaperSource: 'bing',
      launchHistory: {
        'sc-github': { count: 2, lastUsedAt: nowMs - 2 * 24 * 60 * 60 * 1000 },
        'child-mdn': { count: 8, lastUsedAt: nowMs - 10_000 },
        'child-vite': { count: 1, lastUsedAt: nowMs - 60_000 },
      },
      nowMs,
    });

    expect(withHistory.recentShortcuts.map((item) => item.shortcutId)).toEqual([
      'child-mdn',
      'sc-github',
      'child-vite',
    ]);
    // Recent items should not be duplicated in the remaining shortcuts list
    const remainingIds = new Set(withHistory.shortcuts.map((item) => item.shortcutId));
    expect(remainingIds.has('child-mdn')).toBe(false);
    expect(remainingIds.has('sc-github')).toBe(false);
    expect(remainingIds.has('child-vite')).toBe(false);
  });

  it('applies bounded frecency boost to break filtered ties without overriding exact title matches', () => {
    const nowMs = 1_700_000_000_000;
    const tiePages: LayoutItem[][] = [
      [
        {
          i: 'sc-exact',
          x: 0,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'Dev', url: 'https://dev.example.com' },
        },
        {
          i: 'sc-prefix-a',
          x: 1,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'Dev Portal', url: 'https://portal.example.com' },
        },
        {
          i: 'sc-prefix-b',
          x: 2,
          y: 0,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: { title: 'Dev Console', url: 'https://console.example.com' },
        },
      ],
    ];

    const results = searchLocalItems('dev', {
      pages: tiePages,
      isEditMode: false,
      wallpaperSource: 'bing',
      launchHistory: {
        // Heavily used prefix match must still rank below unused exact title match 'Dev',
        // but must rank above the equal-tier unused prefix match 'Dev Portal'.
        'sc-prefix-b': { count: 50, lastUsedAt: nowMs },
      },
      nowMs,
    });

    expect(results.recentShortcuts).toEqual([]);
    expect(results.shortcuts.map((item) => item.shortcutId)).toEqual([
      'sc-exact',
      'sc-prefix-b',
      'sc-prefix-a',
    ]);
  });

  it('includes state-aware toggle-zen-mode command and matches Chinese and English keywords', () => {
    const inactive = getWorkspaceCommands({
      isEditMode: false,
      isZenMode: false,
      wallpaperSource: 'bing',
    });
    const enterCmd = inactive.find((cmd) => cmd.commandId === 'toggle-zen-mode');
    expect(enterCmd).toMatchObject({
      title: '进入纯净壁纸',
      subtitle: '隐藏组件，仅保留壁纸与极简时钟',
    });

    const active = getWorkspaceCommands({
      isEditMode: false,
      isZenMode: true,
      wallpaperSource: 'bing',
    });
    expect(active.find((cmd) => cmd.commandId === 'toggle-zen-mode')?.title).toBe('退出纯净壁纸');

    for (const query of [
      '纯净壁纸',
      '切换纯净壁纸',
      '专注',
      '极简',
      '禅',
      '壁纸',
      'zen',
      'focus',
      'minimal',
      'ambient',
      '切换专注模式',
    ]) {
      const matched = searchLocalItems(query, {
        pages: samplePages,
        isEditMode: false,
        isZenMode: false,
        wallpaperSource: 'bing',
      });
      expect(matched.commands.map((cmd) => cmd.commandId)).toContain('toggle-zen-mode');
    }
  });

  it('indexes workspace names/icons and searches named workspace switch commands', () => {
    const pageMeta = [
      { name: '主页', icon: { type: 'lucide' as const, name: 'home' as const } },
      { name: '开发', icon: { type: 'lucide' as const, name: 'code' as const } },
      { name: '阅读', icon: { type: 'emoji' as const, value: '📚' } },
      { name: '' },
      { name: '设计', icon: { type: 'lucide' as const, name: 'palette' as const } },
    ];

    const { shortcuts, folders } = indexLayoutItems(samplePages, pageMeta);
    expect(shortcuts.find((item) => item.title === 'MDN Web Docs')).toMatchObject({
      pageName: '开发',
      folderTitle: '开发工具',
      pageIcon: { type: 'lucide', name: 'code' },
    });
    expect(folders.find((item) => item.title === '阅读列表')).toMatchObject({
      pageName: '阅读',
      pageIcon: { type: 'emoji', value: '📚' },
    });

    const devResults = searchLocalItems('开发', {
      pages: samplePages,
      pageMeta,
      currentPage: 0,
      isEditMode: false,
      wallpaperSource: 'bing',
    });
    const switchDev = devResults.commands.find((cmd) => cmd.commandId === 'switch-page:1');
    expect(switchDev).toMatchObject({
      title: '切换到「开发」',
      pageIndex: 1,
      pageIcon: { type: 'lucide', name: 'code' },
    });

    // Unnamed page falls back to numeric title
    const commands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
      pageCount: 5,
      pageMeta,
      currentPage: 0,
    });
    expect(commands.find((cmd) => cmd.commandId === 'switch-page:3')?.title).toBe('切换到第 4 页');
  });

  it('exposes open-shortcut-help command and matches Chinese and English help queries', () => {
    const commands = getWorkspaceCommands({
      isEditMode: false,
      wallpaperSource: 'bing',
    });
    const shortcutHelp = commands.find((cmd) => cmd.commandId === 'open-shortcut-help');
    expect(shortcutHelp).toMatchObject({
      id: 'command:open-shortcut-help',
      commandId: 'open-shortcut-help',
      title: '查看快捷键指南',
    });

    for (const query of ['快捷键', '帮助', 'shortcuts', '?']) {
      const matched = searchLocalItems(query, {
        pages: samplePages,
        isEditMode: false,
        wallpaperSource: 'bing',
      });
      expect(matched.commands.map((cmd) => cmd.commandId)).toContain('open-shortcut-help');
    }
  });
});
