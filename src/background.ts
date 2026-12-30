// Background service worker: shortcut context menu + wallpaper prefetch alarm.
import { engineConfigFrom, wallpaperEngine } from './wallpaper';
import { migrateProductivity, migrateWallpaper, migrateWidgets } from './store/migrations';
import {
  LAYOUT_STORAGE_KEY,
  prefetchWeatherForStoredCity,
} from './widgets/weather/weatherCache';
import { POMODORO_ALARM_NAME, reconcilePomodoro } from './widgets/pomodoro/pomodoroTimer';

const REFILL_ALARM = 'wallpaper-refill';
const REFILL_PERIOD_MINUTES = 180;
const WEATHER_ALARM = 'weather-refresh';
const WEATHER_PERIOD_MINUTES = 60;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads persisted settings and tops up the queue for remote sources. Never throws. */
const refillWallpaper = async (): Promise<void> => {
  try {
    const stored = await chrome.storage.local.get(LAYOUT_STORAGE_KEY);
    const raw = stored[LAYOUT_STORAGE_KEY];
    if (typeof raw !== 'string') return;

    const parsed: unknown = JSON.parse(raw);
    const settings = migrateWallpaper(isRecord(parsed) && isRecord(parsed.state) ? parsed.state.wallpaper : undefined);
    if (settings.source !== 'bing' && settings.source !== 'wallhaven' && settings.source !== 'favorites') return;

    const result = await wallpaperEngine.refill(engineConfigFrom(settings));
    if (result.status === 'failed') {
      console.warn('[wallpaper] refill failed', result.message);
    }
  } catch (error) {
    console.warn('[wallpaper] refill failed', error);
  }
};

/** Creates each periodic alarm only when it is missing (keeps an existing schedule). Never throws. */
export const ensureAlarms = async (): Promise<void> => {
  const wanted: Array<[string, number]> = [
    [REFILL_ALARM, REFILL_PERIOD_MINUTES],
    [WEATHER_ALARM, WEATHER_PERIOD_MINUTES],
  ];
  for (const [name, periodInMinutes] of wanted) {
    try {
      const existing = await chrome.alarms.get(name);
      if (!existing) await chrome.alarms.create(name, { periodInMinutes });
    } catch (error) {
      console.warn('[alarms] ensure failed', name, error);
    }
  }
};

chrome.runtime.onInstalled.addListener(() => {
  // Create context menu
  chrome.contextMenus.create({
    id: 'shining-tab-parent',
    title: 'Shining Tab',
    contexts: ['page'],
    documentUrlPatterns: ['http://*/*', 'https://*/*'],
  });

  chrome.contextMenus.create({
    id: 'add-to-shining-tab',
    parentId: 'shining-tab-parent',
    title: '添加此网页',
    contexts: ['page'],
    documentUrlPatterns: ['http://*/*', 'https://*/*'],
  });

  void ensureAlarms();
});

chrome.runtime.onStartup.addListener(() => {
  // DESIGN §10.4.1: alarms may be cleared by a browser restart, so re-create them here too.
  void ensureAlarms();
  void refillWallpaper();
  void prefetchWeatherForStoredCity();
});

/** Reconciles an expired Pomodoro session in persisted storage when the wakeup alarm fires. */
const handlePomodoroAlarm = async (): Promise<void> => {
  try {
    const stored = await chrome.storage.local.get(LAYOUT_STORAGE_KEY);
    const raw = stored[LAYOUT_STORAGE_KEY];
    if (typeof raw !== 'string') return;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.state)) return;

    const widgets = migrateWidgets(parsed.state.widgets);
    const productivity = migrateProductivity(parsed.state.productivity, widgets.pomodoro);
    const { state: nextPomodoro, completedPhase } = reconcilePomodoro(
      productivity.pomodoro,
      widgets.pomodoro,
      Date.now(),
    );
    if (completedPhase === null) return;

    const nextEnvelope = {
      ...parsed,
      state: {
        ...parsed.state,
        productivity: {
          ...productivity,
          pomodoro: nextPomodoro,
        },
      },
    };
    await chrome.storage.local.set({ [LAYOUT_STORAGE_KEY]: JSON.stringify(nextEnvelope) });
  } catch (error) {
    console.warn('[pomodoro] alarm reconcile failed', error);
  }
};

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === REFILL_ALARM) void refillWallpaper();
  if (alarm.name === WEATHER_ALARM) void prefetchWeatherForStoredCity();
  if (alarm.name === POMODORO_ALARM_NAME) void handlePomodoroAlarm();
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'add-to-shining-tab' && tab) {
    // Store pending shortcut data
    const shortcutData = {
      url: tab.url || '',
      title: tab.title || '',
      timestamp: Date.now(),
    };

    chrome.storage.local.set({ pendingShortcut: shortcutData }, () => {
      // Open new tab (which will show Shining Tab and process the pending shortcut)
      chrome.tabs.create({ url: 'chrome://newtab' });
    });
  }
});
