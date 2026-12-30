// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { ShortcutWidget } from '../widgets/ShortcutWidget';
import { AddShortcutModal } from './AddShortcutModal';
import { ShortcutFolderPanel } from './ShortcutFolderPanel';
import { WidgetContainer } from './WidgetContainer';

const initialLayoutState = useLayoutStore.getState();

describe('Chinese fallback copy, accessible icon buttons, and dark folder close contrast', () => {
  beforeEach(() => {
    useLayoutStore.setState(
      {
        ...initialLayoutState,
        hasHydrated: true,
        isEditMode: false,
        isAddShortcutOpen: false,
        openFolderId: null,
      },
      true,
    );
  });

  afterEach(() => {
    cleanup();
    useLayoutStore.setState(initialLayoutState, true);
  });

  it('uses Simplified Chinese fallback title in ShortcutWidget when title is omitted', () => {
    render(<ShortcutWidget data={{ url: 'https://example.com' }} />);
    expect(screen.getByText('新快捷方式')).toBeTruthy();
    expect(screen.queryByText('New Site')).toBeNull();
  });

  it('gives AddShortcutModal close button type="button", title="关闭", and aria-label="关闭"', () => {
    useLayoutStore.setState({ isAddShortcutOpen: true });
    render(<AddShortcutModal />);

    const closeButton = screen.getByRole('button', { name: '关闭' }) as HTMLButtonElement;
    expect(closeButton.type).toBe('button');
    expect(closeButton.getAttribute('title')).toBe('关闭');
    expect(closeButton.getAttribute('aria-label')).toBe('关闭');
  });

  it('gives WidgetContainer edit-mode delete button type="button", title="删除", and aria-label="删除"', () => {
    useLayoutStore.setState({ isEditMode: true });
    render(
      <WidgetContainer id="clock-1" type="clock">
        <div>Clock</div>
      </WidgetContainer>,
    );

    const deleteButton = screen.getByRole('button', { name: '删除' }) as HTMLButtonElement;
    expect(deleteButton.type).toBe('button');
    expect(deleteButton.getAttribute('title')).toBe('删除');
    expect(deleteButton.getAttribute('aria-label')).toBe('删除');
  });

  it('gives ShortcutFolderPanel close button dark:text-zinc-300 and aria-label="关闭文件夹"', () => {
    useLayoutStore.setState({
      pages: [
        [
          {
            i: 'folder-1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'folder',
            data: { title: '常用', items: [] },
          },
        ],
      ],
      currentPage: 0,
      openFolderId: 'folder-1',
    });

    render(<ShortcutFolderPanel />);

    const closeButton = screen.getByRole('button', { name: '关闭文件夹' }) as HTMLButtonElement;
    expect(closeButton.type).toBe('button');
    expect(closeButton.getAttribute('title')).toBe('关闭文件夹');
    expect(closeButton.className).toContain('dark:text-zinc-300');
  });
});
