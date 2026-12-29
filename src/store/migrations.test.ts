import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_WALLPAPER_SETTINGS,
  migrateAppearance,
  migrateLayoutState,
  migrateWallpaper,
  resolveEngineQuery,
} from './migrations';

describe('migrateLayoutState', () => {
  it('W-18 maps v3 unsplash to wallhaven + landscape', () => {
    const migrated = migrateLayoutState({ wallpaper: { mode: 'unsplash' } }, 3);
    expect(migrated.wallpaper).toMatchObject({ source: 'wallhaven', wallhavenTopic: 'landscape' });
  });

  it('W-18 maps v3 preset gradient-purple to the Aurora color', () => {
    const migrated = migrateLayoutState({ wallpaper: { mode: 'preset', presetId: 'gradient-purple' } }, 3);
    expect(migrated.wallpaper).toMatchObject({ source: 'color', colorId: 'aurora' });
  });

  it('W-18 maps v3 local and bing modes', () => {
    expect(migrateWallpaper({ mode: 'local' }).source).toBe('local');
    expect(migrateWallpaper({ mode: 'bing' }).source).toBe('bing');
  });

  it('W-18 strips removed cache fields and preserves pages', () => {
    const pages = [[{ i: 'shortcut-1', x: 0, y: 0, w: 1, h: 1, type: 'shortcut' }]];
    const migrated = migrateLayoutState(
      {
        pages,
        currentPage: 0,
        wallpaper: { mode: 'bing' },
        bingCache: [{ startdate: '20260101' }],
        unsplashCache: [{ id: 'x' }],
        unsplashHistory: ['x'],
      },
      3,
    );

    // v5 widened the grid: the v3 item is shifted right by V5_COLUMN_SHIFT.
    expect(migrated.pages).toEqual([
      [{ i: 'shortcut-1', x: 2, y: 0, w: 1, h: 1, type: 'shortcut' }],
    ]);
    expect(migrated).not.toHaveProperty('bingCache');
    expect(migrated).not.toHaveProperty('unsplashCache');
    expect(migrated).not.toHaveProperty('unsplashHistory');
  });

  it('W-18 converts a v1 layout into one page and pins widgets', () => {
    const migrated = migrateLayoutState(
      {
        layout: [
          { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock' },
          { i: 'shortcut', x: 2, y: 0, w: 1, h: 1, type: 'shortcut' },
        ],
      },
      1,
    );

    const pages = migrated.pages as { i: string; pinned: boolean }[][];
    expect(pages).toHaveLength(1);
    expect(pages[0]).toEqual([
      expect.objectContaining({ i: 'clock', pinned: true }),
      expect.objectContaining({ i: 'shortcut', pinned: false }),
    ]);
    expect(migrated).not.toHaveProperty('layout');
  });

  it('W-18 clamps invalid wallpaper/appearance values', () => {
    const wallpaper = migrateWallpaper({
      source: 'nope',
      rotation: 'never',
      wallhavenTopic: 'cats',
      dim: 999,
      blur: -5,
      customColor: 'red',
    });
    expect(wallpaper).toEqual({
      ...DEFAULT_WALLPAPER_SETTINGS,
      dim: 60,
      blur: 0,
    });

    expect(migrateAppearance({ labelStyle: 'nope', showLabels: 'yes', iconSize: 'huge' })).toEqual(
      DEFAULT_APPEARANCE,
    );
  });

  it('W-18 defaults carry the Unsplash and Bing picker fields', () => {
    expect(DEFAULT_WALLPAPER_SETTINGS).toMatchObject({
      paused: false,
      bingMarket: 'zh-CN',
      unsplashKey: '',
      unsplashTopic: 'wallpapers',
      unsplashCustom: '',
      unsplashOrder: 'popular',
      wallhavenRange: '1M',
    });
  });

  it('W-19 v4 → v5 shifts x by 2, infers search variants and resets weather', () => {
    const migrated = migrateLayoutState(
      {
        pages: [
          [
            { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
            { i: 'search-short', x: 3, y: 0, w: 6, h: 1, type: 'search', pinned: true },
            { i: 'search-default', x: 3, y: 2, w: 8, h: 1, type: 'search' },
            { i: 'search-long', x: 3, y: 4, w: 10, h: 1, type: 'search' },
            { i: 'weather', x: 10, y: 0, w: 2, h: 2, type: 'weather', pinned: true },
          ],
        ],
        widgets: {
          clock: { hour24: true, showSeconds: false, showLunar: true },
          weather: { locationMode: 'auto', city: null },
          search: { suggest: true },
        },
      },
      4,
    );

    const page = migrated.pages as { i: string; x: number; data?: { variant?: string } }[][];
    const byId = Object.fromEntries(page[0].map((item) => [item.i, item]));

    expect(byId['clock'].x).toBe(2);
    expect(byId['weather'].x).toBe(12);
    expect(byId['search-short']).toMatchObject({ x: 5, data: { variant: 'short' } });
    expect(byId['search-default']).toMatchObject({ x: 5, data: { variant: 'default' } });
    expect(byId['search-long']).toMatchObject({ x: 5, data: { variant: 'long' } });
    expect(migrated.widgets).toMatchObject({
      weather: { locationMode: 'city', city: null },
    });
  });

  it('W-19 migrating v5 data again does not shift positions', () => {
    const state = {
      pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
      widgets: { weather: { locationMode: 'city', city: null } },
    };

    const once = migrateLayoutState(state, 5);
    const twice = migrateLayoutState(once, 5);

    expect((once.pages as { x: number }[][])[0][0].x).toBe(2);
    expect(twice.pages).toEqual(once.pages);
    expect(twice.widgets).toMatchObject({ weather: { locationMode: 'city', city: null } });
  });

  it('W-18 resolves the per-provider query strings', () => {
    const base = DEFAULT_WALLPAPER_SETTINGS;
    expect(resolveEngineQuery({ ...base, source: 'bing', bingMarket: 'en-US' })).toBe('en-US');
    expect(resolveEngineQuery({ ...base, source: 'unsplash' })).toBe('topic:wallpapers|popular');
    expect(
      resolveEngineQuery({
        ...base,
        source: 'unsplash',
        unsplashTopic: 'custom',
        unsplashCustom: ' mountain lake ',
      }),
    ).toBe('search:mountain lake');
    expect(
      resolveEngineQuery({ ...base, source: 'wallhaven', wallhavenTopic: 'space', wallhavenRange: '1w' }),
    ).toBe('space|1w');
  });
});
