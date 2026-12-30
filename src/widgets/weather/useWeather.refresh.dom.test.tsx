// @vitest-environment jsdom
/**
 * DESIGN §10.4.1 regression coverage: "已打开页面的更新" (storage push + 60 s tick),
 * "刷新失败后重试" (15 s → 30 s → 1 → 2 → 5 → 15 min, `online`, visibility) and
 * "后台定时器" (ensureAlarms).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { WeatherWidget } from './WeatherWidget';
import {
  WEATHER_TICK_MS,
  WeatherRequestError,
  oldDataSuffix,
  requestWeather,
  weatherCacheKey,
  type WeatherSnapshot,
} from './weatherCache';
import type * as WeatherCacheModule from './weatherCache';
import { useWeather } from './useWeather';

// The hook's only network entry point is `requestWeather`; scripting it keeps request counts exact.
vi.mock('./weatherCache', async (importOriginal) => {
  const actual = await importOriginal<typeof WeatherCacheModule>();
  return { ...actual, requestWeather: vi.fn() };
});

// background.ts wires the wallpaper engine at import time; the alarm tests do not need it.
vi.mock('../../wallpaper', () => ({
  engineConfigFrom: () => ({ source: 'bing', rotation: 'manual' }),
  wallpaperEngine: { refill: async () => ({ status: 'empty' }) },
}));

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const NOW = Date.UTC(2026, 10, 16, 12, 0, 0);

const HANGZHOU = {
  name: '杭州',
  latitude: 30.29365,
  longitude: 120.16142,
  admin: '浙江省',
  country: '中国',
};
const CACHE_KEY = weatherCacheKey(HANGZHOU.latitude, HANGZHOU.longitude);
/** A different city's cache entry — the hook must ignore it. */
const OTHER_KEY = weatherCacheKey(31.23, 121.47);

const snapshot = (fetchedAt: number, temperature = 18): WeatherSnapshot => ({
  current: { temperature, apparentTemperature: 17, code: 1, isDay: true },
  days: [
    { date: '2026-11-16', code: 1, max: 22, min: 12 },
    { date: '2026-11-17', code: 2, max: 21, min: 11 },
  ],
  locationName: '杭州',
  isAuto: false,
  fetchedAt,
});

const requestMock = vi.mocked(requestWeather);

/** Scripted replies, one per request; an empty queue means the request never settles. */
let script: Array<() => Promise<WeatherSnapshot | null>> = [];

const rejectNetwork = async (): Promise<WeatherSnapshot | null> => {
  throw new WeatherRequestError('网络不可用', 'network');
};

/** Let promise chains after a render settle; fake timers mean `waitFor` cannot be used. */
const settle = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
};

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

let visibility: 'visible' | 'hidden' = 'visible';

type ChangeListener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;

/** `chrome.storage` double with a hand-fired `onChanged` stream, like the real extension. */
function installChromeStorage(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  const listeners = new Set<ChangeListener>();
  const removeListener = vi.fn((listener: ChangeListener) => {
    listeners.delete(listener);
  });
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        async get(keys?: string | string[] | null) {
          if (keys === null || keys === undefined) return Object.fromEntries(data);
          const list = Array.isArray(keys) ? keys : [keys];
          return Object.fromEntries(
            list.filter((key) => data.has(key)).map((key) => [key, data.get(key)]),
          );
        },
        async set(items: Record<string, unknown>) {
          for (const [key, value] of Object.entries(items)) data.set(key, value);
        },
        async remove(keys: string | string[]) {
          for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
        },
      },
      onChanged: {
        addListener: (listener: ChangeListener) => {
          listeners.add(listener);
        },
        removeListener,
      },
    },
  });

  const emit = (changes: Record<string, { newValue?: unknown }>, area = 'local') => {
    for (const listener of [...listeners]) listener(changes, area);
  };

  return { data, emit, listeners, removeListener };
}

