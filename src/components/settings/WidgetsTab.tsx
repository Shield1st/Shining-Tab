import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Globe2, MapPin, Plus, Volume2, X } from 'lucide-react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  MAX_CLOCK_CUSTOM_MOTTO_LENGTH,
  MAX_CLOCK_GREETING_NAME_LENGTH,
  MAX_WORLD_CLOCK_CITIES,
  type WorldClockCity,
} from '../../store/migrations';
import { FetchAbortError, fetchWithTimeout, readBoundedJson } from '../../utils/fetchResilience';
import {
  CLOCK_FONT_STYLE_OPTIONS,
  CLOCK_FONT_WEIGHT_OPTIONS,
} from '../../widgets/clock/clockTypography';
import { searchCuratedCities, type CuratedWorldCity } from '../../widgets/world-clock/cities';
import {
  AMBIENT_SOUND_OPTIONS,
  playPomodoroChime,
  unlockPomodoroAudio,
} from '../../widgets/pomodoro/pomodoroAudio';
import { HintText } from './ui/HintText';
import { SegmentedControl } from './ui/SegmentedControl';
import { SettingsBlock } from './ui/SettingsBlock';
import { SettingsCard } from './ui/SettingsCard';
import { SettingsRow } from './ui/SettingsRow';
import { SettingsSection } from './ui/SettingsSection';
import { Switch } from './ui/Switch';
import { inputClass, smallButtonClass } from './ui/styles';

const FOCUS_DURATION_OPTIONS = [
  { id: '15', name: '15 分钟' },
  { id: '25', name: '25 分钟' },
  { id: '45', name: '45 分钟' },
] as const;

const SHORT_BREAK_OPTIONS = [
  { id: '5', name: '5 分钟' },
  { id: '10', name: '10 分钟' },
  { id: '15', name: '15 分钟' },
] as const;

const LONG_BREAK_OPTIONS = [
  { id: '15', name: '15 分钟' },
  { id: '20', name: '20 分钟' },
  { id: '30', name: '30 分钟' },
] as const;

const CALENDAR_WEEK_START_OPTIONS = [
  { id: 'monday', name: '周一' },
  { id: 'sunday', name: '周日' },
] as const;

export const GEOCODE_TIMEOUT_MS = 8_000;
const GEOCODE_MAX_BYTES = 256 * 1024;

interface GeocodeResult {
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country?: string;
}

