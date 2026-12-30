// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { ShortcutWidget } from '../widgets/ShortcutWidget';
import { ShortcutGlyph } from './ShortcutGlyph';
import { ShortcutIcon } from './ShortcutIcon';
import { FolderPreviewGrid } from './FolderPreviewGrid';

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

  it('renders custom text badges with clamped characters, dynamic scaling, and preset background', () => {
    const { container } = render(
      <ShortcutIcon
        title="Build Pipeline"
        url="https://ci.example.com"
        iconMode="text"
        iconText="CI/CD"
        iconBgColor="emerald"
      />,
    );

    const badge = container.querySelector('[data-icon-mode="text"]') as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.textContent).toBe('CI/C');
    expect(badge.className).toContain('from-emerald-400');
    expect(badge.querySelector('span')?.className).toContain('text-[0.54em]');
  });

  it('renders emoji mode with glass backdrop by default or preset tint when selected', () => {
    const glassRender = render(
      <ShortcutIcon title="Reading" iconMode="emoji" iconEmoji="📚" />,
    );
    const glassEmoji = glassRender.container.querySelector('[data-icon-mode="emoji"]') as HTMLElement;
    expect(glassEmoji).not.toBeNull();
    expect(glassEmoji.textContent).toBe('📚');
    expect(glassEmoji.className).toContain('backdrop-blur-md');

    const tintedRender = render(
      <ShortcutIcon title="Reading" iconMode="emoji" iconEmoji="🚀" iconBgColor="rose" />,
    );
    const tintedEmoji = tintedRender.container.querySelector('[data-icon-mode="emoji"]') as HTMLElement;
    expect(tintedEmoji.className).toContain('from-rose-400');
  });

  it('keeps legacy letter mode rendering identically and forwards custom icons in FolderPreviewGrid', () => {
    const letterRender = render(
      <ShortcutIcon title="GitHub" iconMode="letter" />,
    );
    expect(letterRender.container.textContent).toBe('G');
    expect(letterRender.container.querySelector('[data-icon-mode]')).toBeNull();

    const previewRender = render(
      <FolderPreviewGrid
        items={[
          {
            id: 's1',
            title: 'Build',
            url: 'https://ci.example.com',
            iconMode: 'text',
            iconText: 'CI',
            iconBgColor: 'indigo',
          },
          {
            id: 's2',
            title: 'Books',
            url: 'https://books.example.com',
            iconMode: 'emoji',
            iconEmoji: '📚',
          },
        ]}
      />,
    );
    expect(previewRender.container.querySelector('[data-icon-mode="text"]')?.textContent).toBe('CI');
    expect(previewRender.container.querySelector('[data-icon-mode="emoji"]')?.textContent).toBe('📚');
  });

  it('sanitizes ShortcutWidget href, sets rel="noopener noreferrer", and blocks unsafe schemes', () => {
    useLayoutStore.setState((state) => ({
      isEditMode: false,
      general: { ...state.general, openInNewTab: true },
    }));

    const safeRender = render(
      <ShortcutWidget data={{ title: 'GitHub', url: 'https://github.com' }} />,
    );
    const safeAnchor = safeRender.container.querySelector('a') as HTMLAnchorElement;
    expect(safeAnchor.getAttribute('href')).toBe('https://github.com');
    expect(safeAnchor.getAttribute('target')).toBe('_blank');
    expect(safeAnchor.getAttribute('rel')).toBe('noopener noreferrer');
    safeRender.unmount();

    for (const unsafeUrl of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd']) {
      const unsafeRender = render(
        <ShortcutWidget data={{ title: 'Unsafe', url: unsafeUrl }} />,
      );
      const unsafeAnchor = unsafeRender.container.querySelector('a') as HTMLAnchorElement;
      expect(unsafeAnchor.getAttribute('href')).toBeNull();
      const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      fireEvent(unsafeAnchor, clickEvent);
      expect(clickEvent.defaultPrevented).toBe(true);
      unsafeRender.unmount();
    }
  });

  it('ignores SVG and non-image base64Icon values in ShortcutIcon and falls back to letter avatar', () => {
    const svgRender = render(
      <ShortcutIcon
        title="Vector"
        iconMode="manual"
        base64Icon="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4="
      />,
    );
    expect(svgRender.container.querySelector('img')).toBeNull();
    expect(svgRender.container.textContent).toBe('V');
    svgRender.unmount();

    const htmlRender = render(
      <ShortcutIcon
        title="Payload"
        iconMode="manual"
        base64Icon="data:text/html;base64,PGgxPkhlbGxvPC9oMT4="
      />,
    );
    expect(htmlRender.container.querySelector('img')).toBeNull();
    expect(htmlRender.container.textContent).toBe('P');
    htmlRender.unmount();

    const pngRender = render(
      <ShortcutIcon
        title="Raster"
        iconMode="manual"
        base64Icon="data:image/png;base64,iVBORw0KGgo="
      />,
    );
    const img = pngRender.container.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe('data:image/png;base64,iVBORw0KGgo=');
  });
});