describe('useWeather refresh / push', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });
    script = [];
    requestMock.mockReset();
    requestMock.mockImplementation(() => {
      const next = script.shift();
      return next ? next() : new Promise<WeatherSnapshot | null>(() => {});
    });
    useLayoutStore.setState((state) => ({
      widgets: {
        ...state.widgets,
        weather: { locationMode: 'city', city: HANGZHOU },
      },
    }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('R1 失败后按 15s/30s/1/2/5/15 分钟重试，最后一次成功替换旧快照', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 11 * HOUR)));
    const fresh = snapshot(NOW + 39 * MINUTE, 25);
    script.push(
      rejectNetwork,
      rejectNetwork,
      rejectNetwork,
      rejectNetwork,
      rejectNetwork,
      rejectNetwork,
      rejectNetwork,
      async () => fresh,
    );

    const { result } = renderHook(() => useWeather());
    await settle();

    // 失败后仍显示旧快照。
    expect(result.current.status).toBe('ready');
    expect(result.current.snapshot?.fetchedAt).toBe(NOW - 11 * HOUR);
    expect(result.current.snapshot?.current.temperature).toBe(18);
    expect(requestMock).toHaveBeenCalledTimes(1);

    // 第 2 次：失败后 +15 秒。
    await advance(15 * SECOND - 1000);
    expect(requestMock).toHaveBeenCalledTimes(1);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(2);

    // 第 3 次：+30 秒。
    await advance(30 * SECOND - 1000);
    expect(requestMock).toHaveBeenCalledTimes(2);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(3);

    // 第 4 次：+1 分钟。
    await advance(MINUTE - 1000);
    expect(requestMock).toHaveBeenCalledTimes(3);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(4);

    // 第 5 次：+2 分钟。
    await advance(2 * MINUTE - 1000);
    expect(requestMock).toHaveBeenCalledTimes(4);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(5);

    // 第 6 次：+5 分钟。
    await advance(5 * MINUTE - 1000);
    expect(requestMock).toHaveBeenCalledTimes(5);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(6);

    // 第 7 次：+15 分钟。
    await advance(15 * MINUTE - 1000);
    expect(requestMock).toHaveBeenCalledTimes(6);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(7);

    // 第 8 次：仍是 +15 分钟，这次成功。
    await advance(15 * MINUTE - 1000);
    expect(requestMock).toHaveBeenCalledTimes(7);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(8);

    // 成功：温度和 fetchedAt 都换成新值。
    expect(result.current.status).toBe('ready');
    expect(result.current.snapshot?.current.temperature).toBe(25);
    expect(result.current.snapshot?.fetchedAt).toBe(fresh.fetchedAt);
  });

  it('R2 chrome.storage.onChanged：新鲜缓存不发请求，只接受本地 area 的更新快照', async () => {
    const fake = installChromeStorage({ [CACHE_KEY]: JSON.stringify(snapshot(NOW - 10 * MINUTE)) });

    const { result } = renderHook(() => useWeather());
    await settle();

    expect(requestMock).toHaveBeenCalledTimes(0);
    expect(result.current.snapshot?.current.temperature).toBe(18);

    // 更新的快照（温度不同）→ 无请求替换。
    const newer = snapshot(NOW - MINUTE, 25);
    fake.data.set(CACHE_KEY, JSON.stringify(newer));
    await act(async () => {
      fake.emit({ [CACHE_KEY]: { newValue: JSON.stringify(newer) } });
    });
    expect(result.current.snapshot?.current.temperature).toBe(25);
    expect(result.current.snapshot?.fetchedAt).toBe(newer.fetchedAt);
    expect(requestMock).toHaveBeenCalledTimes(0);

    // 其它城市的键 → 不变。
    await act(async () => {
      fake.emit({ [OTHER_KEY]: { newValue: JSON.stringify(snapshot(NOW, 31)) } });
    });
    expect(result.current.snapshot?.current.temperature).toBe(25);

    // 更旧的 fetchedAt → 不变。
    await act(async () => {
      fake.emit({ [CACHE_KEY]: { newValue: JSON.stringify(snapshot(NOW - 2 * HOUR, 30)) } });
    });
    expect(result.current.snapshot?.current.temperature).toBe(25);

    // area 不是 local → 不变。
    await act(async () => {
      fake.emit({ [CACHE_KEY]: { newValue: JSON.stringify(snapshot(NOW, 32)) } }, 'sync');
    });
    expect(result.current.snapshot?.current.temperature).toBe(25);
    expect(requestMock).toHaveBeenCalledTimes(0);
  });

  it('R2b localStorage 回退路径：storage 事件同样无请求替换快照', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 10 * MINUTE)));

    const { result } = renderHook(() => useWeather());
    await settle();
    expect(result.current.snapshot?.current.temperature).toBe(18);
    expect(requestMock).toHaveBeenCalledTimes(0);

    const newer = snapshot(NOW - MINUTE, 27);
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: CACHE_KEY, newValue: JSON.stringify(newer) }),
      );
    });

    expect(result.current.snapshot?.current.temperature).toBe(27);
    expect(result.current.snapshot?.fetchedAt).toBe(newer.fetchedAt);
    expect(requestMock).toHaveBeenCalledTimes(0);
  });

  it('R3 每 60 秒走字：11小时前 → 12小时前（请求一直挂起）', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 11 * HOUR)));

    const view = render(<WeatherWidget />);
    await settle();

    expect(view.getByTestId('weather-current').textContent).toContain('11小时前');

    await advance(HOUR);

    expect(view.getByTestId('weather-current').textContent).toContain('12小时前');
    view.unmount();
  });

  it('R3b 隐藏标签页期间多个 60 秒 tick 不触发额外渲染，恢复可见后更新相对时间并刷新过期缓存', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 11 * HOUR)));
    script.push(rejectNetwork);

    let renders = 0;
    function Probe() {
      renders += 1;
      const { snapshot: current } = useWeather();
      return <div data-testid="probe-age">{current ? oldDataSuffix(current.fetchedAt) : ''}</div>;
    }

    const view = render(<Probe />);
    await settle();
    expect(view.getByTestId('probe-age').textContent).toBe(' · 11小时前');
    expect(requestMock).toHaveBeenCalledTimes(1);

    visibility = 'hidden';
    const rendersWhileVisible = renders;

    // Advance by 60 ticks (1 hour) while hidden: zero extra renders and no extra fetches.
    await advance(60 * WEATHER_TICK_MS);
    expect(renders).toBe(rendersWhileVisible);
    expect(requestMock).toHaveBeenCalledTimes(1);

    // Returning to visible increments tick (updates relative age) and triggers opportunisticRefresh.
    visibility = 'visible';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await settle();

    expect(renders).toBeGreaterThan(rendersWhileVisible);
    expect(view.getByTestId('probe-age').textContent).toBe(' · 12小时前');
    expect(requestMock).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it('R4a online：第 2 次请求在途时不新增请求', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 11 * HOUR)));
    // 只有第 1 次失败；第 2 次（+15 秒自动发出）用永不 settle 的请求挂起。
    script.push(rejectNetwork);

    const { result } = renderHook(() => useWeather());
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(1);

    // 第 2 次在 +15 秒自动发出并挂起。
    await advance(15 * SECOND);
    expect(requestMock).toHaveBeenCalledTimes(2);

    // 距第 1 次发起 30 秒：请求在途 → online 不新增。
    await advance(15 * SECOND);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(2);
    expect(result.current.snapshot?.fetchedAt).toBe(NOW - 11 * HOUR);
  });

  it('R4b online：距上次发起 25 秒时跳过，退避到点照常重试', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 11 * HOUR)));
    const second = Promise.withResolvers<WeatherSnapshot | null>();
    script.push(rejectNetwork, () => second.promise);

    renderHook(() => useWeather());
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(1);

    // 第 2 次在 +15 秒发出，并在发起后 5 秒（+20 秒）失败 → 下次退避 +30 秒，即 +50 秒。
    await advance(15 * SECOND);
    expect(requestMock).toHaveBeenCalledTimes(2);
    await advance(5 * SECOND);
    await act(async () => {
      second.reject(new WeatherRequestError('网络不可用', 'network'));
      await vi.advanceTimersByTimeAsync(0);
    });

    // 距第 2 次发起 25 秒 → online 跳过。
    await advance(20 * SECOND);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(2);

    // 退避到点（+50 秒）照常发出第 3 次。
    await advance(10 * SECOND - 1000);
    expect(requestMock).toHaveBeenCalledTimes(2);
    await advance(1000);
    expect(requestMock).toHaveBeenCalledTimes(3);
  });

  it('R4c online：距上次发起已过 60 秒且退避未到点 → 立即新增一次请求', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 11 * HOUR)));
    script.push(rejectNetwork, rejectNetwork, rejectNetwork, rejectNetwork, rejectNetwork, rejectNetwork);

    renderHook(() => useWeather());
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(1);

    // 连续失败推进到 5 分钟档位：+15s → +45s → +105s → +225s 各发一次。
    await advance(15 * SECOND);
    expect(requestMock).toHaveBeenCalledTimes(2);
    await advance(30 * SECOND);
    expect(requestMock).toHaveBeenCalledTimes(3);
    await advance(MINUTE);
    expect(requestMock).toHaveBeenCalledTimes(4);
    await advance(2 * MINUTE);
    expect(requestMock).toHaveBeenCalledTimes(5);

    // 该档位要再等 5 分钟；70 秒后距上次发起已超过 60 秒，退避尚未到点。
    await advance(70 * SECOND);
    expect(requestMock).toHaveBeenCalledTimes(5);

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(6);
  });

  it('R5 隐藏时不按退避重试，恢复可见后立即发出下一次请求', async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot(NOW - 11 * HOUR)));
    script.push(rejectNetwork);

    renderHook(() => useWeather());
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(1);

    visibility = 'hidden';
    // 退避计时器（15 秒）到点，但页面不可见 → 不发请求。
    await advance(15 * SECOND);
    expect(requestMock).toHaveBeenCalledTimes(1);

    // 再走两分钟（含两次 tick），仍不可见 → 不发请求。
    await advance(2 * MINUTE);
    expect(requestMock).toHaveBeenCalledTimes(1);

    visibility = 'visible';
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(requestMock).toHaveBeenCalledTimes(2);
  });

  it('R6 无缓存失败：保持 error，自动重试不回到 loading，成功后 ready', async () => {
    const retryPending = Promise.withResolvers<WeatherSnapshot | null>();
    script.push(rejectNetwork, () => retryPending.promise);

    const { result } = renderHook(() => useWeather());
    await settle();

    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('网络不可用');
    expect(result.current.snapshot).toBeNull();

    // 自动重试在 +15 秒发出并挂起：状态仍是 error，不回到 loading。
    await advance(15 * SECOND);
    expect(requestMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('网络不可用');

    const recovered = snapshot(NOW + 15 * SECOND, 22);
    retryPending.resolve(recovered);
    await settle();

    expect(result.current.status).toBe('ready');
    expect(result.current.error).toBeNull();
    expect(result.current.snapshot?.current.temperature).toBe(22);
  });

  it('R6b retry() 在无缓存时有一瞬间的 loading（原有行为）', async () => {
    script.push(rejectNetwork);

    const { result } = renderHook(() => useWeather());
    await settle();
    expect(result.current.status).toBe('error');

    const retryPending = Promise.withResolvers<WeatherSnapshot | null>();
    script.push(() => retryPending.promise);
    act(() => {
      result.current.retry();
    });

    expect(result.current.status).toBe('loading');
    expect(result.current.error).toBeNull();
    expect(requestMock).toHaveBeenCalledTimes(2);

    retryPending.resolve(snapshot(NOW + MINUTE, 24));
    await settle();
    expect(result.current.status).toBe('ready');
    expect(result.current.snapshot?.current.temperature).toBe(24);
  });

  it('R7 unmount 后不再重试，并移除 onChanged 监听', async () => {
    const fake = installChromeStorage({ [CACHE_KEY]: JSON.stringify(snapshot(NOW - 11 * HOUR)) });
    script.push(rejectNetwork);

    const { unmount } = renderHook(() => useWeather());
    await settle();
    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(fake.listeners.size).toBe(1);

    unmount();
    expect(fake.removeListener).toHaveBeenCalledTimes(1);
    expect(fake.listeners.size).toBe(0);

    await advance(30 * MINUTE);
    expect(requestMock).toHaveBeenCalledTimes(1);
  });
});

