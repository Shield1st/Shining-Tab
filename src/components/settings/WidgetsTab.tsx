import { useEffect, useRef, useState } from 'react';
import { Check, MapPin } from 'lucide-react';
import { useLayoutStore } from '../../store/layoutStore';
import { FetchAbortError, fetchWithTimeout, readBoundedJson } from '../../utils/fetchResilience';
import { HintText } from './ui/HintText';
import { SegmentedControl } from './ui/SegmentedControl';
import { SettingsBlock } from './ui/SettingsBlock';
import { SettingsCard } from './ui/SettingsCard';
import { SettingsRow } from './ui/SettingsRow';
import { SettingsSection } from './ui/SettingsSection';
import { Switch } from './ui/Switch';
import { inputClass } from './ui/styles';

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
        hint={loading ? '搜索中…' : undefined}
        footer={
          <>
            {failed && <HintText tone="warning">搜索失败，请重试</HintText>}
            {results.length > 0 && (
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
            )}
          </>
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

/** DESIGN §10.6: clock switches, weather city, and focus timer settings. */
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
