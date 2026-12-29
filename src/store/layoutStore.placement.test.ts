// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { useLayoutStore, type LayoutItem } from './layoutStore';
import { useToastStore } from './toastStore';

const toastMessages = () => useToastStore.getState().toasts.map((item) => item.message);

function fillPageWithSquares(): LayoutItem[] {
  return Array.from({ length: 32 }, (_, index) => ({
    i: index === 0 ? 'clock' : `item-${index}`,
    x: (index % 8) * 2,
    y: Math.floor(index / 8) * 2,
    w: 2,
    h: 2,
    type: index === 0 ? 'clock' : 'shortcut',
  }));
}

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
  useLayoutStore.setState({ pages: [[]], currentPage: 0 });
});

describe('layoutStore placement actions', () => {
  it('changeVariant resizes and stores the variant when there is room', () => {
    useLayoutStore.setState({
      pages: [[{ i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock' }]],
    });

    useLayoutStore.getState().changeVariant('clock', 'wide', 4, 2);

    expect(useLayoutStore.getState().pages[0][0]).toMatchObject({
      w: 4,
      h: 2,
      data: { variant: 'wide' },
    });
    expect(toastMessages()).toEqual([]);
  });

  it('changeVariant keeps pages unchanged and toasts when nothing fits', () => {
    useLayoutStore.setState({ pages: [fillPageWithSquares()] });
    const before = JSON.stringify(useLayoutStore.getState().pages);

    useLayoutStore.getState().changeVariant('clock', 'wide', 4, 2);

    expect(JSON.stringify(useLayoutStore.getState().pages)).toBe(before);
    expect(toastMessages()).toContain('当前页空间不足，无法切换为该样式');
  });

  it('addItem returns false and toasts when the page is full', () => {
    const fullPage = Array.from({ length: 128 }, (_, index) => ({
      i: `cell-${index}`,
      x: index % 16,
      y: Math.floor(index / 16),
      w: 1,
      h: 1,
      type: 'shortcut',
    }));
    useLayoutStore.setState({ pages: [fullPage] });

    const added = useLayoutStore.getState().addItem({
      i: 'new-shortcut',
      x: Infinity,
      y: Infinity,
      w: 1,
      h: 1,
      type: 'shortcut',
    });

    expect(added).toBe(false);
    expect(useLayoutStore.getState().pages[0]).toHaveLength(128);
    expect(toastMessages()).toContain('当前页已满，请新建页面');
  });
});
