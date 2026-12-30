// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
import { WidgetContainer } from './WidgetContainer';
import { DeletePageDialog } from './DeletePageDialog';
import { ShortcutFolderPanel } from './ShortcutFolderPanel';
import { ShortcutIcon } from './ShortcutIcon';
import { ShortcutGlyph } from './ShortcutGlyph';
import { FolderPreviewGrid } from './FolderPreviewGrid';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isZenMode: false,
      isDeletePageDialogOpen: false,
      openFolderId: null,
      currentPage: 0,
      pages: [
        [
          {
            i: 'folder-1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: {
              title: '常用',
              items: [
                { id: 'sc-1', title: 'GitHub', url: 'https://github.com', iconMode: 'letter' },
              ],
            },
          },
        ],
        [
          {
            i: 'shortcut-p2',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'Docs', url: 'https://docs.example.com' },
          },
        ],
      ],
      ...overrides,
    },
    true,
  );
}

describe('CSS animated presence and clsx class composition', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetOverlayStackForTests();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    resetOverlayStackForTests();
    resetStore();
    vi.restoreAllMocks();
  });

  it('composes mutually exclusive ring classes in WidgetContainer across transparent, glass, and edit modes', () => {
    const { container, rerender } = render(
      <WidgetContainer id="clock-1" type="clock" transparent>
        <div>Content</div>
      </WidgetContainer>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('bg-transparent');
    expect(root.className).toContain('ring-0');
    expect(root.className).not.toContain('ring-1');
    expect(root.className).not.toContain('ring-2');

    act(() => {
      useLayoutStore.getState().setEditMode(true);
    });
    rerender(
      <WidgetContainer id="clock-1" type="clock" transparent>
        <div>Content</div>
      </WidgetContainer>,
    );
    expect(root.className).toContain('ring-2');
    expect(root.className).toContain('ring-[var(--accent)]');
    expect(root.className).not.toContain('ring-0');
    expect(root.className).not.toContain('ring-1');

    // Exiting edit mode keeps action buttons mounted briefly for exit transition then unmounts
    expect(screen.getByTitle('删除')).toBeTruthy();
    act(() => {
      useLayoutStore.getState().setEditMode(false);
    });
    expect(screen.getByTitle('删除')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByTitle('删除')).toBeNull();
  });

  it('delays DeletePageDialog unmount until exit transition completes', () => {
    resetStore({ isDeletePageDialogOpen: true, currentPage: 1 });
    render(<DeletePageDialog />);

    expect(screen.getByRole('dialog', { name: '删除页面' })).toBeTruthy();

    act(() => {
      useLayoutStore.setState({ isDeletePageDialogOpen: false });
    });
    // Still mounted while exiting
    expect(screen.getByRole('dialog', { name: '删除页面' })).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByRole('dialog', { name: '删除页面' })).toBeNull();
  });

  it('keeps ShortcutFolderPanel content visible during exit transition and unmounts afterward', () => {
    resetStore({ openFolderId: 'folder-1' });
    render(<ShortcutFolderPanel />);

    expect(screen.getByRole('dialog', { name: '常用' })).toBeTruthy();

    act(() => {
      useLayoutStore.setState({ openFolderId: null });
    });
    // Retains folder title and dialog while zooming out
    expect(screen.getByRole('dialog', { name: '常用' })).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('omits conflicting default classes in ShortcutIcon, ShortcutGlyph, and FolderPreviewGrid when callers pass overrides', () => {
    const { container: iconContainer } = render(
      <ShortcutIcon
        title="GitHub"
        iconMode="letter"
        className="h-8 w-8 rounded-lg"
        letterClassName="rounded-lg text-sm font-semibold shadow-none"
      />,
    );
    const iconRoot = iconContainer.querySelector('[data-shortcut-icon-root]') as HTMLElement;
    const iconInner = iconRoot.firstElementChild as HTMLElement;
    expect(iconRoot.className).toContain('rounded-lg');
    expect(iconRoot.className).not.toContain('rounded-xl');
    expect(iconInner.className).toContain('rounded-lg');
    expect(iconInner.className).not.toContain('rounded-xl');
    expect(iconInner.className).toContain('shadow-none');
    expect(iconInner.className).not.toContain('shadow-sm');

    const { container: glyphContainer } = render(
      <ShortcutGlyph
        title="Bilibili"
        iconMode="letter"
        iconClassName="h-12 w-12"
        iconLetterClassName="text-[1.45rem] font-bold"
        labelContainerClassName="bg-white/55 dark:bg-black/28"
        labelMaxWidthClassName="max-w-[72px]"
      />,
    );
    const glyphIconRoot = glyphContainer.querySelector('[data-shortcut-icon-root]') as HTMLElement;
    const glyphIconInner = glyphIconRoot.firstElementChild as HTMLElement;
    expect(glyphIconRoot.className).toContain('h-12');
    expect(glyphIconRoot.className).toContain('w-12');
    expect(glyphIconRoot.className).not.toContain('h-[var(--icon-size)]');
    expect(glyphIconRoot.className).not.toContain('w-[var(--icon-size)]');
    expect(glyphIconInner.className).toContain('text-[1.45rem]');
    expect(glyphIconInner.className).not.toContain('text-2xl');

    const labelSpan = screen.getByTitle('Bilibili');
    const labelPill = labelSpan.parentElement as HTMLElement;
    expect(labelSpan.className).toContain('max-w-[72px]');
    expect(labelSpan.className).not.toContain('max-w-[80px]');
    expect(labelPill.className).toContain('bg-white/55');
    expect(labelPill.className).toContain('dark:bg-black/28');
    expect(labelPill.className).not.toContain('bg-white/40');
    expect(labelPill.className).not.toContain('dark:bg-black/30');

    const { container: folderContainer } = render(
      <FolderPreviewGrid
        items={[{ id: '1', title: 'GitHub', url: 'https://github.com', iconMode: 'letter' }]}
        shellClassName="h-full w-full rounded-[var(--icon-radius)] shadow-[0_22px_46px_rgba(99,102,241,0.28)]"
        gridClassName="gap-[0.24rem] p-[0.32rem]"
        slotClassName="rounded-[0.45rem] p-[0.12rem]"
        iconClassName="rounded-[0.35rem]"
      />,
    );
    const shell = folderContainer.firstElementChild?.firstElementChild as HTMLElement;
    const grid = shell.lastElementChild as HTMLElement;
    const firstSlot = grid.firstElementChild as HTMLElement;
    const firstSlotIcon = firstSlot.querySelector('[data-shortcut-icon-root]') as HTMLElement;

    expect(shell.className).toContain('rounded-[var(--icon-radius)]');
    expect(shell.className).not.toContain('rounded-[1.55rem]');
    expect(shell.className).toContain('shadow-[0_22px_46px_rgba(99,102,241,0.28)]');
    expect(shell.className).not.toContain('shadow-[0_20px_32px_rgba(15,23,42,0.18)');

    expect(grid.className).toContain('gap-[0.24rem]');
    expect(grid.className).toContain('p-[0.32rem]');
    expect(grid.className).not.toContain('gap-1.5');
    expect(grid.className).not.toContain('p-[0.5rem]');

    expect(firstSlot.className).toContain('rounded-[0.45rem]');
    expect(firstSlot.className).toContain('p-[0.12rem]');
    expect(firstSlot.className).not.toContain('rounded-[0.9rem]');
    expect(firstSlot.className).not.toContain('p-[0.22rem]');

    expect(firstSlotIcon.className).toContain('rounded-[0.35rem]');
    expect(firstSlotIcon.className).not.toContain('rounded-[0.75rem]');
    expect(firstSlotIcon.className).not.toContain('rounded-xl');
  });
});
