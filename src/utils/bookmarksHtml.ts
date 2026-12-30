import type { FolderShortcutItem, LayoutItem } from '../store/layoutStore';
import { mergeShortcutPages, normalizeShortcutUrl, type MergeSummary } from './backup';

export const INVALID_BOOKMARKS_HTML_ERROR =
  '未识别到有效书签，请选择浏览器导出的书签 HTML 文件';

export type BookmarkImportMode = 'folders' | 'flat';

export interface BookmarkLink {
  title: string;
  url: string;
  normalizedUrl: string;
}

export interface BookmarkFolderGroup {
  id: string;
  title: string;
  path: string[];
  links: BookmarkLink[];
  isRoot?: boolean;
}

export interface ParsedBookmarksHtml {
  folders: BookmarkFolderGroup[];
  totalLinks: number;
  skippedUnsupported: number;
}

export interface BookmarkImportPreview {
  selectedFolderCount: number;
  totalSelectedLinks: number;
  newLinkCount: number;
  addedFolderCount: number;
  duplicateCount: number;
  skippedFullCount: number;
  pages: LayoutItem[][];
  summary: MergeSummary;
}

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const ROOT_FOLDER_TITLE = '未分类书签';
const UNTITLED_FOLDER_TITLE = '未命名文件夹';

const parseBookmarkUrl = (rawHref: string | null): URL | null => {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase())) return null;
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
};

const findDirectChildByTag = (element: Element, tagName: string): Element | null => {
  const upper = tagName.toUpperCase();
  for (const child of Array.from(element.children)) {
    if (child.tagName.toUpperCase() === upper) return child;
  }
  return null;
};

const findNestedDlInElement = (element: Element): Element | null => {
  for (const child of Array.from(element.children)) {
    const tag = child.tagName.toUpperCase();
    if (tag === 'DL') return child;
    if (tag === 'P') {
      const insideP = findNestedDlInElement(child);
      if (insideP) return insideP;
    }
  }
  return null;
};

const findFollowingSiblingDl = (element: Element): Element | null => {
  let sibling = element.nextElementSibling;
  while (sibling) {
    const tag = sibling.tagName.toUpperCase();
    if (tag === 'DL') return sibling;
    if (tag === 'P') {
      const insideP = findNestedDlInElement(sibling);
      if (insideP) return insideP;
      sibling = sibling.nextElementSibling;
      continue;
    }
    break;
  }
  return null;
};

/**
 * Parses a standard Netscape Bookmark File Format HTML string (exported by Edge, Chrome,
 * Firefox, or Safari) using `DOMParser` with no external dependencies.
 *
 * Keeps only valid `http:` and `https:` bookmarks and collects non-empty folders along
 * with their hierarchy path.
 */
export const parseBookmarksHtml = (html: string): ParsedBookmarksHtml => {
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error(INVALID_BOOKMARKS_HTML_ERROR);
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const allDls = Array.from(doc.querySelectorAll('dl'));
  if (allDls.length === 0) {
    throw new Error(INVALID_BOOKMARKS_HTML_ERROR);
  }

  const visitedDls = new Set<Element>();
  const folders: BookmarkFolderGroup[] = [];
  let folderSeq = 0;
  let totalLinks = 0;
  let skippedUnsupported = 0;

  const walkDl = (dl: Element, path: string[]) => {
    if (visitedDls.has(dl)) return;
    visitedDls.add(dl);

    const directLinks: BookmarkLink[] = [];
    const childWork: Array<{ dl: Element; path: string[] }> = [];

    const processChildren = (container: Element) => {
      for (const child of Array.from(container.children)) {
        const tag = child.tagName.toUpperCase();

        if (tag === 'DT') {
          const heading = findDirectChildByTag(child, 'H3');
          if (heading) {
            const folderTitle = heading.textContent?.trim() || UNTITLED_FOLDER_TITLE;
            const nestedDl = findNestedDlInElement(child) ?? findFollowingSiblingDl(child);
            if (nestedDl && !visitedDls.has(nestedDl)) {
              childWork.push({ dl: nestedDl, path: [...path, folderTitle] });
            }
            continue;
          }

          const anchor = findDirectChildByTag(child, 'A');
          if (anchor) {
            const href = anchor.getAttribute('href');
            const parsedUrl = parseBookmarkUrl(href);
            if (!parsedUrl) {
              skippedUnsupported += 1;
              continue;
            }
            const url = parsedUrl.href;
            const normalizedUrl = normalizeShortcutUrl(url) ?? url.toLowerCase();
            const title = anchor.textContent?.trim() || parsedUrl.hostname;
            directLinks.push({ title, url, normalizedUrl });
            totalLinks += 1;
            continue;
          }

          // Fallback: a <DT> wrapping a <DL> without an <H3>.
          const orphanDl = findNestedDlInElement(child);
          if (orphanDl && !visitedDls.has(orphanDl)) {
            childWork.push({ dl: orphanDl, path });
          }
          continue;
        }

        if (tag === 'P') {
          processChildren(child);
          continue;
        }

        if (tag === 'DL' && !visitedDls.has(child)) {
          childWork.push({ dl: child, path });
        }
      }
    };

    processChildren(dl);

    if (directLinks.length > 0) {
      const isRoot = path.length === 0;
      const title = isRoot ? ROOT_FOLDER_TITLE : path[path.length - 1];
      folders.push({
        id: `bm-folder-${folderSeq}`,
        title,
        path: isRoot ? [ROOT_FOLDER_TITLE] : path,
        links: directLinks,
        ...(isRoot ? { isRoot: true } : {}),
      });
      folderSeq += 1;
    }

    for (const next of childWork) {
      walkDl(next.dl, next.path);
    }
  };

  for (const dl of allDls) {
    if (!visitedDls.has(dl)) {
      walkDl(dl, []);
    }
  }

  if (totalLinks === 0 || folders.length === 0) {
    throw new Error(INVALID_BOOKMARKS_HTML_ERROR);
  }

  return { folders, totalLinks, skippedUnsupported };
};

