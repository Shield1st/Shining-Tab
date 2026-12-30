// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { GRID_COLS, GRID_ROWS } from '../layout/placement';
import type { LayoutItem } from '../store/layoutStore';
import {
  buildBookmarkImportPages,
  formatBookmarkImportResult,
  INVALID_BOOKMARKS_HTML_ERROR,
  parseBookmarksHtml,
  previewBookmarkImport,
} from './bookmarksHtml';

const SAMPLE_NETSCAPE_HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file. -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1700000000" PERSONAL_TOOLBAR_FOLDER="true">书签栏</H3>
  <DL><p>
    <DT><A HREF="https://github.com/">GitHub</A>
    <DT><A HREF="https://news.ycombinator.com/"></A>
    <DT><A HREF="javascript:alert(1)">Bookmarklet</A>
    <DT><A HREF="chrome://settings">Chrome Settings</A>
    <DT><A HREF="edge://favorites">Edge Favorites</A>
    <DT><A HREF="about:blank">About Blank</A>
    <DT><A HREF="data:text/html,<h1>Hi</h1>">Data Link</A>
    <DT><H3 ADD_DATE="1700000001">开发工具</H3>
    <DL><p>
      <DT><A HREF="https://developer.mozilla.org/zh-CN/">MDN Web Docs</A>
      <DT><A HREF="http://vite.dev">Vite</A>
      <DT><H3 ADD_DATE="1700000002">空文件夹</H3>
      <DL><p>
        <DT><A HREF="javascript:void(0)">Only Script</A>
      </DL><p>
    </DL><p>
  </DL><p>
  <DT><A HREF="https://example.com/root">Root Link</A>
</DL><p>`;

describe('parseBookmarksHtml', () => {
  it('parses nested Netscape folders, filters unsafe schemes, and falls back to hostname for empty titles', () => {
    const parsed = parseBookmarksHtml(SAMPLE_NETSCAPE_HTML);

    expect(parsed.totalLinks).toBe(5);
    expect(parsed.skippedUnsupported).toBe(6);
    expect(parsed.folders.map((folder) => ({ title: folder.title, path: folder.path, count: folder.links.length }))).toEqual([
      { title: '未分类书签', path: ['未分类书签'], count: 1 },
      { title: '书签栏', path: ['书签栏'], count: 2 },
      { title: '开发工具', path: ['书签栏', '开发工具'], count: 2 },
    ]);

    const barFolder = parsed.folders.find((folder) => folder.title === '书签栏');
    expect(barFolder?.links).toEqual([
      { title: 'GitHub', url: 'https://github.com/', normalizedUrl: 'https://github.com' },
      {
        title: 'news.ycombinator.com',
        url: 'https://news.ycombinator.com/',
        normalizedUrl: 'https://news.ycombinator.com',
      },
    ]);

    const devFolder = parsed.folders.find((folder) => folder.title === '开发工具');
    expect(devFolder?.links.map((link) => link.url)).toEqual([
      'https://developer.mozilla.org/zh-CN/',
      'http://vite.dev/',
    ]);
  });

  it('supports closed </DT> followed by sibling <DL> elements', () => {
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL>
        <DT><H3>阅读</H3></DT>
        <DL>
          <DT><A HREF="https://www.wikipedia.org">Wikipedia</A></DT>
        </DL>
      </DL>`;
    const parsed = parseBookmarksHtml(html);
    expect(parsed.folders).toHaveLength(1);
    expect(parsed.folders[0].title).toBe('阅读');
    expect(parsed.folders[0].links).toHaveLength(1);
    expect(parsed.folders[0].links[0].title).toBe('Wikipedia');
  });

  it('rejects empty, malformed, non-bookmark HTML, or files with only unsafe schemes', () => {
    expect(() => parseBookmarksHtml('')).toThrow(INVALID_BOOKMARKS_HTML_ERROR);
    expect(() => parseBookmarksHtml('   ')).toThrow(INVALID_BOOKMARKS_HTML_ERROR);
    expect(() =>
      parseBookmarksHtml('<html><body><a href="https://example.com">Not bookmarks</a></body></html>'),
    ).toThrow(INVALID_BOOKMARKS_HTML_ERROR);
    expect(() =>
      parseBookmarksHtml('<DL><DT><A HREF="javascript:void(0)">JS</A><DT><A HREF="chrome://flags">Flags</A></DL>'),
    ).toThrow(INVALID_BOOKMARKS_HTML_ERROR);
  });
});

