// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutStore, type FolderShortcutItem } from '../store/layoutStore';
import { resetOverlayStackForTests } from '../utils/overlayGuard';
import { FolderWidget } from './FolderWidget';

const initialLayoutState = useLayoutStore.getState();

function makeItems(count: number): FolderShortcutItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `sc-${index + 1}`,
    title: `App ${index + 1}`,
    url: `https://app${index + 1}.example`,
    iconMode: 'letter' as const,
    iconText: String(index + 1),
  }));
}

function resetStore(overrides: Partial<ReturnType<typeof useLayoutStore.getState>> = {}) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      hasHydrated: true,
      isEditMode: false,
      openFolderId: null,
      appearance: {
        ...initialLayoutState.appearance,
        showLabels: true,
      },
      ...overrides,
    },
    true,
  );
}

describe('FolderWidget', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    resetStore();
    vi.restoreAllMocks();
  });

  it('toggles openFolderId between the folder id and null on click', () => {
    render(<FolderWidget id="folder-1" data={{ title: '工作区', items: makeItems(2) }} />);

    const button = screen.getByRole('button');
    expect(button.dataset.folderOriginId).toBe('folder-1');
    expect(useLayoutStore.getState().openFolderId).toBeNull();

    fireEvent.click(button);
    expect(useLayoutStore.getState().openFolderId).toBe('folder-1');

    fireEvent.click(button);
    expect(useLayoutStore.getState().openFolderId).toBeNull();
  });

  it('renders fallback title "文件夹" when title is omitted or blank', () => {
    const { rerender } = render(<FolderWidget id="folder-1" data={{ items: [] }} />);
    expect(screen.getByText('文件夹')).toBeTruthy();

    rerender(<FolderWidget id="folder-1" data={{ title: '   ', items: [] }} />);
    expect(screen.getByText('文件夹')).toBeTruthy();

    rerender(<FolderWidget id="folder-1" data={{ title: ' 开发工具 ', items: [] }} />);
    expect(screen.getByText('开发工具')).toBeTruthy();
  });

  it('conditionally renders the label when appearance.showLabels changes', () => {
    const { container } = render(
      <FolderWidget id="folder-1" data={{ title: '工作区', items: makeItems(2) }} />,
    );

    expect(container.querySelector('[data-shortcut-label]')?.textContent).toBe('工作区');

    act(() => {
      useLayoutStore.setState((state) => ({
        appearance: { ...state.appearance, showLabels: false },
      }));
    });
    expect(container.querySelector('[data-shortcut-label]')).toBeNull();

    act(() => {
      useLayoutStore.setState((state) => ({
        appearance: { ...state.appearance, showLabels: true },
      }));
    });
    expect(container.querySelector('[data-shortcut-label]')?.textContent).toBe('工作区');
  });

  it('shows the count badge only when item count exceeds 4', () => {
    const { container, rerender } = render(
      <FolderWidget id="folder-1" data={{ title: '工作区', items: makeItems(4) }} />,
    );
    expect(container.querySelectorAll('[data-shortcut-icon-root]')).toHaveLength(4);
    expect(screen.queryByText('4')).toBeNull();
    expect(container.querySelector('.rounded-full.bg-\\[var\\(--accent\\)\\]')).toBeNull();

    rerender(<FolderWidget id="folder-1" data={{ title: '工作区', items: makeItems(5) }} />);
    const badge = container.querySelector('.rounded-full.bg-\\[var\\(--accent\\)\\]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe('5');
  });
});
