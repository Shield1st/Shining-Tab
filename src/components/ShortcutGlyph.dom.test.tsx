// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { ShortcutWidget } from '../widgets/ShortcutWidget';
import { ShortcutGlyph } from './ShortcutGlyph';

const initialLayoutState = useLayoutStore.getState();

function resetStore(overrides?: Partial<typeof initialLayoutState.appearance>) {
  useLayoutStore.setState(
    {
      ...initialLayoutState,
      appearance: {
        ...initialLayoutState.appearance,
        showLabels: true,
        labelStyle: 'auto',
        ...overrides,
      },
    },
    true,
  );
  document.documentElement.removeAttribute('data-label-pill');
}

describe('ShortcutGlyph label height and flex-shrink protection', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    cleanup();
    resetStore();
  });

  it('omits h-full on the root flex column and marks wallpaper label non-shrinking', () => {
    const { container } = render(
      <ShortcutGlyph title="哔哩哔哩" url="https://www.bilibili.com" labelVariant="wallpaper" />,
    );

    const root = container.firstElementChild as HTMLElement;
    const label = container.querySelector('[data-shortcut-label]') as HTMLElement;

    expect(root).not.toBeNull();
    expect(root.classList.contains('flex')).toBe(true);
    expect(root.classList.contains('flex-col')).toBe(true);
    expect(root.classList.contains('h-full')).toBe(false);

    expect(label).not.toBeNull();
    expect(label.classList.contains('shining-label')).toBe(true);
    expect(label.classList.contains('shrink-0')).toBe(true);
    expect(label.textContent).toBe('哔哩哔哩');
  });

  it('keeps wallpaper label non-shrinking without h-full in pill label mode', () => {
    resetStore({ labelStyle: 'pill' });
    document.documentElement.setAttribute('data-label-pill', 'true');

    const { container } = render(
      <ShortcutGlyph title="GitHub" url="https://github.com" labelVariant="wallpaper" />,
    );

    const root = container.firstElementChild as HTMLElement;
    const label = container.querySelector('[data-shortcut-label]') as HTMLElement;

    expect(root.classList.contains('h-full')).toBe(false);
    expect(label).not.toBeNull();
    expect(label.classList.contains('shining-label')).toBe(true);
    expect(label.classList.contains('shrink-0')).toBe(true);
    expect(document.documentElement.getAttribute('data-label-pill')).toBe('true');
  });

  it('hides wallpaper label when showLabels is false while keeping surface variant intact', () => {
    resetStore({ showLabels: false });

    const wallpaperRender = render(
      <ShortcutGlyph title="知乎" url="https://www.zhihu.com" labelVariant="wallpaper" />,
    );
    expect(wallpaperRender.container.querySelector('[data-shortcut-label]')).toBeNull();

    const surfaceRender = render(
      <ShortcutGlyph title="知乎" url="https://www.zhihu.com" labelVariant="surface" />,
    );
    const surfaceRoot = surfaceRender.container.firstElementChild as HTMLElement;
    expect(surfaceRoot.classList.contains('h-full')).toBe(false);
    expect(surfaceRender.getByText('知乎').classList.contains('truncate')).toBe(true);
  });

  it('renders inside ShortcutWidget with an outer h-full cell wrapper and unconstrained inner ShortcutGlyph', () => {
    const { container } = render(
      <ShortcutWidget data={{ title: '掘金', url: 'https://juejin.cn' }} />,
    );

    const anchor = container.querySelector('a') as HTMLElement;
    const glyphRoot = anchor.firstElementChild as HTMLElement;
    const label = anchor.querySelector('[data-shortcut-label]') as HTMLElement;

    expect(anchor.classList.contains('h-full')).toBe(true);
    expect(anchor.classList.contains('flex-col')).toBe(true);
    expect(anchor.classList.contains('justify-center')).toBe(true);

    expect(glyphRoot.classList.contains('flex')).toBe(true);
    expect(glyphRoot.classList.contains('flex-col')).toBe(true);
    expect(glyphRoot.classList.contains('h-full')).toBe(false);

    expect(label).not.toBeNull();
    expect(label.classList.contains('shining-label')).toBe(true);
    expect(label.classList.contains('shrink-0')).toBe(true);
  });
});
