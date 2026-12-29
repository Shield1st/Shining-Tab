import { describe, expect, it } from 'vitest';
import type { LayoutItem } from '../store/layoutStore';
import {
  extractHostname,
  getWorkspaceCommands,
  indexLayoutItems,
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
});
