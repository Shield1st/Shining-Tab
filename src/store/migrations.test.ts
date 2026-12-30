import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  DEFAULT_GENERAL_CONFIG,
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_PRODUCTIVITY_STATE,
  DEFAULT_WALLPAPER_SETTINGS,
  migrateAppearance,
  migrateGeneral,
  migrateLayoutState,
  migrateProductivity,
  migrateWallpaper,
  migrateWidgets,
  normalizePageMeta,
  normalizePages,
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

  it('migrates legacy appearance payloads and clamps theme token fields safely', () => {
    // Legacy v4/v5 appearance without theme fields migrates to Aurora defaults.
    expect(
      migrateAppearance({
        labelStyle: 'pill',
        showLabels: false,
        iconSize: 'lg',
      }),
    ).toEqual({
      labelStyle: 'pill',
      showLabels: false,
      iconSize: 'lg',
      pageSwitcherPosition: 'bottom',
      themePreset: 'aurora',
      basePreset: 'aurora',
      glassBlur: 24,
      glassOpacity: 100,
      widgetRadius: 'pill',
      accentColor: 'indigo',
    });

    // Valid curated preset infers matching basePreset even when omitted in legacy backups.
    expect(
      migrateAppearance({
        themePreset: 'jade',
        glassBlur: 18,
        widgetRadius: 'sharp',
        accentColor: 'emerald',
      }),
    ).toMatchObject({
      themePreset: 'jade',
      basePreset: 'jade',
      glassBlur: 18,
      widgetRadius: 'sharp',
      accentColor: 'emerald',
    });

    // Custom preset preserves valid basePreset and falls back to aurora when missing/invalid.
    expect(
      migrateAppearance({
        themePreset: 'custom',
        basePreset: 'warm-paper',
        glassBlur: 20,
        widgetRadius: 'rounded',
        accentColor: 'amber',
      }),
    ).toMatchObject({
      themePreset: 'custom',
      basePreset: 'warm-paper',
      glassBlur: 20,
      widgetRadius: 'rounded',
      accentColor: 'amber',
    });

    expect(
      migrateAppearance({
        themePreset: 'custom',
        basePreset: 'custom',
      }),
    ).toMatchObject({
      themePreset: 'custom',
      basePreset: 'aurora',
    });

    // Out-of-range blur and opacity are clamped and invalid enums fall back to defaults.
    expect(
      migrateAppearance({
        themePreset: 'unknown-preset',
        glassBlur: 120,
        glassOpacity: 240,
        widgetRadius: 'roundest',
        accentColor: 'neon',
      }),
    ).toMatchObject({
      themePreset: 'aurora',
      basePreset: 'aurora',
      glassBlur: 32,
      glassOpacity: 150,
      widgetRadius: 'pill',
      accentColor: 'indigo',
    });

    expect(migrateAppearance({ glassBlur: -8 }).glassBlur).toBe(0);
    expect(migrateAppearance({ glassBlur: Number.NaN }).glassBlur).toBe(24);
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

  it('migrates productivity state, clamps pomodoro settings, and strips transient isProductivityOpen', () => {
    const widgets = migrateWidgets({
      pomodoro: {
        focusMinutes: 999,
        shortBreakMinutes: 0,
        longBreakMinutes: 120,
        calmMode: false,
      },
    });
    expect(widgets.pomodoro).toEqual({
      focusMinutes: 90,
      shortBreakMinutes: 1,
      longBreakMinutes: 60,
      calmMode: false,
      soundEnabled: true,
      ambientSound: 'off',
      audioVolume: 50,
    });

    const sanitizedAudio = migrateWidgets({
      pomodoro: {
        soundEnabled: false,
        ambientSound: 'thunderstorm',
        audioVolume: 180,
      },
    });
    expect(sanitizedAudio.pomodoro).toMatchObject({
      soundEnabled: false,
      ambientSound: 'off',
      audioVolume: 100,
    });

    const clampedLowVolume = migrateWidgets({
      pomodoro: {
        ambientSound: 'rain',
        audioVolume: -25,
      },
    });
    expect(clampedLowVolume.pomodoro).toMatchObject({
      soundEnabled: true,
      ambientSound: 'rain',
      audioVolume: 0,
    });

    const productivity = migrateProductivity(
      {
        dailyFocus: '写代码',
        dailyFocusCompleted: true,
        todos: [
          { id: 't1', text: '有效任务', completed: false, createdAt: 100 },
          { id: 't1', text: '重复 ID 应被忽略', completed: true, createdAt: 200 },
          { id: '', text: '空 ID 无效', completed: false },
          { id: 't2', text: '   ', completed: false },
        ],
        notes: '- [ ] 测试便签',
        pomodoro: {
          phase: 'focus',
          status: 'running',
          endAt: null,
          remainingMs: -5,
          focusLabel: '深度工作',
          completedToday: 3,
          completedDate: '2026-12-29',
          cycleCount: 9,
        },
      },
      DEFAULT_POMODORO_SETTINGS,
    );

    expect(productivity.dailyFocus).toBe('写代码');
    expect(productivity.dailyFocusCompleted).toBe(true);
    expect(productivity.todos).toEqual([{ id: 't1', text: '有效任务', completed: false, createdAt: 100 }]);
    expect(productivity.notes).toBe('- [ ] 测试便签');
    // Running without endAt falls back to idle; negative remainingMs falls back to phase default; cycleCount clamped to 3.
    expect(productivity.pomodoro).toEqual({
      phase: 'focus',
      status: 'idle',
      endAt: null,
      remainingMs: 25 * 60_000,
      focusLabel: '深度工作',
      completedToday: 3,
      completedDate: '2026-12-29',
      cycleCount: 3,
      history: {},
    });

    const migrated = migrateLayoutState({ isProductivityOpen: true }, 5);
    expect(migrated).not.toHaveProperty('isProductivityOpen');
    expect(migrated.productivity).toEqual(DEFAULT_PRODUCTIVITY_STATE);
    expect((migrated.widgets as { showFocusGlance: boolean }).showFocusGlance).toBe(false);
  });

  it('sanitizes pomodoro.history keys, values, and bounds to the 7 most recent days', () => {
    const productivity = migrateProductivity(
      {
        pomodoro: {
          history: {
            '2026-12-20': { count: 1, minutes: 25 },
            '2026-12-21': { count: 2, minutes: 50 },
            '2026-12-22': { count: 1, minutes: 25 },
            '2026-12-23': { count: 3.8, minutes: 75.9 },
            '2026-12-24': { count: 1, minutes: 25 },
            '2026-12-25': { count: 2, minutes: 50 },
            '2026-12-26': { count: 1, minutes: 25 },
            '2026-12-27': { count: 4, minutes: 100 },
            '2026-12-28': { count: 2, minutes: 50 },
            '2026-02-30': { count: 5, minutes: 125 }, // invalid calendar date
            'not-a-date': { count: 1, minutes: 25 },
            '2026-12-29': { count: -1, minutes: 25 }, // negative count
            '2026-12-30': { count: 1, minutes: Number.NaN }, // non-finite minutes
          },
        },
      },
      DEFAULT_POMODORO_SETTINGS,
    );

    expect(Object.keys(productivity.pomodoro.history)).toEqual([
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
    ]);
    expect(productivity.pomodoro.history['2026-12-23']).toEqual({ count: 3, minutes: 75 });
    expect(productivity.pomodoro.history['2026-12-28']).toEqual({ count: 2, minutes: 50 });

    // Missing or malformed history defaults safely to {}
    expect(migrateProductivity({ pomodoro: {} }).pomodoro.history).toEqual({});
    expect(migrateProductivity({ pomodoro: { history: ['bad'] } }).pomodoro.history).toEqual({});
  });

  it('defaults showFocusGlance to false for legacy snapshots and invalid values, preserving true', () => {
    expect(migrateWidgets(undefined).showFocusGlance).toBe(false);
    expect(migrateWidgets({ showFocusGlance: 'yes' }).showFocusGlance).toBe(false);
    expect(migrateWidgets({ showFocusGlance: true }).showFocusGlance).toBe(true);

    const legacyMigrated = migrateLayoutState(
      {
        widgets: {
          clock: { hour24: true, showSeconds: false, showLunar: true },
          weather: { locationMode: 'city', city: null },
          search: { suggest: true },
        },
      },
      5,
    );
    expect((legacyMigrated.widgets as { showFocusGlance: boolean }).showFocusGlance).toBe(false);

    const enabledMigrated = migrateLayoutState(
      {
        widgets: {
          showFocusGlance: true,
        },
      },
      5,
    );
    expect((enabledMigrated.widgets as { showFocusGlance: boolean }).showFocusGlance).toBe(true);
  });

  it('migrates v5 GeneralConfig safely and consolidates customSearchTemplate into customSearchEngines + activeCustomEngineId', () => {
    // Legacy v5 state with searchEngine='custom' and valid customSearchTemplate migrates with zero data loss
    const legacyWithCustom = migrateGeneral({
      searchEngine: 'custom',
      customSearchTemplate: 'https://kagi.com/search?q=%s',
      openInNewTab: false,
    });
    expect(legacyWithCustom).toEqual({
      searchEngine: 'custom',
      activeCustomEngineId: 'legacy-custom',
      openInNewTab: false,
      customSearchEngines: [
        {
          id: 'legacy-custom',
          name: '自定义引擎',
          keyword: 'custom',
          template: 'https://kagi.com/search?q=%s',
        },
      ],
    });

    // Legacy v5 state with searchEngine='custom', customSearchTemplate, and existing customSearchEngines preserves all entries
    const legacyWithBoth = migrateGeneral({
      searchEngine: 'custom',
      customSearchTemplate: 'https://kagi.com/search?q=%s',
      customSearchEngines: [
        { id: 'gh', name: 'GitHub', keyword: 'gh', template: 'https://github.com/search?q=%s' },
      ],
      openInNewTab: true,
    });
    expect(legacyWithBoth).toEqual({
      searchEngine: 'custom',
      activeCustomEngineId: 'legacy-custom',
      openInNewTab: true,
      customSearchEngines: [
        { id: 'gh', name: 'GitHub', keyword: 'gh', template: 'https://github.com/search?q=%s' },
        {
          id: 'legacy-custom',
          name: '自定义引擎',
          keyword: 'custom',
          template: 'https://kagi.com/search?q=%s',
        },
      ],
    });

    // Legacy v5 state with default template and built-in engine does not seed redundant entries
    expect(
      migrateGeneral({
        searchEngine: 'google',
        customSearchTemplate: 'https://www.google.com/search?q=%s',
        openInNewTab: true,
      }),
    ).toEqual({
      searchEngine: 'google',
      activeCustomEngineId: null,
      customSearchEngines: [],
      openInNewTab: true,
    });

    // Legacy v5 state with searchEngine='custom' and empty/invalid template falls back safely to google
    expect(
      migrateGeneral({
        searchEngine: 'custom',
        customSearchTemplate: '',
        openInNewTab: true,
      }),
    ).toEqual({
      searchEngine: 'google',
      activeCustomEngineId: null,
      customSearchEngines: [],
      openInNewTab: true,
    });

    // Built-in engine with explicit empty array stays empty (user deleted all custom engines)
    expect(
      migrateGeneral({
        searchEngine: 'bing',
        customSearchTemplate: 'https://kagi.com/search?q=%s',
        customSearchEngines: [],
        openInNewTab: true,
      }),
    ).toEqual({
      searchEngine: 'bing',
      activeCustomEngineId: null,
      customSearchEngines: [],
      openInNewTab: true,
    });

    // v6 state with activeCustomEngineId migrates idempotently
    const v6State = {
      searchEngine: 'custom' as const,
      activeCustomEngineId: 'gh',
      openInNewTab: true,
      customSearchEngines: [
        { id: 'gh', name: 'GitHub', keyword: 'gh', template: 'https://github.com/search?q=%s' },
      ],
    };
    expect(migrateGeneral(v6State)).toEqual(v6State);

    // Sanitizes invalid templates, invalid keywords, and duplicate keywords/ids
    const sanitized = migrateGeneral({
      searchEngine: 'google',
      customSearchTemplate: 'https://www.google.com/search?q=%s',
      openInNewTab: true,
      customSearchEngines: [
        { id: 'gh', name: 'GitHub', keyword: ' GH ', template: 'https://github.com/search?q=%s' },
        { id: 'gh-dup', name: 'GitHub 2', keyword: 'gh', template: 'https://github.com/search?q=%s' },
        { id: 'xss', name: 'Bad', keyword: 'bad', template: 'javascript:alert(%s)' },
        { id: 'nospace', name: 'Space', keyword: 'a b', template: 'https://example.com/?q=%s' },
        { id: 'noplaceholder', name: 'NoS', keyword: 'nos', template: 'https://example.com/' },
      ],
    });
    expect(sanitized.customSearchEngines).toEqual([
      {
        id: 'gh',
        name: 'GitHub',
        keyword: 'gh',
        template: 'https://github.com/search?q=%s',
      },
    ]);
  });

  it('fills default calendar settings for legacy backups and sanitizes invalid calendar values', () => {
    const legacy = migrateWidgets({
      clock: { hour24: false, showSeconds: true, showLunar: false },
      weather: { locationMode: 'city', city: null },
      search: { suggest: true },
    });
    expect(legacy.calendar).toEqual({
      weekStartsOn: 'monday',
      showLunar: true,
      showHolidays: true,
    });

    const sanitized = migrateWidgets({
      calendar: {
        weekStartsOn: 'wednesday',
        showLunar: 'no',
        showHolidays: false,
      },
    });
    expect(sanitized.calendar).toEqual({
      weekStartsOn: 'monday',
      showLunar: true,
      showHolidays: false,
    });

    const custom = migrateWidgets({
      calendar: {
        weekStartsOn: 'sunday',
        showLunar: false,
        showHolidays: true,
      },
    });
    expect(custom.calendar).toEqual({
      weekStartsOn: 'sunday',
      showLunar: false,
      showHolidays: true,
    });
  });

  it('defaults isZenMode to false for legacy backups and invalid values while preserving true', () => {
    expect(migrateLayoutState({}, 5).isZenMode).toBe(false);
    expect(migrateLayoutState({ isZenMode: 'yes' }, 5).isZenMode).toBe(false);
    expect(migrateLayoutState({ isZenMode: true }, 5).isZenMode).toBe(true);
    expect(migrateLayoutState({ isZenMode: false }, 4).isZenMode).toBe(false);
  });

  it('sanitizes countdown widget payloads in normalizePages without losing other page items', () => {
    const rawPages = [
      [
        { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true },
        {
          i: 'countdown-1',
          x: 5,
          y: 2,
          type: 'countdown',
          data: {
            variant: 'invalid-variant',
            countdownEvents: [
              {
                id: '',
                title: '期末考试',
                targetDate: '2026-06-20',
                mode: 'countdown',
                repeatYearly: true,
                emoji: '🎓',
                accentColor: 'neon-pink',
                createdAt: 'not-a-date',
              },
              {
                id: 'bad-date',
                title: '无效日期',
                targetDate: '2025-02-29',
                mode: 'countdown',
                repeatYearly: false,
                emoji: '❌',
                accentColor: 'rose',
                createdAt: '2026-01-01',
              },
              {
                id: 'ev-dup',
                title: '结婚纪念日',
                targetDate: '2024-05-20',
                mode: 'anniversary',
                repeatYearly: false,
                emoji: '',
                accentColor: 'rose',
                createdAt: '2024-05-20',
              },
              {
                id: 'ev-dup',
                title: '重复ID测试',
                targetDate: '2026-10-01',
                mode: 'unknown-mode',
                repeatYearly: 'yes',
                emoji: '✈️',
                accentColor: 'sky',
                createdAt: '2026-01-01',
              },
            ],
          },
        },
      ],
    ];

    const normalized = normalizePages(rawPages) as Array<
      Array<{
        i: string;
        w: number;
        h: number;
        type: string;
        data?: { variant?: string; countdownEvents?: Array<Record<string, unknown>> };
      }>
    >;

    expect(normalized[0]).toHaveLength(2);
    expect(normalized[0][0]).toMatchObject({ i: 'clock', type: 'clock' });

    const countdownItem = normalized[0][1];
    expect(countdownItem).toMatchObject({ i: 'countdown-1', w: 2, h: 2, type: 'countdown' });
    expect(countdownItem.data?.variant).toBe('default');

    const events = countdownItem.data?.countdownEvents ?? [];
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({
      id: 'countdown-ev-1',
      title: '期末考试',
      targetDate: '2026-06-20',
      mode: 'countdown',
      repeatYearly: true,
      emoji: '🎓',
      accentColor: 'indigo',
    });
    expect(typeof events[0].createdAt).toBe('string');
    expect(events[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    expect(events[1]).toMatchObject({
      id: 'ev-dup',
      title: '结婚纪念日',
      targetDate: '2024-05-20',
      mode: 'anniversary',
      emoji: '📅',
      accentColor: 'rose',
    });
    expect(events[2]).toMatchObject({
      title: '重复ID测试',
      targetDate: '2026-10-01',
      mode: 'countdown',
      repeatYearly: false,
      accentColor: 'sky',
    });
    expect(events[2].id).not.toBe('ev-dup');

    // Enforces 12-event maximum cap
    const manyEvents = Array.from({ length: 16 }, (_, idx) => ({
      id: `ev-${idx}`,
      title: `日程 ${idx + 1}`,
      targetDate: '2026-12-31',
      mode: 'countdown',
      repeatYearly: false,
      emoji: '🎯',
      accentColor: 'indigo',
      createdAt: '2026-01-01',
    }));
    const capped = normalizePages([
      [{ i: 'countdown-cap', x: 0, y: 0, w: 4, h: 2, type: 'countdown', data: { variant: 'list', countdownEvents: manyEvents } }],
    ]) as Array<Array<{ data?: { variant?: string; countdownEvents?: unknown[] } }>>;
    expect(capped[0][0].data?.variant).toBe('list');
    expect(capped[0][0].data?.countdownEvents).toHaveLength(12);
  });

  it('normalizes pageMeta entries, truncates names to 16 chars, strips invalid icons, and matches pageCount', () => {
    expect(normalizePageMeta(undefined, 3)).toEqual([{ name: '' }, { name: '' }, { name: '' }]);

    expect(
      normalizePageMeta(
        [
          { name: '  工作区  ', icon: { type: 'lucide', name: 'briefcase' } },
          { name: '12345678901234567890', icon: { type: 'lucide', name: 'not-a-valid-icon' } },
          { name: '设计', icon: { type: 'emoji', value: ' 🎨 ' } },
          { name: '多余页' },
        ],
        3,
      ),
    ).toEqual([
      { name: '工作区', icon: { type: 'lucide', name: 'briefcase' } },
      { name: '1234567890123456' },
      { name: '设计', icon: { type: 'emoji', value: '🎨' } },
    ]);

    expect(normalizePageMeta([null, 42, { name: 123, icon: { type: 'emoji', value: '   ' } }], 3)).toEqual([
      { name: '' },
      { name: '' },
      { name: '' },
    ]);
  });

  it('migrates legacy v5 state without pageMeta and preserves valid pageMeta and pageSwitcherPosition', () => {
    const legacy = migrateLayoutState(
      {
        pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }], []],
        appearance: { labelStyle: 'dark', showLabels: false, iconSize: 'lg' },
      },
      5,
    );
    expect(legacy.pageMeta).toEqual([{ name: '' }, { name: '' }]);
    expect(legacy.appearance).toEqual({
      labelStyle: 'dark',
      showLabels: false,
      iconSize: 'lg',
      pageSwitcherPosition: 'bottom',
      themePreset: 'aurora',
      basePreset: 'aurora',
      glassBlur: 24,
      glassOpacity: 100,
      widgetRadius: 'pill',
      accentColor: 'indigo',
    });

    expect(migrateAppearance({ glassOpacity: 5 }).glassOpacity).toBe(20);
    expect(migrateAppearance({ glassOpacity: 124.6 }).glassOpacity).toBe(125);
    expect(migrateAppearance({ glassOpacity: 'opaque' }).glassOpacity).toBe(100);
    expect(migrateAppearance({ glassOpacity: Number.NaN }).glassOpacity).toBe(100);

    const withMeta = migrateLayoutState(
      {
        pages: [[], []],
        pageMeta: [{ name: '主页', icon: { type: 'lucide', name: 'home' } }, { name: '开发', icon: { type: 'emoji', value: '💻' } }],
        appearance: { pageSwitcherPosition: 'top' },
      },
      5,
    );
    expect(withMeta.pageMeta).toEqual([
      { name: '主页', icon: { type: 'lucide', name: 'home' } },
      { name: '开发', icon: { type: 'emoji', value: '💻' } },
    ]);
    expect(withMeta.appearance).toMatchObject({ pageSwitcherPosition: 'top' });

    expect(migrateAppearance({ pageSwitcherPosition: 'left' }).pageSwitcherPosition).toBe('bottom');
  });

  it('defaults worldClock cities for legacy payloads, sanitizes invalid IANA zones, and caps at 4', () => {
    const legacy = migrateWidgets({
      clock: { hour24: true, showSeconds: false, showLunar: true },
    });
    expect(legacy.worldClock.cities).toEqual([
      { id: 'asia-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
      { id: 'europe-london', name: '伦敦', timeZone: 'Europe/London' },
      { id: 'america-new-york', name: '纽约', timeZone: 'America/New_York' },
    ]);

    // Preserves explicit empty array when user intentionally removed all cities
    expect(migrateWidgets({ worldClock: { cities: [] } }).worldClock.cities).toEqual([]);

    // Filters invalid IANA timezones, deduplicates, and caps at 4
    const sanitized = migrateWidgets({
      worldClock: {
        cities: [
          { id: 'bad-tz', name: '火星', timeZone: 'Mars/Base' },
          { id: 'empty-name', name: '   ', timeZone: 'Asia/Tokyo' },
          { id: 'asia-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
          { id: 'dup-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
          { id: 'europe-london', name: '伦敦', timeZone: 'Europe/London' },
          { id: 'america-new-york', name: '纽约', timeZone: 'America/New_York' },
          { id: 'america-la', name: '旧金山', timeZone: 'America/Los_Angeles' },
          { id: 'australia-sydney', name: '悉尼', timeZone: 'Australia/Sydney' },
        ],
      },
    });
    expect(sanitized.worldClock.cities).toEqual([
      { id: 'asia-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
      { id: 'europe-london', name: '伦敦', timeZone: 'Europe/London' },
      { id: 'america-new-york', name: '纽约', timeZone: 'America/New_York' },
      { id: 'america-la', name: '旧金山', timeZone: 'America/Los_Angeles' },
    ]);
  });

  it('normalizes an empty persisted pages array to a single empty page', () => {
    const migratedV5 = migrateLayoutState({ pages: [], currentPage: 2 }, 5);
    expect(migratedV5.pages).toEqual([[]]);
    expect(migratedV5.currentPage).toBe(0);

    const migratedV4 = migrateLayoutState({ pages: [], currentPage: 1 }, 4);
    expect(migratedV4.pages).toEqual([[]]);
    expect(migratedV4.currentPage).toBe(0);
  });

  it('defaults clock greeting and quote fields to off and sanitizes string values in migrateWidgets', () => {
    const legacy = migrateWidgets({
      clock: { hour24: false, showSeconds: true, showLunar: false },
    });
    expect(legacy.clock).toEqual({
      hour24: false,
      showSeconds: true,
      showLunar: false,
      showGreeting: false,
      greetingName: '',
      showQuote: false,
      customMotto: '',
      fontStyle: 'sans',
      fontWeight: 'thin',
    });

    const sanitized = migrateWidgets({
      clock: {
        showGreeting: true,
        greetingName: `  林\n深\t${'测'.repeat(40)}  `,
        showQuote: true,
        customMotto: `  专注\r\n当下${'字'.repeat(100)}  `,
      },
    });
    expect(sanitized.clock.showGreeting).toBe(true);
    expect(sanitized.clock.greetingName.length).toBe(24);
    expect(sanitized.clock.greetingName).not.toContain('\n');
    expect(sanitized.clock.greetingName).not.toContain('\t');
    expect(sanitized.clock.showQuote).toBe(true);
    expect(sanitized.clock.customMotto.length).toBe(80);
    expect(sanitized.clock.customMotto).not.toContain('\n');

    const invalidTypes = migrateWidgets({
      clock: {
        showGreeting: 'yes',
        greetingName: 123,
        showQuote: 1,
        customMotto: null,
        fontStyle: 'comic-sans',
        fontWeight: 'black',
      },
    });
    expect(invalidTypes.clock.showGreeting).toBe(false);
    expect(invalidTypes.clock.greetingName).toBe('');
    expect(invalidTypes.clock.showQuote).toBe(false);
    expect(invalidTypes.clock.customMotto).toBe('');
    expect(invalidTypes.clock.fontStyle).toBe('sans');
    expect(invalidTypes.clock.fontWeight).toBe('thin');

    const validTypography = migrateWidgets({
      clock: {
        fontStyle: 'serif',
        fontWeight: 'bold',
      },
    });
    expect(validTypography.clock.fontStyle).toBe('serif');
    expect(validTypography.clock.fontWeight).toBe('bold');
  });

  it('strips store action keys and unknown top-level keys using an explicit allowlist', () => {
    const migrated = migrateLayoutState(
      {
        pages: [[{ i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true }]],
        currentPage: 0,
        getVisibleLayout: 'overwritten',
        addItem: 'overwritten',
        setHydrated: 'overwritten',
        removeItem: null,
        arbitraryExtraKey: 123,
      },
      5,
    );

    expect(Object.keys(migrated).sort()).toEqual([
      'appearance',
      'currentPage',
      'general',
      'isZenMode',
      'pageMeta',
      'pages',
      'productivity',
      'shortcutLaunchHistory',
      'wallpaper',
      'widgets',
    ]);
    expect(migrated).not.toHaveProperty('getVisibleLayout');
    expect(migrated).not.toHaveProperty('addItem');
    expect(migrated).not.toHaveProperty('setHydrated');
    expect(migrated).not.toHaveProperty('arbitraryExtraKey');
  });

  it('sanitizes layout items by allowlisting types, fields, http(s) URLs, raster icons, and nested folder items', () => {
    const validPng = 'data:image/png;base64,QUJD';
    const migrated = migrateLayoutState(
      {
        pages: [
          [
            {
              i: 'unknown-widget',
              x: 0,
              y: 0,
              w: 2,
              h: 2,
              type: 'evil-widget',
              data: { html: '<script>alert(1)</script>' },
            },
            {
              i: 'sc-unsafe',
              x: 2,
              y: 2,
              w: 1,
              h: 1,
              type: 'shortcut',
              injectedProp: 'strip-me',
              data: {
                title: 'Unsafe',
                url: 'javascript:alert(1)',
                iconUrl: 'data:text/html,<script>alert(1)</script>',
                base64Icon: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
                iconMode: 'invalid-mode',
                extraDataField: 'strip-me',
              },
            },
            {
              i: 'sc-safe',
              x: 3,
              y: 2,
              w: 1,
              h: 1,
              type: 'shortcut',
              data: {
                title: 'Safe',
                url: 'https://example.com/docs',
                iconUrl: 'https://example.com/favicon.png',
                base64Icon: validPng,
                iconMode: 'manual',
                iconText: 'SF',
                iconBgColor: 'indigo',
                iconEmoji: '🚀',
                unexpected: true,
              },
            },
            {
              i: 'folder-1',
              x: 4,
              y: 2,
              w: 1,
              h: 1,
              type: 'folder',
              data: {
                title: 'Dev',
                extraFolderField: 'strip-me',
                items: [
                  {
                    id: 'child-unsafe',
                    title: 'Bad Child',
                    url: 'file:///etc/passwd',
                    iconUrl: 'javascript:alert(2)',
                    base64Icon: 'data:text/html;base64,PHNjcmlwdD4=',
                    extraChildField: 'strip-me',
                  },
                  {
                    id: 'child-safe',
                    title: 'Good Child',
                    url: 'http://localhost:3000',
                    iconUrl: 'https://example.com/icon.png',
                    base64Icon: validPng,
                    iconMode: 'auto',
                  },
                  { id: '', title: 'Missing ID' },
                ],
              },
            },
          ],
        ],
        currentPage: 0,
      },
      5,
    );

    const page = (migrated.pages as Record<string, unknown>[][])[0];
    expect(page.map((item) => item.i)).toEqual(['sc-unsafe', 'sc-safe', 'folder-1']);

    const unsafeShortcut = page[0];
    expect(unsafeShortcut).not.toHaveProperty('injectedProp');
    expect(unsafeShortcut.data).toEqual({ title: 'Unsafe' });

    const safeShortcut = page[1];
    expect(safeShortcut.data).toEqual({
      title: 'Safe',
      url: 'https://example.com/docs',
      iconUrl: 'https://example.com/favicon.png',
      base64Icon: validPng,
      iconMode: 'manual',
      iconText: 'SF',
      iconBgColor: 'indigo',
      iconEmoji: '🚀',
    });

    const folder = page[2];
    expect(folder.data).toEqual({
      title: 'Dev',
      items: [
        { id: 'child-unsafe', title: 'Bad Child' },
        {
          id: 'child-safe',
          title: 'Good Child',
          url: 'http://localhost:3000',
          iconUrl: 'https://example.com/icon.png',
          base64Icon: validPng,
          iconMode: 'auto',
        },
      ],
    });
  });

  it('preserves time-progress widget items and their variant through allowlist sanitization', () => {
    const migrated = migrateLayoutState(
      {
        pages: [
          [
            {
              i: 'tp-1',
              x: 0,
              y: 2,
              w: 4,
              h: 2,
              type: 'time-progress',
              data: { variant: 'wide', extra: 'strip-me' },
            },
          ],
        ],
        currentPage: 0,
      },
      5,
    );

    const page = (migrated.pages as Record<string, unknown>[][])[0];
    expect(page).toHaveLength(1);
    expect(page[0]).toMatchObject({
      i: 'tp-1',
      type: 'time-progress',
      w: 4,
      h: 2,
      data: { variant: 'wide' },
    });
  });

  it('migrates productivity habits cleanly, deduplicates IDs/dates, and prunes check-ins older than 365 days', () => {
    const now = new Date(2026, 4, 15, 10, 0, 0);

    // Older persisted payloads without habits default to empty array
    const legacy = migrateProductivity({ todos: [], notes: 'hello' }, DEFAULT_POMODORO_SETTINGS, now);
    expect(legacy.habits).toEqual([]);

    const sanitized = migrateProductivity(
      {
        habits: [
          null,
          { id: '', name: '缺 ID' },
          { id: 'h-blank', name: '   ' },
          {
            id: 'h-1',
            name: '  喝水  ',
            icon: '💧',
            checkIns: [
              '2025-05-14', // >365 days old -> pruned
              '2025-05-15', // 365 days old -> kept
              '2026-05-15',
              '2026-05-14',
              '2026-05-14', // duplicate
              '2026-02-30', // invalid
              123,
            ],
            createdAt: 1700000000000,
          },
          {
            id: 'h-1', // duplicate ID -> skipped
            name: '重复 ID',
            icon: '🏃',
            checkIns: ['2026-05-15'],
          },
          {
            id: 'h-2',
            name: '早睡',
            icon: '   ', // blank icon -> defaults to ✨
            checkIns: 'not-an-array',
            createdAt: Number.NaN,
          },
        ],
      },
      DEFAULT_POMODORO_SETTINGS,
      now,
    );

    expect(sanitized.habits).toEqual([
      {
        id: 'h-1',
        name: '喝水',
        icon: '💧',
        checkIns: ['2025-05-15', '2026-05-14', '2026-05-15'],
        createdAt: 1700000000000,
      },
      {
        id: 'h-2',
        name: '早睡',
        icon: '✨',
        checkIns: [],
        createdAt: 0,
      },
    ]);
  });

  it('preserves habit widget items and their variant through allowlist sanitization', () => {
    const migrated = migrateLayoutState(
      {
        pages: [
          [
            {
              i: 'habit-1',
              x: 0,
              y: 2,
              w: 4,
              h: 2,
              type: 'habit',
              data: { variant: 'wide', extra: 'strip-me' },
            },
          ],
        ],
        currentPage: 0,
      },
      6,
    );

    const page = (migrated.pages as Record<string, unknown>[][])[0];
    expect(page).toHaveLength(1);
    expect(page[0]).toMatchObject({
      i: 'habit-1',
      type: 'habit',
      w: 4,
      h: 2,
      data: { variant: 'wide' },
    });
  });

  it('normalizes shortcutLaunchHistory, prunes stale/invalid entries, and defaults missing maps to {}', () => {
    const legacy = migrateLayoutState(
      {
        pages: [
          [
            {
              i: 'sc-github',
              x: 0,
              y: 0,
              w: 1,
              h: 1,
              type: 'shortcut',
              data: { title: 'GitHub', url: 'https://github.com' },
            },
          ],
        ],
        currentPage: 0,
      },
      6,
    );
    expect(legacy.shortcutLaunchHistory).toEqual({});

    const migrated = migrateLayoutState(
      {
        pages: [
          [
            {
              i: 'sc-github',
              x: 0,
              y: 0,
              w: 1,
              h: 1,
              type: 'shortcut',
              data: { title: 'GitHub', url: 'https://github.com' },
            },
            {
              i: 'folder-1',
              x: 1,
              y: 0,
              w: 1,
              h: 1,
              type: 'folder',
              data: {
                title: '工具',
                items: [{ id: 'sc-mdn', title: 'MDN', url: 'https://developer.mozilla.org' }],
              },
            },
          ],
        ],
        shortcutLaunchHistory: {
          'sc-github': { count: 3.9, lastUsedAt: 1700000000000 },
          'sc-mdn': { count: 2, lastUsedAt: 1700000005000 },
          'stale-id': { count: 10, lastUsedAt: 1700000009000 },
          'bad-count': { count: 0, lastUsedAt: 1700000009000 },
          'bad-shape': 'corrupt',
        },
        currentPage: 0,
      },
      6,
    );

    expect(migrated.shortcutLaunchHistory).toEqual({
      'sc-github': { count: 3, lastUsedAt: 1700000000000 },
      'sc-mdn': { count: 2, lastUsedAt: 1700000005000 },
    });
  });

  it('falls back to DEFAULT_GENERAL_CONFIG when migrateGeneral receives corrupt non-object inputs', () => {
    expect(migrateGeneral(null)).toEqual(DEFAULT_GENERAL_CONFIG);
    expect(migrateGeneral(undefined)).toEqual(DEFAULT_GENERAL_CONFIG);
    expect(migrateGeneral('corrupt')).toEqual(DEFAULT_GENERAL_CONFIG);
    expect(migrateGeneral(42)).toEqual(DEFAULT_GENERAL_CONFIG);
  });

  it('rejects NaN, Infinity, and incomplete weather city coordinates in migrateWidgets', () => {
    expect(
      migrateWidgets({
        weather: { city: { name: '北京', latitude: Number.NaN, longitude: 116.4 } },
      }).weather.city,
    ).toBeNull();

    expect(
      migrateWidgets({
        weather: { city: { name: '北京', latitude: 39.9, longitude: Number.POSITIVE_INFINITY } },
      }).weather.city,
    ).toBeNull();

    expect(
      migrateWidgets({
        weather: { city: { name: '北京', latitude: Number.NEGATIVE_INFINITY, longitude: 116.4 } },
      }).weather.city,
    ).toBeNull();

    expect(
      migrateWidgets({
        weather: { city: { latitude: 39.9, longitude: 116.4 } },
      }).weather.city,
    ).toBeNull();

    expect(
      migrateWidgets({
        weather: {
          city: {
            name: '上海',
            latitude: 31.23,
            longitude: 121.47,
            admin: '上海市',
            country: '中国',
          },
        },
      }).weather.city,
    ).toEqual({
      name: '上海',
      latitude: 31.23,
      longitude: 121.47,
      admin: '上海市',
      country: '中国',
    });
  });

  it('handles non-array pages, NaN/Infinity item coordinates, and 3x2 weather forecast resize in normalizePages', () => {
    const normalized = normalizePages([
      null,
      'not-a-page',
      [
        {
          i: 'forecast-legacy',
          x: 2,
          y: 0,
          w: 3,
          h: 2,
          type: 'weather',
          data: { variant: 'forecast' },
        },
        {
          i: 'nan-shortcut',
          x: Number.NaN,
          y: Number.POSITIVE_INFINITY,
          w: Number.NaN,
          h: Number.NEGATIVE_INFINITY,
          minW: Number.NaN,
          minH: Number.POSITIVE_INFINITY,
          type: 'shortcut',
        },
      ],
    ]) as Array<Array<Record<string, unknown>>>;

    expect(normalized).toHaveLength(3);
    expect(normalized[0]).toEqual([]);
    expect(normalized[1]).toEqual([]);

    const byId = Object.fromEntries(normalized[2].map((item) => [item.i as string, item]));
    expect(byId['forecast-legacy']).toMatchObject({
      i: 'forecast-legacy',
      w: 4,
      h: 2,
      type: 'weather',
      data: { variant: 'forecast' },
    });
    expect(byId['nan-shortcut']).toMatchObject({
      i: 'nan-shortcut',
      w: 1,
      h: 1,
      type: 'shortcut',
    });
    expect(Number.isFinite(byId['nan-shortcut'].x)).toBe(true);
    expect(Number.isFinite(byId['nan-shortcut'].y)).toBe(true);
    expect(byId['nan-shortcut']).not.toHaveProperty('minW');
    expect(byId['nan-shortcut']).not.toHaveProperty('minH');
  });

  it('sanitizes corrupt inputs, NaN/Infinity v4→v5 coordinates, and NaN/fractional currentPage in migrateLayoutState', () => {
    // Non-object persisted payloads fall back cleanly without throwing.
    for (const corrupt of [null, undefined, 'bad', 123]) {
      const migrated = migrateLayoutState(corrupt, 5);
      expect(migrated.general).toEqual(DEFAULT_GENERAL_CONFIG);
      expect(migrated.wallpaper).toEqual(DEFAULT_WALLPAPER_SETTINGS);
      expect(migrated.appearance).toEqual(DEFAULT_APPEARANCE);
      expect(migrated.isZenMode).toBe(false);
    }

    // v4 -> v5 upgrade rejects NaN/Infinity x and w instead of producing NaN or mis-inferring search variant.
    const upgraded = migrateLayoutState(
      {
        pages: [
          [
            { i: 'sc-nan', x: Number.NaN, y: 0, w: 1, h: 1, type: 'shortcut' },
            { i: 'search-inf', x: Number.POSITIVE_INFINITY, y: 2, w: Number.POSITIVE_INFINITY, h: 1, type: 'search' },
          ],
        ],
        currentPage: Number.NaN,
      },
      4,
    );
    const page0 = (upgraded.pages as Array<Record<string, unknown>>[])[0];
    const byId = Object.fromEntries(page0.map((item) => [item.i as string, item]));
    expect(byId['sc-nan'].x).toBe(2);
    expect(byId['search-inf']).toMatchObject({ x: 2, data: { variant: 'short' } });
    expect(upgraded.currentPage).toBe(0);

    // currentPage sanitization: NaN, Infinity, negative, fractional, and out-of-range.
    expect(migrateLayoutState({ pages: [[], []], currentPage: Number.NaN }, 6).currentPage).toBe(0);
    expect(migrateLayoutState({ pages: [[], []], currentPage: Number.POSITIVE_INFINITY }, 6).currentPage).toBe(0);
    expect(migrateLayoutState({ pages: [[], []], currentPage: -3 }, 6).currentPage).toBe(0);
    expect(migrateLayoutState({ pages: [[], [], []], currentPage: 1.9 }, 6).currentPage).toBe(1);
    expect(migrateLayoutState({ pages: [[], []], currentPage: 99 }, 6).currentPage).toBe(1);
  });

  it('migrates legacy productivity.notes into primary NoteItem and sanitizes noteItems and note widget noteId', () => {
    // Legacy state with only notes string seeds primary NoteItem without data loss
    const legacy = migrateProductivity({ notes: '旧版便签内容\n- [ ] 待办事项' });
    expect(legacy.notes).toBe('旧版便签内容\n- [ ] 待办事项');
    expect(legacy.activeNoteId).toBe('default');
    expect(legacy.noteItems).toEqual([
      {
        id: 'default',
        title: '快速便签',
        content: '旧版便签内容\n- [ ] 待办事项',
        tint: 'default',
        updatedAt: 0,
      },
    ]);

    // Sanitizes noteItems (deduplicates IDs, clamps titles, validates tints, falls back activeNoteId)
    const sanitized = migrateProductivity({
      notes: 'ignored-when-noteItems-present',
      activeNoteId: 'missing-id',
      noteItems: [
        null,
        { id: '   ', title: 'blank-id' },
        {
          id: 'default',
          title: '   ',
          content: '主便签正文',
          tint: 'amber',
          updatedAt: 1700000000000,
        },
        {
          id: 'default',
          title: '重复ID',
          content: 'should-drop',
          tint: 'rose',
        },
        {
          id: 'note-work',
          title: `  ${'工作'.repeat(30)}  `,
          content: '- [ ] 会议纪要',
          tint: 'invalid-tint',
          updatedAt: -5,
        },
      ],
    });
    expect(sanitized.notes).toBe('主便签正文');
    expect(sanitized.activeNoteId).toBe('default');
    expect(sanitized.noteItems).toHaveLength(2);
    expect(sanitized.noteItems[0]).toEqual({
      id: 'default',
      title: '快速便签',
      content: '主便签正文',
      tint: 'amber',
      updatedAt: 1700000000000,
    });
    expect(sanitized.noteItems[1]).toEqual({
      id: 'note-work',
      title: '工作'.repeat(20),
      content: '- [ ] 会议纪要',
      tint: 'default',
      updatedAt: 0,
    });

    // Preserves noteId and variant for type === 'note' while stripping blank noteId and unknown keys
    const pages = normalizePages([
      [
        {
          i: 'note-1',
          x: 0,
          y: 0,
          w: 4,
          h: 2,
          type: 'note',
          data: { variant: 'wide', noteId: '  note-work  ', extra: 'drop-me' },
        },
        {
          i: 'note-legacy',
          x: 4,
          y: 0,
          w: 2,
          h: 2,
          type: 'note',
          data: { noteId: '   ', extra: 123 },
        },
      ],
    ]) as Array<Array<{ i: string; data?: Record<string, unknown> }>>;
    expect(pages[0][0].data).toEqual({ variant: 'wide', noteId: 'note-work' });
    expect(pages[0][1].data).toBeUndefined();
  });
});