/**
 * Converts selected bookmark folders into an incoming `LayoutItem[][]` batch ready for
 * `mergeShortcutPages`. Keeps `iconMode: 'auto'` so existing favicon resolution applies.
 */
export const buildBookmarkImportPages = (
  folders: readonly BookmarkFolderGroup[],
  selectedFolderIds: ReadonlySet<string>,
  mode: BookmarkImportMode,
  idPrefix = `bm-${Date.now()}`,
): LayoutItem[][] => {
  const items: LayoutItem[] = [];

  folders.forEach((folder, folderIndex) => {
    if (!selectedFolderIds.has(folder.id) || folder.links.length === 0) return;

    if (mode === 'folders') {
      const children: FolderShortcutItem[] = folder.links.map((link, linkIndex) => ({
        id: `${idPrefix}-${folderIndex}-${linkIndex}`,
        title: link.title,
        url: link.url,
        iconMode: 'auto',
      }));
      items.push({
        i: `${idPrefix}-folder-${folderIndex}`,
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        minW: 1,
        minH: 1,
        type: 'folder',
        pinned: false,
        data: {
          title: folder.title,
          items: children,
        },
      });
      return;
    }

    folder.links.forEach((link, linkIndex) => {
      items.push({
        i: `${idPrefix}-${folderIndex}-${linkIndex}`,
        x: 0,
        y: 0,
        w: 1,
        h: 1,
        minW: 1,
        minH: 1,
        type: 'shortcut',
        pinned: false,
        data: {
          title: link.title,
          url: link.url,
          iconMode: 'auto',
        },
      });
    });
  });

  return items.length > 0 ? [items] : [];
};

/**
 * Computes an exact non-destructive merge preview against `currentPages` by delegating
 * deduplication and 16x8 grid placement to `mergeShortcutPages`.
 */
export const previewBookmarkImport = (
  currentPages: readonly (readonly LayoutItem[])[],
  folders: readonly BookmarkFolderGroup[],
  selectedFolderIds: ReadonlySet<string>,
  mode: BookmarkImportMode,
  idPrefix?: string,
): BookmarkImportPreview => {
  const selectedFolders = folders.filter((folder) => selectedFolderIds.has(folder.id));
  const totalSelectedLinks = selectedFolders.reduce((sum, folder) => sum + folder.links.length, 0);
  const incomingPages = buildBookmarkImportPages(folders, selectedFolderIds, mode, idPrefix);
  const { pages, summary } = mergeShortcutPages(currentPages, incomingPages);
  const newLinkCount = mode === 'folders' ? summary.addedFolderItems : summary.addedShortcuts;

  return {
    selectedFolderCount: selectedFolders.length,
    totalSelectedLinks,
    newLinkCount,
    addedFolderCount: summary.addedFolders,
    duplicateCount: summary.skippedDuplicates,
    skippedFullCount: summary.skippedFull,
    pages,
    summary,
  };
};

export const formatBookmarkImportResult = (
  summary: MergeSummary,
  mode: BookmarkImportMode,
): string => {
  const addedCount = mode === 'folders' ? summary.addedFolderItems : summary.addedShortcuts;
  const skippedParts: string[] = [];
  if (summary.skippedDuplicates > 0) {
    skippedParts.push(`跳过 ${summary.skippedDuplicates} 个重复`);
  }
  if (summary.skippedFull > 0) {
    const unit = mode === 'folders' ? '个文件夹' : '个快捷方式';
    skippedParts.push(`${summary.skippedFull} ${unit}因网格已满未导入`);
  }

  if (addedCount === 0) {
    if (summary.skippedFull > 0 && summary.skippedDuplicates === 0) {
      const unit = mode === 'folders' ? '个文件夹' : '个快捷方式';
      return `网格已满，未导入新书签（跳过 ${summary.skippedFull} ${unit}）。`;
    }
    const suffix = skippedParts.length > 0 ? `（${skippedParts.join('，')}）` : '';
    return `未新增书签${suffix}。`;
  }

  const head =
    mode === 'folders'
      ? `已导入 ${summary.addedFolders} 个文件夹（共 ${summary.addedFolderItems} 个书签）`
      : `已导入 ${summary.addedShortcuts} 个快捷方式`;
  const tail = skippedParts.length > 0 ? `，${skippedParts.join('，')}` : '';
  return `${head}${tail}。`;
};