function CitySearch() {
  const weather = useLayoutStore((state) => state.widgets.weather);
  const setWidgetSettings = useLayoutStore((state) => state.setWidgetSettings);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
      controllerRef.current?.abort();
    },
    [],
  );

  const search = (value: string) => {
    window.clearTimeout(timerRef.current);
    controllerRef.current?.abort();

    const trimmed = value.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      setFailed(false);
      return;
    }

    setLoading(true);
    setFailed(false);

    const controller = new AbortController();
    controllerRef.current = controller;

    timerRef.current = window.setTimeout(() => {
      const params = new URLSearchParams({ name: trimmed, count: '8', language: 'zh' });
      fetchWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`,
        { signal: controller.signal },
        { timeoutMs: GEOCODE_TIMEOUT_MS },
      )
        .then((response) => readBoundedJson<{ results?: GeocodeResult[] }>(response, GEOCODE_MAX_BYTES))
        .then((data) => {
          if (controller.signal.aborted) return;
          setResults(Array.isArray(data.results) ? data.results : []);
          setLoading(false);
        })
        .catch((error) => {
          if (controller.signal.aborted || error instanceof FetchAbortError) return;
          setResults([]);
          setLoading(false);
          setFailed(true);
        });
    }, 300);
  };

  const selectCity = (result: GeocodeResult) => {
    setWidgetSettings({
      weather: {
        city: {
          name: result.name,
          latitude: result.latitude,
          longitude: result.longitude,
          admin: result.admin1,
          country: result.country,
        },
      },
    });
  };

  return (
    <SettingsCard>
      <SettingsBlock
        htmlFor="weather-city-input"
        label={
          <span className="flex items-center gap-2">
            <MapPin size={16} className="shrink-0 text-zinc-400" />
            <span className="truncate">当前：{weather.city?.name ?? '未选择'}</span>
          </span>
        }
        hint={loading ? '搜索中…' : failed ? '搜索失败，请重试' : undefined}
        hintTone={loading ? undefined : failed ? 'warning' : undefined}
        footer={
          results.length > 0 ? (
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {results.map((result, index) => (
                <button
                  key={`${result.name}-${result.latitude}-${result.longitude}`}
                  type="button"
                  data-testid={`weather-city-result-${index}`}
                  onClick={() => selectCity(result)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-zinc-700 transition-colors hover:bg-white dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {[result.name, result.admin1, result.country].filter(Boolean).join(' · ')}
                  </span>
                  {weather.city?.latitude === result.latitude &&
                    weather.city.longitude === result.longitude && <Check size={14} />}
                </button>
              ))}
            </div>
          ) : undefined
        }
      >
        <input
          id="weather-city-input"
          data-testid="weather-city-input"
          type="text"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            search(event.target.value);
          }}
          placeholder="搜索城市，例如 杭州"
          className={inputClass}
        />
      </SettingsBlock>
    </SettingsCard>
  );
}

function WorldClockSettingsCard() {
  const cities = useLayoutStore((state) => state.widgets.worldClock.cities);
  const setWidgetSettings = useLayoutStore((state) => state.setWidgetSettings);
  const [query, setQuery] = useState('');

  const matches = useMemo(() => searchCuratedCities(query).slice(0, 8), [query]);
  const isAtCap = cities.length >= MAX_WORLD_CLOCK_CITIES;

  const isCityAdded = (candidate: CuratedWorldCity) =>
    cities.some(
      (city) =>
        city.id === candidate.id ||
        (city.timeZone === candidate.timeZone && city.name === candidate.name),
    );

  const addCity = (candidate: CuratedWorldCity) => {
    if (isAtCap || isCityAdded(candidate)) return;
    const next: WorldClockCity[] = [
      ...cities,
      { id: candidate.id, name: candidate.name, timeZone: candidate.timeZone },
    ];
    setWidgetSettings({ worldClock: { cities: next } });
    setQuery('');
  };

  const removeCity = (id: string) => {
    setWidgetSettings({
      worldClock: { cities: cities.filter((city) => city.id !== id) },
    });
  };

  return (
    <SettingsCard testId="world-clock-settings-card">
      {cities.length === 0 ? (
        <HintText testId="world-clock-empty-hint">
          尚未添加城市，搜索下方城市即可添加（最多 {MAX_WORLD_CLOCK_CITIES} 个）
        </HintText>
      ) : (
        cities.map((city) => (
          <SettingsRow
            key={city.id}
            testId={`world-clock-selected-${city.id}`}
            label={
              <span className="flex min-w-0 items-center gap-2">
                <Globe2 size={15} className="shrink-0 text-zinc-400" />
                <span className="truncate">{city.name}</span>
                <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">
                  {city.timeZone}
                </span>
              </span>
            }
            control={
              <button
                type="button"
                aria-label={`移除 ${city.name}`}
                data-testid={`world-clock-remove-${city.id}`}
                onClick={() => removeCity(city.id)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-100"
              >
                <X size={14} />
              </button>
            }
          />
        ))
      )}

      <SettingsBlock
        htmlFor="world-clock-city-input"
        label="添加城市"
        labelRight={`${cities.length}/${MAX_WORLD_CLOCK_CITIES}`}
        hint={
          isAtCap
            ? `已达上限（最多 ${MAX_WORLD_CLOCK_CITIES} 个城市），移除后可继续添加`
            : '支持中文名、英文名或 IANA 时区，离线可用；紧凑样式显示前 2 个，宽幅样式显示全部 4 个'
        }
        footer={
          query.trim().length > 0 ? (
            matches.length > 0 ? (
              <div className="max-h-56 space-y-1 overflow-y-auto" data-testid="world-clock-city-results">
                {matches.map((city) => {
                  const added = isCityAdded(city);
                  const disabled = added || isAtCap;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      disabled={disabled}
                      data-testid={`world-clock-city-result-${city.id}`}
                      onClick={() => addCity(city)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-zinc-700 transition-colors hover:bg-white disabled:cursor-default disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-white/10"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {city.name} · {city.region}
                        <span className="ml-1.5 text-xs text-zinc-400 dark:text-zinc-500">
                          {city.timeZone}
                        </span>
                      </span>
                      {added ? <Check size={14} /> : <Plus size={14} className="opacity-60" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <HintText testId="world-clock-no-results">未找到匹配城市，可尝试东京、London 或 America/New_York</HintText>
            )
          ) : undefined
        }
      >
        <input
          id="world-clock-city-input"
          data-testid="world-clock-city-input"
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索城市或时区，例如 东京 / San Francisco"
          className={inputClass}
        />
      </SettingsBlock>
    </SettingsCard>
  );
}

/** DESIGN §10.6: clock switches, world clock cities, weather city, and focus timer settings. */
export function WidgetsTab() {
  const clock = useLayoutStore((state) => state.widgets.clock);
  const calendar = useLayoutStore((state) => state.widgets.calendar);
  const pomodoro = useLayoutStore((state) => state.widgets.pomodoro);
  const showFocusGlance = useLayoutStore((state) => state.widgets.showFocusGlance);
  const setWidgetSettings = useLayoutStore((state) => state.setWidgetSettings);

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection title="时钟" testId="settings-section-clock">
        <SettingsRow
          label="24 小时制"
          htmlFor="clock-hour24"
          control={
            <Switch
              id="clock-hour24"
              checked={clock.hour24}
              onChange={(hour24) => setWidgetSettings({ clock: { hour24 } })}
            />
          }
        />
        <SettingsRow
          label="显示秒"
          htmlFor="clock-show-seconds"
          control={
            <Switch
              id="clock-show-seconds"
              checked={clock.showSeconds}
              onChange={(showSeconds) => setWidgetSettings({ clock: { showSeconds } })}
            />
          }
        />
        <SettingsRow
          label="显示农历"
          htmlFor="clock-show-lunar"
          control={
            <Switch
              id="clock-show-lunar"
              checked={clock.showLunar}
              onChange={(showLunar) => setWidgetSettings({ clock: { showLunar } })}
            />
          }
        />
        <SettingsBlock
          testId="clock-show-greeting-block"
          hint="显示在极简、大字横幅与纯净壁纸时钟"
        >
          <SettingsRow
            label="显示时段问候"
            htmlFor="clock-show-greeting"
            control={
              <Switch
                id="clock-show-greeting"
                testId="clock-show-greeting-switch"
                checked={clock.showGreeting}
                onChange={(showGreeting) => setWidgetSettings({ clock: { showGreeting } })}
              />
            }
          />
        </SettingsBlock>
        <SettingsBlock
          testId="clock-show-quote-block"
          hint="显示在极简、大字横幅与纯净壁纸时钟"
        >
          <SettingsRow
            label="显示每日一言"
            htmlFor="clock-show-quote"
            control={
              <Switch
                id="clock-show-quote"
                testId="clock-show-quote-switch"
                checked={clock.showQuote}
                onChange={(showQuote) => setWidgetSettings({ clock: { showQuote } })}
              />
            }
          />
        </SettingsBlock>
        <SettingsBlock label="时钟字体">
          <SegmentedControl
            value={clock.fontStyle}
            options={CLOCK_FONT_STYLE_OPTIONS}
            onChange={(fontStyle) => setWidgetSettings({ clock: { fontStyle } })}
            testIdPrefix="clock-font-style"
            ariaLabel="时钟字体"
          />
        </SettingsBlock>
        <SettingsBlock label="时钟字重">
          <SegmentedControl
            value={clock.fontWeight}
            options={CLOCK_FONT_WEIGHT_OPTIONS}
            onChange={(fontWeight) => setWidgetSettings({ clock: { fontWeight } })}
            testIdPrefix="clock-font-weight"
            ariaLabel="时钟字重"
          />
        </SettingsBlock>
        {clock.showGreeting && (
          <SettingsBlock
            label="问候称呼（可选）"
            htmlFor="clock-greeting-name"
            hint="留空时仅显示时段问候，显示在极简、大字横幅与纯净壁纸时钟"
          >
            <input
              id="clock-greeting-name"
              data-testid="clock-greeting-name-input"
              type="text"
              value={clock.greetingName}
              maxLength={MAX_CLOCK_GREETING_NAME_LENGTH}
              placeholder="例如：林深、小光"
              onChange={(event) =>
                setWidgetSettings({
                  clock: { greetingName: event.target.value.slice(0, MAX_CLOCK_GREETING_NAME_LENGTH) },
                })
              }
              className={inputClass}
            />
          </SettingsBlock>
        )}
        {clock.showQuote && (
          <SettingsBlock
            label="自定义座右铭（可选）"
            htmlFor="clock-custom-motto"
            hint="留空时每日自动轮换内置离线一言（零网络请求）；填写后将替代每日一言"
          >
            <input
              id="clock-custom-motto"
              data-testid="clock-custom-motto-input"
              type="text"
              value={clock.customMotto}
              maxLength={MAX_CLOCK_CUSTOM_MOTTO_LENGTH}
              placeholder="输入一句喜欢的座右铭"
              onChange={(event) =>
                setWidgetSettings({
                  clock: { customMotto: event.target.value.slice(0, MAX_CLOCK_CUSTOM_MOTTO_LENGTH) },
                })
              }
              className={inputClass}
            />
          </SettingsBlock>
        )}
      </SettingsSection>

      <SettingsSection title="世界时钟" testId="settings-section-world-clock">
        <WorldClockSettingsCard />
      </SettingsSection>

      <SettingsSection title="天气" testId="settings-section-weather">
        <CitySearch />
      </SettingsSection>

      <SettingsSection title="日历" testId="settings-section-calendar">
        <SettingsBlock label="每周起始日">
          <SegmentedControl
            value={calendar.weekStartsOn}
            options={CALENDAR_WEEK_START_OPTIONS}
            onChange={(value) => setWidgetSettings({ calendar: { weekStartsOn: value } })}
            testIdPrefix="calendar-week-start"
            ariaLabel="每周起始日"
          />
        </SettingsBlock>

        <SettingsRow
          label="显示农历与节气"
          htmlFor="calendar-show-lunar"
          control={
            <Switch
              id="calendar-show-lunar"
              testId="calendar-show-lunar-switch"
              checked={calendar.showLunar}
              onChange={(showLunar) => setWidgetSettings({ calendar: { showLunar } })}
            />
          }
        />

        <SettingsRow
          label="显示节假日角标"
          htmlFor="calendar-show-holidays"
          control={
            <Switch
              id="calendar-show-holidays"
              testId="calendar-show-holidays-switch"
              checked={calendar.showHolidays}
              onChange={(showHolidays) => setWidgetSettings({ calendar: { showHolidays } })}
            />
          }
        />
      </SettingsSection>

      <SettingsSection title="专注计时" testId="settings-section-pomodoro">
        <SettingsBlock label="专注时长">
          <SegmentedControl
            value={String(pomodoro.focusMinutes)}
            options={FOCUS_DURATION_OPTIONS}
            onChange={(value) => setWidgetSettings({ pomodoro: { focusMinutes: Number(value) } })}
            testIdPrefix="pomodoro-focus-minutes"
            ariaLabel="专注时长"
          />
        </SettingsBlock>

        <SettingsBlock label="短休时长">
          <SegmentedControl
            value={String(pomodoro.shortBreakMinutes)}
            options={SHORT_BREAK_OPTIONS}
            onChange={(value) =>
              setWidgetSettings({ pomodoro: { shortBreakMinutes: Number(value) } })
            }
            testIdPrefix="pomodoro-short-break-minutes"
            ariaLabel="短休时长"
          />
        </SettingsBlock>

        <SettingsBlock label="长休时长">
          <SegmentedControl
            value={String(pomodoro.longBreakMinutes)}
            options={LONG_BREAK_OPTIONS}
            onChange={(value) =>
              setWidgetSettings({ pomodoro: { longBreakMinutes: Number(value) } })
            }
            testIdPrefix="pomodoro-long-break-minutes"
            ariaLabel="长休时长"
          />
        </SettingsBlock>

        <SettingsRow
          label="极简计时显示"
          htmlFor="pomodoro-calm-mode"
          control={
            <Switch
              id="pomodoro-calm-mode"
              checked={pomodoro.calmMode}
              onChange={(calmMode) => setWidgetSettings({ pomodoro: { calmMode } })}
            />
          }
        />

        <SettingsRow
          label="阶段结束提示音"
          htmlFor="pomodoro-sound-enabled"
          control={
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="settings-pomodoro-chime-preview"
                onClick={() => {
                  unlockPomodoroAudio();
                  playPomodoroChime('focus', pomodoro.audioVolume);
                }}
                className={smallButtonClass}
              >
                <Volume2 size={14} />
                <span>试听</span>
              </button>
              <Switch
                id="pomodoro-sound-enabled"
                testId="pomodoro-sound-enabled"
                checked={pomodoro.soundEnabled}
                onChange={(soundEnabled) => {
                  if (soundEnabled) unlockPomodoroAudio();
                  setWidgetSettings({ pomodoro: { soundEnabled } });
                }}
              />
            </div>
          }
        />

        <SettingsBlock label="专注白噪音">
          <SegmentedControl
            value={pomodoro.ambientSound}
            options={AMBIENT_SOUND_OPTIONS}
            onChange={(ambientSound) => {
              if (ambientSound !== 'off') unlockPomodoroAudio();
              setWidgetSettings({ pomodoro: { ambientSound } });
            }}
            testIdPrefix="pomodoro-ambient"
            ariaLabel="专注白噪音"
          />
        </SettingsBlock>

        <SettingsBlock
          label="音量"
          htmlFor="pomodoro-audio-volume"
          labelRight={`${pomodoro.audioVolume}%`}
        >
          <input
            id="pomodoro-audio-volume"
            data-testid="pomodoro-audio-volume"
            type="range"
            min={0}
            max={100}
            step={5}
            value={pomodoro.audioVolume}
            onChange={(event) =>
              setWidgetSettings({ pomodoro: { audioVolume: Number(event.target.value) } })
            }
            className="w-full accent-[var(--accent)]"
          />
        </SettingsBlock>
      </SettingsSection>

      <SettingsSection title="画布专注" testId="settings-section-focus-glance">
        <SettingsRow
          label="画布专注条"
          htmlFor="widgets-show-focus-glance"
          control={
            <Switch
              id="widgets-show-focus-glance"
              testId="widgets-show-focus-glance-switch"
              checked={showFocusGlance}
              onChange={(checked) => setWidgetSettings({ showFocusGlance: checked })}
            />
          }
        />
        <HintText testId="widgets-focus-glance-hint">
          开启后在左上角显示今日专注与未完成待办，为空时可一键新建。
        </HintText>
      </SettingsSection>
    </div>
  );
}