describe('buildBookmarkImportPages & previewBookmarkImport', () => {
  const existingPages: LayoutItem[][] = [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      {
        i: 'sc-gh',
        x: 2,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
        data: { title: 'GitHub', url: 'https://GITHUB.com' },
      },
    ],
  ];

  it('maps selected folders into folder items in folders mode and deduplicates URLs', () => {
    const parsed = parseBookmarksHtml(SAMPLE_NETSCAPE_HTML);
    const selected = new Set(parsed.folders.map((folder) => folder.id));

    const preview = previewBookmarkImport(existingPages, parsed.folders, selected, 'folders', 'test');

    expect(preview.selectedFolderCount).toBe(3);
    expect(preview.totalSelectedLinks).toBe(5);
    expect(preview.duplicateCount).toBe(1); // GitHub matches https://GITHUB.com
    expect(preview.newLinkCount).toBe(4);
    expect(preview.addedFolderCount).toBe(3);
    expect(preview.skippedFullCount).toBe(0);

    const addedFolders = preview.pages[0].filter((item) => item.type === 'folder');
    expect(addedFolders).toHaveLength(3);
    expect(addedFolders.every((folder) => folder.data?.items?.every((child) => child.iconMode === 'auto'))).toBe(true);
    // Existing clock widget and shortcut are preserved untouched.
    expect(preview.pages[0].some((item) => item.i === 'clock')).toBe(true);
    expect(preview.pages[0].some((item) => item.i === 'sc-gh')).toBe(true);
  });

  it('maps selected folders into standalone shortcuts in flat mode and respects folder selection', () => {
    const parsed = parseBookmarksHtml(SAMPLE_NETSCAPE_HTML);
    const devFolder = parsed.folders.find((folder) => folder.title === '开发工具')!;
    const selected = new Set([devFolder.id]);

    const built = buildBookmarkImportPages(parsed.folders, selected, 'flat', 'flat-test');
    expect(built).toHaveLength(1);
    expect(built[0]).toHaveLength(2);
    expect(built[0].every((item) => item.type === 'shortcut' && item.data?.iconMode === 'auto')).toBe(true);

    const preview = previewBookmarkImport(existingPages, parsed.folders, selected, 'flat', 'flat-test');
    expect(preview.newLinkCount).toBe(2);
    expect(preview.duplicateCount).toBe(0);
    expect(preview.addedFolderCount).toBe(0);
    expect(preview.pages[0].filter((item) => item.type === 'shortcut')).toHaveLength(3);
  });

  it('reports skipped items cleanly when the 5-page 16x8 grid is completely full', () => {
    const fullPage = (pageIdx: number): LayoutItem[] => {
      const items: LayoutItem[] = [];
      for (let y = 0; y < GRID_ROWS; y += 1) {
        for (let x = 0; x < GRID_COLS; x += 1) {
          items.push({
            i: `cell-${pageIdx}-${x}-${y}`,
            x,
            y,
            w: 1,
            h: 1,
            type: 'shortcut',
            pinned: false,
            data: { title: `Site ${pageIdx}-${x}-${y}`, url: `https://s-${pageIdx}-${x}-${y}.example` },
          });
        }
      }
      return items;
    };
    const fiveFullPages = [0, 1, 2, 3, 4].map(fullPage);
    // Free exactly 1 slot on page 4.
    fiveFullPages[4].pop();

    const html = `<DL>
      <DT><H3>Work</H3>
      <DL>
        <DT><A HREF="https://one.example">One</A>
        <DT><A HREF="https://two.example">Two</A>
        <DT><A HREF="https://three.example">Three</A>
      </DL>
    </DL>`;
    const parsed = parseBookmarksHtml(html);
    const selected = new Set(parsed.folders.map((folder) => folder.id));

    const preview = previewBookmarkImport(fiveFullPages, parsed.folders, selected, 'flat', 'full');
    expect(preview.newLinkCount).toBe(1);
    expect(preview.skippedFullCount).toBe(2);
    expect(formatBookmarkImportResult(preview.summary, 'flat')).toBe(
      '已导入 1 个快捷方式，2 个快捷方式因网格已满未导入。',
    );
  });
});