describe('background ensureAlarms', () => {
  type Listener = (...args: unknown[]) => void;

  function installBackgroundChrome(getImpl: (name: string) => Promise<unknown>) {
    const startup: Listener[] = [];
    const installed: Listener[] = [];
    const alarms: Listener[] = [];
    const menuClicks: Listener[] = [];
    const get = vi.fn(getImpl);
    const create = vi.fn(async () => {});

    vi.stubGlobal('chrome', {
      runtime: {
        onInstalled: { addListener: (listener: Listener) => installed.push(listener) },
        onStartup: { addListener: (listener: Listener) => startup.push(listener) },
      },
      alarms: {
        get,
        create,
        onAlarm: { addListener: (listener: Listener) => alarms.push(listener) },
      },
      contextMenus: {
        create: vi.fn(),
        onClicked: { addListener: (listener: Listener) => menuClicks.push(listener) },
      },
      storage: {
        local: {
          async get() {
            return {};
          },
          async set() {},
          async remove() {},
        },
      },
    });

    return { get, create, startup, installed, alarms, menuClicks };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('R8a 缺失时创建 weather-refresh(60) 与 wallpaper-refill(180)', async () => {
    const fake = installBackgroundChrome(async () => undefined);
    // Static import would run background.ts before the chrome stubs exist; the test is about load wiring.
    const { ensureAlarms } = await import('../../background');

    await ensureAlarms();

    expect(fake.get.mock.calls.map(([name]) => name)).toEqual([
      'wallpaper-refill',
      'weather-refresh',
    ]);
    expect(fake.create.mock.calls).toEqual([
      ['wallpaper-refill', { periodInMinutes: 180 }],
      ['weather-refresh', { periodInMinutes: 60 }],
    ]);
  });

  it('R8b 已存在的 alarm 不重复创建', async () => {
    const fake = installBackgroundChrome(async (name) => ({ name, periodInMinutes: 60 }));
    const { ensureAlarms } = await import('../../background');

    await ensureAlarms();

    expect(fake.get).toHaveBeenCalledTimes(2);
    expect(fake.create).not.toHaveBeenCalled();
  });

  it('R8c onStartup 也走 ensureAlarms', async () => {
    const fake = installBackgroundChrome(async () => undefined);
    await import('../../background');

    expect(fake.startup).toHaveLength(1);
    await act(async () => {
      fake.startup[0]();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(fake.get.mock.calls.map(([name]) => name).sort()).toEqual([
      'wallpaper-refill',
      'weather-refresh',
    ]);
    expect(fake.create).toHaveBeenCalledTimes(2);
  });
});
