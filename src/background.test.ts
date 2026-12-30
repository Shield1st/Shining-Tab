import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_POMODORO_SETTINGS, DEFAULT_WALLPAPER_SETTINGS } from './store/migrations';
import { POMODORO_ALARM_NAME } from './widgets/pomodoro/pomodoroTimer';
import { LAYOUT_STORAGE_KEY } from './widgets/weather/weatherCache';

const refillMock = vi.fn();
const engineConfigFromMock = vi.fn((settings: unknown) => ({ mockedFrom: settings }));
const prefetchWeatherMock = vi.fn();

vi.mock('./wallpaper', () => ({
  wallpaperEngine: {
    refill: (...args: unknown[]) => refillMock(...args),
  },
  engineConfigFrom: (settings: unknown) => engineConfigFromMock(settings),
}));

vi.mock('./widgets/weather/weatherCache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./widgets/weather/weatherCache')>();
  return {
    ...actual,
    prefetchWeatherForStoredCity: (...args: unknown[]) => prefetchWeatherMock(...args),
  };
});

type InstalledListener = () => void;
type StartupListener = () => void;
type AlarmListener = (alarm: { name: string }) => void;
type ContextMenuClickListener = (
  info: { menuItemId: string },
  tab?: { url?: string; title?: string },
) => void;

interface ChromeHarness {
  onInstalled: InstalledListener | null;
  onStartup: StartupListener | null;
  onAlarm: AlarmListener | null;
  onContextMenuClicked: ContextMenuClickListener | null;
  alarmsGet: ReturnType<typeof vi.fn>;
  alarmsCreate: ReturnType<typeof vi.fn>;
  contextMenusCreate: ReturnType<typeof vi.fn>;
  storageGet: ReturnType<typeof vi.fn>;
  storageSet: ReturnType<typeof vi.fn>;
  tabsCreate: ReturnType<typeof vi.fn>;
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    await Promise.resolve();
  }
}

function createChromeHarness(): ChromeHarness {
  const harness: ChromeHarness = {
    onInstalled: null,
    onStartup: null,
    onAlarm: null,
    onContextMenuClicked: null,
    alarmsGet: vi.fn().mockResolvedValue(undefined),
    alarmsCreate: vi.fn().mockResolvedValue(undefined),
    contextMenusCreate: vi.fn(),
    storageGet: vi.fn().mockResolvedValue({}),
    storageSet: vi.fn((_items: Record<string, unknown>, callback?: () => void) => {
      callback?.();
      return Promise.resolve();
    }),
    tabsCreate: vi.fn(),
  };

  vi.stubGlobal('chrome', {
    runtime: {
      onInstalled: {
        addListener: vi.fn((listener: InstalledListener) => {
          harness.onInstalled = listener;
        }),
      },
      onStartup: {
        addListener: vi.fn((listener: StartupListener) => {
          harness.onStartup = listener;
        }),
      },
    },
    alarms: {
      get: harness.alarmsGet,
      create: harness.alarmsCreate,
      onAlarm: {
        addListener: vi.fn((listener: AlarmListener) => {
          harness.onAlarm = listener;
        }),
      },
    },
    contextMenus: {
      create: harness.contextMenusCreate,
      onClicked: {
        addListener: vi.fn((listener: ContextMenuClickListener) => {
          harness.onContextMenuClicked = listener;
        }),
      },
    },
    storage: {
      local: {
        get: harness.storageGet,
        set: harness.storageSet,
      },
    },
    tabs: {
      create: harness.tabsCreate,
    },
  });

  return harness;
}

async function loadBackground() {
  vi.resetModules();
  return import('./background');
}

