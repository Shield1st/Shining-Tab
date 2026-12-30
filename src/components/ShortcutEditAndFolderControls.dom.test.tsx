// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { WidgetContainer } from './WidgetContainer';
import { AddWidgetMenu } from './AddWidgetMenu';

const initialLayoutState = useLayoutStore.getState();

function resetStore() {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      isAddShortcutOpen: false,
      editingWidgetId: null,
      editingFolderShortcut: null,
      openFolderId: null,
      pendingFolderRenameId: null,
      pendingShortcutFolderId: null,
      currentPage: 0,
      pages: [
        [
          {
            i: 'shortcut-1',
            x: 1,
            y: 1,
            w: 1,
            h: 1,
            type: 'shortcut',
            data: { title: 'GitHub', url: 'https://github.com', iconMode: 'letter' },
          },
          {
            i: 'clock-1',
            x: 3,
            y: 1,
            w: 2,
            h: 2,
            type: 'clock',
            data: { variant: 'default' },
          },
          {
            i: 'folder-1',
            x: 6,
            y: 1,
            w: 1,
            h: 1,
            type: 'folder',
            data: { title: '工具', items: [] },
          },
        ],
      ],
    },
    true,
  );
  localStorage.clear();
}

describe('WidgetContainer shortcut edit button & AddWidgetMenu folder creation', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetStore();
    vi.restoreAllMocks();
  });

  it('renders widget-edit button only for shortcut items in Edit Mode and opens AddShortcutModal', () => {
    useLayoutStore.setState({ isEditMode: true });

    render(
      <WidgetContainer id="shortcut-1" type="shortcut">
        <div>GitHub</div>
      </WidgetContainer>,
    );

    const editBtn = screen.getByTestId('widget-edit');
    expect(editBtn.getAttribute('title')).toBe('编辑快捷方式');
    fireEvent.click(editBtn);

    const state = useLayoutStore.getState();
    expect(state.isAddShortcutOpen).toBe(true);
    expect(state.editingWidgetId).toBe('shortcut-1');
    expect(state.editingFolderShortcut).toBeNull();

    // Folders and non-shortcut widgets do not render widget-edit
    cleanup();
    render(
      <WidgetContainer id="folder-1" type="folder">
        <div>Folder</div>
      </WidgetContainer>,
    );
    expect(screen.queryByTestId('widget-edit')).toBeNull();

    cleanup();
    render(
      <WidgetContainer id="clock-1" type="clock">
        <div>Clock</div>
      </WidgetContainer>,
    );
    expect(screen.queryByTestId('widget-edit')).toBeNull();
  });

  it('creates an empty folder on the current page from AddWidgetMenu and opens it ready to rename', () => {
    const onClose = vi.fn();
    render(<AddWidgetMenu onClose={onClose} />);

    fireEvent.click(screen.getByTestId('add-folder-button'));

    const state = useLayoutStore.getState();
    const createdFolder = state.pages[0].find(
      (item) => item.type === 'folder' && item.i !== 'folder-1',
    );
    expect(createdFolder).toBeDefined();
    expect(createdFolder?.data?.title).toBe('新建文件夹');
    expect(createdFolder?.data?.items).toEqual([]);
    expect(state.openFolderId).toBe(createdFolder?.i);
    expect(state.pendingFolderRenameId).toBe(createdFolder?.i);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
