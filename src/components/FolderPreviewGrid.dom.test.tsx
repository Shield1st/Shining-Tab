// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { FolderShortcutItem } from '../store/layoutStore';
import { FolderPreviewGrid } from './FolderPreviewGrid';

const LABELS = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'];

function makeItems(count: number): FolderShortcutItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `sc-${index + 1}`,
    title: LABELS[index] ?? `Site ${index + 1}`,
    url: `https://site${index + 1}.example`,
    iconMode: 'letter' as const,
  }));
}

describe('FolderPreviewGrid', () => {
  afterEach(() => {
    cleanup();
  });

  it('always renders exactly four preview slots for fewer or more than four items', () => {
    const { container, rerender } = render(<FolderPreviewGrid items={makeItems(2)} />);

    const gridTwo = container.querySelector('.grid-cols-2');
    expect(gridTwo?.children).toHaveLength(4);
    expect(container.querySelectorAll('[data-shortcut-icon-root]')).toHaveLength(2);
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.getByText('B')).toBeTruthy();

    // More than 4 items: still 4 slots, slicing to the first 4 items
    rerender(<FolderPreviewGrid items={makeItems(6)} />);
    const gridSix = container.querySelector('.grid-cols-2');
    expect(gridSix?.children).toHaveLength(4);
    expect(container.querySelectorAll('[data-shortcut-icon-root]')).toHaveLength(4);
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.getByText('D')).toBeTruthy();
    expect(screen.queryByText('E')).toBeNull();
    expect(screen.queryByText('F')).toBeNull();

    // Empty items: still 4 placeholder slots and 0 populated icons
    rerender(<FolderPreviewGrid items={[]} />);
    const gridEmpty = container.querySelector('.grid-cols-2');
    expect(gridEmpty?.children).toHaveLength(4);
    expect(container.querySelectorAll('[data-shortcut-icon-root]')).toHaveLength(0);
  });

  it('sets data-shortcut-merge-anchor only when mergeAnchor is true', () => {
    const { container, rerender } = render(<FolderPreviewGrid items={makeItems(2)} />);
    expect(container.querySelector('[data-shortcut-merge-anchor]')).toBeNull();

    rerender(<FolderPreviewGrid items={makeItems(2)} mergeAnchor />);
    const anchor = container.querySelector('[data-shortcut-merge-anchor]');
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('data-shortcut-merge-anchor')).toBe('true');
  });

  it('hides the count badge at count 0 and when showCountBadge is false', () => {
    const { container, rerender } = render(<FolderPreviewGrid items={[]} count={0} />);
    expect(container.querySelector('.rounded-full.bg-\\[var\\(--accent\\)\\]')).toBeNull();

    rerender(<FolderPreviewGrid items={makeItems(3)} count={3} showCountBadge={false} />);
    expect(container.querySelector('.rounded-full.bg-\\[var\\(--accent\\)\\]')).toBeNull();
  });

  it('renders exact count up to 99 and caps badge display at 99+', () => {
    const { rerender } = render(<FolderPreviewGrid items={makeItems(4)} count={99} />);
    expect(screen.getByText('99')).toBeTruthy();

    rerender(<FolderPreviewGrid items={makeItems(4)} count={100} />);
    expect(screen.getByText('99+')).toBeTruthy();
    expect(screen.queryByText('100')).toBeNull();
  });
});