describe('background service worker', () => {
  let harness: ChromeHarness;

  beforeEach(() => {
    vi.clearAllMocks();
    refillMock.mockResolvedValue({ status: 'ok' });
    prefetchWeatherMock.mockResolvedValue(undefined);
    harness = createChromeHarness();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('ensureAlarms', () => {
    it('creates missing wallpaper-refill and weather-refresh alarms', async () => {
      const { ensureAlarms } = await loadBackground();

      await ensureAlarms();

      expect(harness.alarmsGet).toHaveBeenCalledWith('wallpaper-refill');
      expect(harness.alarmsGet).toHaveBeenCalledWith('weather-refresh');
      expect(harness.alarmsCreate).toHaveBeenCalledTimes(2);
      expect(harness.alarmsCreate).toHaveBeenCalledWith('wallpaper-refill', {
        periodInMinutes: 180,
      });
      expect(harness.alarmsCreate).toHaveBeenCalledWith('weather-refresh', {
        periodInMinutes: 60,
      });
    });

    it('is idempotent and skips creating alarms that already exist', async () => {
      harness.alarmsGet.mockImplementation(async (name: string) =>
        name === 'wallpaper-refill' ? { name, periodInMinutes: 180 } : undefined,
      );
      const { ensureAlarms } = await loadBackground();

      await ensureAlarms();

      expect(harness.alarmsCreate).toHaveBeenCalledTimes(1);
      expect(harness.alarmsCreate).toHaveBeenCalledWith('weather-refresh', {
        periodInMinutes: 60,
      });
    });

    it('logs a warning and continues ensuring remaining alarms when one alarm fails', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      harness.alarmsGet.mockImplementation(async (name: string) => {
        if (name === 'wallpaper-refill') throw new Error('alarms unavailable');
        return undefined;
      });
      const { ensureAlarms } = await loadBackground();

      await expect(ensureAlarms()).resolves.toBeUndefined();

      expect(warnSpy).toHaveBeenCalledWith(
        '[alarms] ensure failed',
        'wallpaper-refill',
        expect.any(Error),
      );
      expect(harness.alarmsCreate).toHaveBeenCalledTimes(1);
      expect(harness.alarmsCreate).toHaveBeenCalledWith('weather-refresh', {
        periodInMinutes: 60,
      });
    });
  });

  describe('onInstalled', () => {
    it('registers both context menu entries and ensures periodic alarms', async () => {
      await loadBackground();
      expect(harness.onInstalled).toBeTypeOf('function');

      harness.onInstalled?.();
      await flushMicrotasks();

      expect(harness.contextMenusCreate).toHaveBeenCalledTimes(2);
      expect(harness.contextMenusCreate).toHaveBeenNthCalledWith(1, {
        id: 'shining-tab-parent',
        title: 'Shining Tab',
        contexts: ['page'],
        documentUrlPatterns: ['http://*/*', 'https://*/*'],
      });
      expect(harness.contextMenusCreate).toHaveBeenNthCalledWith(2, {
        id: 'add-to-shining-tab',
        parentId: 'shining-tab-parent',
        title: '添加此网页',
        contexts: ['page'],
        documentUrlPatterns: ['http://*/*', 'https://*/*'],
      });
      expect(harness.alarmsCreate).toHaveBeenCalledWith('wallpaper-refill', {
        periodInMinutes: 180,
      });
      expect(harness.alarmsCreate).toHaveBeenCalledWith('weather-refresh', {
        periodInMinutes: 60,
      });
    });
  });

  describe('onStartup', () => {
    it('ensures alarms, refills allowed wallpaper source, and prefetches weather', async () => {
      harness.storageGet.mockResolvedValue({
        [LAYOUT_STORAGE_KEY]: JSON.stringify({
          state: { wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, source: 'bing' } },
        }),
      });
      await loadBackground();

      harness.onStartup?.();
      await flushMicrotasks();

      expect(harness.alarmsCreate).toHaveBeenCalledTimes(2);
      expect(refillMock).toHaveBeenCalledTimes(1);
      expect(prefetchWeatherMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('onAlarm and refillWallpaper allowlist', () => {
    it.each(['bing', 'wallhaven', 'favorites'] as const)(
      'refills wallpaper when source "%s" is on the allowlist',
      async (source) => {
        harness.storageGet.mockResolvedValue({
          [LAYOUT_STORAGE_KEY]: JSON.stringify({
            state: { wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, source } },
          }),
        });
        await loadBackground();

        harness.onAlarm?.({ name: 'wallpaper-refill' });
        await flushMicrotasks();

        expect(engineConfigFromMock).toHaveBeenCalledWith(
          expect.objectContaining({ source }),
        );
        expect(refillMock).toHaveBeenCalledTimes(1);
        expect(prefetchWeatherMock).not.toHaveBeenCalled();
      },
    );

    it.each(['color', 'unsplash', 'local'] as const)(
      'skips wallpaper refill for non-allowlisted source "%s"',
      async (source) => {
        harness.storageGet.mockResolvedValue({
          [LAYOUT_STORAGE_KEY]: JSON.stringify({
            state: { wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, source } },
          }),
        });
        await loadBackground();

        harness.onAlarm?.({ name: 'wallpaper-refill' });
        await flushMicrotasks();

        expect(refillMock).not.toHaveBeenCalled();
      },
    );

    it('skips refill when stored layout is missing or non-string', async () => {
      harness.storageGet.mockResolvedValue({ [LAYOUT_STORAGE_KEY]: { notAString: true } });
      await loadBackground();

      harness.onAlarm?.({ name: 'wallpaper-refill' });
      await flushMicrotasks();

      expect(refillMock).not.toHaveBeenCalled();
    });

    it('catches invalid JSON and logs a warning without throwing', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      harness.storageGet.mockResolvedValue({ [LAYOUT_STORAGE_KEY]: '{broken-json' });
      await loadBackground();

      harness.onAlarm?.({ name: 'wallpaper-refill' });
      await flushMicrotasks();

      expect(refillMock).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith('[wallpaper] refill failed', expect.any(SyntaxError));
    });

    it('logs a warning when wallpaperEngine.refill returns failed status', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      refillMock.mockResolvedValue({ status: 'failed', message: 'rate limited' });
      harness.storageGet.mockResolvedValue({
        [LAYOUT_STORAGE_KEY]: JSON.stringify({
          state: { wallpaper: { ...DEFAULT_WALLPAPER_SETTINGS, source: 'wallhaven' } },
        }),
      });
      await loadBackground();

      harness.onAlarm?.({ name: 'wallpaper-refill' });
      await flushMicrotasks();

      expect(warnSpy).toHaveBeenCalledWith('[wallpaper] refill failed', 'rate limited');
    });

    it('routes weather-refresh alarm to prefetchWeatherForStoredCity', async () => {
      await loadBackground();

      harness.onAlarm?.({ name: 'weather-refresh' });
      await flushMicrotasks();

      expect(prefetchWeatherMock).toHaveBeenCalledTimes(1);
      expect(refillMock).not.toHaveBeenCalled();
    });

    it('routes pomodoro-end alarm to reconcile an expired running session in storage', async () => {
      const now = 1_700_000_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);

      harness.storageGet.mockResolvedValue({
        [LAYOUT_STORAGE_KEY]: JSON.stringify({
          version: 8,
          state: {
            widgets: { pomodoro: DEFAULT_POMODORO_SETTINGS },
            productivity: {
              pomodoro: {
                phase: 'focus',
                status: 'running',
                remainingMs: 1000,
                endAt: now - 5000,
                completedToday: 0,
                completedDate: '2023-11-14',
                cycleCount: 0,
                focusLabel: 'Deep work',
              },
            },
          },
        }),
      });
      await loadBackground();

      harness.onAlarm?.({ name: POMODORO_ALARM_NAME });
      await flushMicrotasks();

      expect(harness.storageSet).toHaveBeenCalledTimes(1);
      const written = harness.storageSet.mock.calls[0][0] as Record<string, string>;
      const envelope = JSON.parse(written[LAYOUT_STORAGE_KEY]) as {
        state: {
          productivity: {
            pomodoro: {
              phase: string;
              status: string;
              completedToday: number;
              cycleCount: number;
              endAt: number | null;
            };
          };
        };
      };
      expect(envelope.state.productivity.pomodoro).toMatchObject({
        phase: 'shortBreak',
        status: 'idle',
        completedToday: 1,
        cycleCount: 1,
        endAt: null,
      });
    });

    it('ignores unknown alarm names without side effects', async () => {
      await loadBackground();

      harness.onAlarm?.({ name: 'unrelated-alarm' });
      await flushMicrotasks();

      expect(refillMock).not.toHaveBeenCalled();
      expect(prefetchWeatherMock).not.toHaveBeenCalled();
      expect(harness.storageGet).not.toHaveBeenCalled();
      expect(harness.storageSet).not.toHaveBeenCalled();
    });
  });

  describe('contextMenus.onClicked', () => {
    it('persists pendingShortcut and opens chrome://newtab when add-to-shining-tab is clicked', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1_710_000_000_123);
      await loadBackground();

      harness.onContextMenuClicked?.(
        { menuItemId: 'add-to-shining-tab' },
        { url: 'https://example.com/docs', title: 'Example Docs' },
      );

      expect(harness.storageSet).toHaveBeenCalledWith(
        {
          pendingShortcut: {
            url: 'https://example.com/docs',
            title: 'Example Docs',
            timestamp: 1_710_000_000_123,
          },
        },
        expect.any(Function),
      );
      expect(harness.tabsCreate).toHaveBeenCalledWith({ url: 'chrome://newtab' });
    });

    it('defaults missing tab url and title to empty strings', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1_710_000_000_456);
      await loadBackground();

      harness.onContextMenuClicked?.({ menuItemId: 'add-to-shining-tab' }, {});

      expect(harness.storageSet).toHaveBeenCalledWith(
        {
          pendingShortcut: {
            url: '',
            title: '',
            timestamp: 1_710_000_000_456,
          },
        },
        expect.any(Function),
      );
      expect(harness.tabsCreate).toHaveBeenCalledWith({ url: 'chrome://newtab' });
    });

    it('ignores clicks for other menu items or when tab is missing', async () => {
      await loadBackground();

      harness.onContextMenuClicked?.(
        { menuItemId: 'shining-tab-parent' },
        { url: 'https://example.com', title: 'Example' },
      );
      harness.onContextMenuClicked?.({ menuItemId: 'add-to-shining-tab' }, undefined);

      expect(harness.storageSet).not.toHaveBeenCalled();
      expect(harness.tabsCreate).not.toHaveBeenCalled();
    });
  });
});
