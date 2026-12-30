/**
 * Persisted-state migrations for `shining-layout-storage`.
 * CORE MODULE (docs/redesign/DESIGN.md §8.4, §9): a bug here loses user data. omp must not modify.
 */
import { DEFAULT_COLOR_PRESET_ID, LEGACY_PRESET_MAP } from '../wallpaper/colorPresets';
import { repairPages, type PlacedItem } from '../layout/placement';
import type { RotationMode, WallpaperSourceId } from '../wallpaper/types';
import {
  DEFAULT_CUSTOM_SEARCH_TEMPLATE,
  isSearchEngineId,
  isValidCustomSearchTemplate,
  isValidSearchKeyword,
  normalizeSearchKeyword,
  type CustomSearchEngine,
  type SearchEngineId,
} from '../utils/searchEngine';
import { isValidTimeZone } from '../widgets/clock/clockText';
import { isRecord } from '../utils/record';
import { sanitizeHttpUrl, sanitizeRasterIconDataUrl } from '../utils/safeUrl';
import { DEFAULT_HABIT_ICON, pruneOldCheckIns } from '../widgets/habit/habitUtils';
import {
  MAX_SHORTCUT_LAUNCH_HISTORY,
  pruneAndCapLaunchHistory,
  type ShortcutLaunchHistory,
  type ShortcutLaunchRecord,
} from '../utils/shortcutFrecency';

export type { CustomSearchEngine, ShortcutLaunchHistory, ShortcutLaunchRecord };
export { MAX_SHORTCUT_LAUNCH_HISTORY };

export const PERSIST_VERSION = 6;
/** v5 widened the grid from 12 to 16 columns; older layouts are shifted right to stay centred. */
export const V5_COLUMN_SHIFT = 2;

export type WallhavenTopicId = 'landscape' | 'nature' | 'city' | 'space' | 'minimal' | 'photography' | 'custom';

export const WALLHAVEN_TOPICS: { id: WallhavenTopicId; name: string; query: string }[] = [
  { id: 'landscape', name: '风景', query: 'landscape' },
  { id: 'nature', name: '自然', query: 'nature' },
  { id: 'city', name: '城市', query: 'city' },
  { id: 'space', name: '星空', query: 'space' },
  { id: 'minimal', name: '极简', query: 'minimalism' },
  { id: 'photography', name: '摄影', query: 'photography' },
  { id: 'custom', name: '自定义', query: '' },
];

export type UnsplashOrder = 'popular' | 'latest';
export type WallhavenRange = '1w' | '1M' | '1y';

/** Unsplash official topics (slug → name), DESIGN §12.1. 'custom' = keyword search. */
export const UNSPLASH_TOPICS: { id: string; name: string }[] = [
  { id: 'wallpapers', name: '壁纸' },
  { id: 'nature', name: '自然' },
  { id: 'travel', name: '旅行' },
  { id: 'architecture-interior', name: '建筑' },
  { id: 'textures-patterns', name: '纹理' },
  { id: 'film', name: '胶片' },
  { id: '3d-renders', name: '3D' },
  { id: 'street-photography', name: '街拍' },
  { id: 'custom', name: '自定义' },
];

/** Bing markets, DESIGN §13.2. */
export const BING_MARKETS: { id: string; name: string }[] = [
  { id: 'zh-CN', name: '中国' },
  { id: 'en-US', name: '美国' },
  { id: 'en-GB', name: '英国' },
  { id: 'ja-JP', name: '日本' },
  { id: 'de-DE', name: '德国' },
  { id: 'fr-FR', name: '法国' },
  { id: 'en-AU', name: '澳大利亚' },
];

export interface WallpaperSettings {
  source: WallpaperSourceId;
  rotation: RotationMode;
  /** "固定这张": auto rotation suspended (DESIGN §12.2). */
  paused: boolean;
  bingMarket: string;
  unsplashKey: string;
  unsplashTopic: string;
  unsplashCustom: string;
  unsplashOrder: UnsplashOrder;
  wallhavenTopic: WallhavenTopicId;
  wallhavenCustom: string;
  wallhavenRange: WallhavenRange;
  colorId: string;
  /** '' = not using a custom color */
  customColor: string;
  /** 0–60 (%) */
  dim: number;
  /** 0–20 (px) */
  blur: number;
}

export type LabelStyle = 'auto' | 'light' | 'dark' | 'pill';
export type IconSize = 'sm' | 'md' | 'lg';
export type PageSwitcherPosition = 'bottom' | 'top';
export type ThemePresetId = 'aurora' | 'crystal' | 'jade' | 'warm-paper' | 'custom';
export type CuratedThemePresetId = Exclude<ThemePresetId, 'custom'>;
export type WidgetRadiusId = 'sharp' | 'rounded' | 'pill';
export type AccentColorId = 'indigo' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet';
export type ClockFontStyle = 'sans' | 'serif' | 'mono' | 'rounded';
export type ClockFontWeight = 'thin' | 'regular' | 'bold';

export const WORKSPACE_ICON_IDS = [
  'home',
  'briefcase',
  'code',
  'book',
  'compass',
  'sparkles',
  'terminal',
  'music',
  'gamepad',
  'bookmark',
  'coffee',
  'layers',
  'globe',
  'palette',
] as const;

export type WorkspaceIconId = (typeof WORKSPACE_ICON_IDS)[number];

export type PageIcon =
  | { type: 'lucide'; name: WorkspaceIconId }
  | { type: 'emoji'; value: string };

export interface PageMeta {
  name: string;
  icon?: PageIcon;
}

export const MAX_PAGE_NAME_LENGTH = 16;

export interface AppearanceSettings {
  labelStyle: LabelStyle;
  showLabels: boolean;
  iconSize: IconSize;
  pageSwitcherPosition: PageSwitcherPosition;
  themePreset: ThemePresetId;
  basePreset: CuratedThemePresetId;
  glassBlur: number;
  glassOpacity: number;
  widgetRadius: WidgetRadiusId;
  accentColor: AccentColorId;
}

export interface GeneralConfig {
  searchEngine: SearchEngineId;
  activeCustomEngineId: string | null;
  customSearchEngines: CustomSearchEngine[];
  openInNewTab: boolean;
}

export interface WeatherCity {
  name: string;
  latitude: number;
  longitude: number;
  admin?: string;
  country?: string;
}

export type PomodoroAmbientSound = 'off' | 'white' | 'rain' | 'warm';

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  calmMode: boolean;
  soundEnabled: boolean;
  ambientSound: PomodoroAmbientSound;
  audioVolume: number;
}

export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';
export type PomodoroStatus = 'idle' | 'running' | 'paused';

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
}

export interface PomodoroHistoryEntry {
  count: number;
  minutes: number;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  status: PomodoroStatus;
  remainingMs: number;
  endAt: number | null;
  focusLabel: string;
  completedToday: number;
  completedDate: string;
  cycleCount: number;
  history: Record<string, PomodoroHistoryEntry>;
}

export interface HabitItem {
  id: string;
  name: string;
  icon: string;
  checkIns: string[];
  createdAt: number;
}

export type NoteTint = 'default' | 'amber' | 'mint' | 'sky' | 'rose';

export const NOTE_TINTS: readonly NoteTint[] = ['default', 'amber', 'mint', 'sky', 'rose'];
export const DEFAULT_NOTE_ID = 'default';
export const DEFAULT_NOTE_TITLE = '快速便签';
export const MAX_NOTE_TITLE_LENGTH = 40;

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  tint: NoteTint;
  updatedAt: number;
}

export const createDefaultNoteItem = (content = '', updatedAt = 0): NoteItem => ({
  id: DEFAULT_NOTE_ID,
  title: DEFAULT_NOTE_TITLE,
  content,
  tint: 'default',
  updatedAt,
});

export interface ProductivityState {
  dailyFocus: string;
  dailyFocusCompleted: boolean;
  todos: TodoItem[];
  habits: HabitItem[];
  notes: string;
  noteItems: NoteItem[];
  activeNoteId: string;
  pomodoro: PomodoroState;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  calmMode: true,
  soundEnabled: true,
  ambientSound: 'off',
  audioVolume: 50,
};

export const DEFAULT_PRODUCTIVITY_STATE: ProductivityState = {
  dailyFocus: '',
  dailyFocusCompleted: false,
  todos: [],
  habits: [],
  notes: '',
  noteItems: [createDefaultNoteItem('')],
  activeNoteId: DEFAULT_NOTE_ID,
  pomodoro: {
    phase: 'focus',
    status: 'idle',
    remainingMs: DEFAULT_POMODORO_SETTINGS.focusMinutes * 60_000,
    endAt: null,
    focusLabel: '',
    completedToday: 0,
    completedDate: '',
    cycleCount: 0,
    history: {},
  },
};

export type CalendarWeekStart = 'monday' | 'sunday';

export interface CalendarSettings {
  weekStartsOn: CalendarWeekStart;
  showLunar: boolean;
  showHolidays: boolean;
}

export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = {
  weekStartsOn: 'monday',
  showLunar: true,
  showHolidays: true,
};

export type CountdownEventMode = 'countdown' | 'anniversary';

export interface CountdownEvent {
  id: string;
  title: string;
  targetDate: string;
  mode: CountdownEventMode;
  repeatYearly: boolean;
  emoji: string;
  accentColor: AccentColorId;
  createdAt: string;
}

export const MAX_COUNTDOWN_EVENTS = 12;

export interface WorldClockCity {
  id: string;
  name: string;
  timeZone: string;
}

export interface WorldClockSettings {
  cities: WorldClockCity[];
}

export const MAX_WORLD_CLOCK_CITIES = 4;

export const DEFAULT_WORLD_CLOCK_CITIES: readonly WorldClockCity[] = [
  { id: 'asia-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
  { id: 'europe-london', name: '伦敦', timeZone: 'Europe/London' },
  { id: 'america-new-york', name: '纽约', timeZone: 'America/New_York' },
];

export const DEFAULT_WORLD_CLOCK_SETTINGS: WorldClockSettings = {
  cities: DEFAULT_WORLD_CLOCK_CITIES.map((city) => ({ ...city })),
};

export const MAX_CLOCK_GREETING_NAME_LENGTH = 24;
export const MAX_CLOCK_CUSTOM_MOTTO_LENGTH = 80;

export interface WidgetSettings {
  clock: {
    hour24: boolean;
    showSeconds: boolean;
    showLunar: boolean;
    showGreeting: boolean;
    greetingName: string;
    showQuote: boolean;
    customMotto: string;
    fontStyle: ClockFontStyle;
    fontWeight: ClockFontWeight;
  };
  worldClock: WorldClockSettings;
  /**
   * v5: automatic geolocation removed (unreliable in the user's network, 2026-11-17) —
   * `locationMode` is always 'city'; no city → the widget asks the user to set one.
   * The weather widget has a single minimal style (text on the wallpaper like the clock); the
   * gradient-card style was removed at the user's request (2026-11-17).
   */
  weather: { locationMode: 'city'; city: WeatherCity | null };
  search: { suggest: boolean };
  calendar: CalendarSettings;
  pomodoro: PomodoroSettings;
  showFocusGlance: boolean;
}

export const DEFAULT_WIDGET_SETTINGS: WidgetSettings = {
  clock: {
    hour24: true,
    showSeconds: false,
    showLunar: true,
    showGreeting: false,
    greetingName: '',
    showQuote: false,
    customMotto: '',
    fontStyle: 'sans',
    fontWeight: 'thin',
  },
  worldClock: {
    cities: DEFAULT_WORLD_CLOCK_CITIES.map((city) => ({ ...city })),
  },
  weather: { locationMode: 'city', city: null },
  search: { suggest: true },
  calendar: { ...DEFAULT_CALENDAR_SETTINGS },
  pomodoro: { ...DEFAULT_POMODORO_SETTINGS },
  showFocusGlance: false,
};

/** Default footprint per widget type (grid cells). */
export const DEFAULT_ITEM_SIZES: Record<string, { w: number; h: number }> = {
  clock: { w: 2, h: 2 },
  'world-clock': { w: 2, h: 2 },
  weather: { w: 2, h: 2 },
  search: { w: 8, h: 1 },
  calendar: { w: 2, h: 2 },
  countdown: { w: 2, h: 2 },
  'time-progress': { w: 2, h: 2 },
  todo: { w: 2, h: 2 },
  note: { w: 2, h: 2 },
  pomodoro: { w: 2, h: 2 },
  habit: { w: 2, h: 2 },
  shortcut: { w: 1, h: 1 },
  folder: { w: 1, h: 1 },
};

export const DEFAULT_WALLPAPER_SETTINGS: WallpaperSettings = {
  source: 'bing',
  rotation: 'session',
  paused: false,
  bingMarket: 'zh-CN',
  unsplashKey: '',
  unsplashTopic: 'wallpapers',
  unsplashCustom: '',
  unsplashOrder: 'popular',
  wallhavenTopic: 'landscape',
  wallhavenCustom: '',
  wallhavenRange: '1M',
  colorId: DEFAULT_COLOR_PRESET_ID,
  customColor: '',
  dim: 15,
  blur: 0,
};

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  labelStyle: 'auto',
  showLabels: true,
  iconSize: 'md',
  pageSwitcherPosition: 'bottom',
  themePreset: 'aurora',
  basePreset: 'aurora',
  glassBlur: 24,
  glassOpacity: 100,
  widgetRadius: 'pill',
  accentColor: 'indigo',
};

export const DEFAULT_GENERAL_CONFIG: GeneralConfig = {
  searchEngine: 'google',
  activeCustomEngineId: null,
  customSearchEngines: [],
  openInNewTab: true,
};

/** Resolves the Wallhaven search keyword for the settings (custom keyword falls back to landscape). */
export const resolveWallhavenQuery = (settings: Pick<WallpaperSettings, 'wallhavenTopic' | 'wallhavenCustom'>) => {
  if (settings.wallhavenTopic === 'custom') return settings.wallhavenCustom.trim() || 'landscape';
  return WALLHAVEN_TOPICS.find((topic) => topic.id === settings.wallhavenTopic)?.query ?? 'landscape';
};

/**
 * Provider query string for the engine (DESIGN §12.4, §13.5). Pipes in keywords are replaced by spaces.
 * - bing: '<market>'
 * - unsplash: 'topic:<slug>|<order>' or 'search:<keyword>' (custom topic; empty keyword → wallpapers topic)
 * - wallhaven: '<keyword>|<range>'
 * - other sources: ''
 */
export const resolveEngineQuery = (settings: WallpaperSettings): string => {
  const clean = (value: string) => value.replace(/\|/g, ' ').trim();
  switch (settings.source) {
    case 'bing':
      return settings.bingMarket;
    case 'unsplash': {
      if (settings.unsplashTopic === 'custom' && clean(settings.unsplashCustom)) {
        return `search:${clean(settings.unsplashCustom)}`;
      }
      const topic = settings.unsplashTopic === 'custom' ? 'wallpapers' : settings.unsplashTopic;
      return `topic:${topic}|${settings.unsplashOrder}`;
    }
    case 'wallhaven':
      return `${clean(resolveWallhavenQuery(settings))}|${settings.wallhavenRange}`;
    default:
      return '';
  }
};

// ---------------------------------------------------------------------------

type Rec = Record<string, unknown>;

const VALID_ITEM_TYPES = new Set([
  'clock',
  'world-clock',
  'weather',
  'search',
  'calendar',
  'countdown',
  'time-progress',
  'todo',
  'note',
  'pomodoro',
  'habit',
  'shortcut',
  'folder',
]);

const VALID_SHORTCUT_ICON_MODES = new Set(['auto', 'letter', 'text', 'emoji', 'manual']);

const isPositiveFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

const sanitizeShortcutFields = (raw: Rec): Rec => {
  const sanitized: Rec = {};
  if (typeof raw.title === 'string') sanitized.title = raw.title;
  if (typeof raw.url === 'string') {
    const safeUrl = sanitizeHttpUrl(raw.url);
    if (safeUrl) sanitized.url = safeUrl;
  }
  if (typeof raw.iconUrl === 'string') {
    const safeIconUrl = sanitizeHttpUrl(raw.iconUrl);
    if (safeIconUrl) sanitized.iconUrl = safeIconUrl;
  }
  if (typeof raw.base64Icon === 'string') {
    const safeBase64 = sanitizeRasterIconDataUrl(raw.base64Icon);
    if (safeBase64) sanitized.base64Icon = safeBase64;
  }
  if (typeof raw.iconMode === 'string' && VALID_SHORTCUT_ICON_MODES.has(raw.iconMode)) {
    sanitized.iconMode = raw.iconMode;
  }
  if (typeof raw.iconText === 'string') sanitized.iconText = raw.iconText;
  if (typeof raw.iconBgColor === 'string') sanitized.iconBgColor = raw.iconBgColor;
  if (typeof raw.iconEmoji === 'string') sanitized.iconEmoji = raw.iconEmoji;
  return sanitized;
};

const sanitizeFolderItem = (raw: unknown): Rec | null => {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) return null;
  return {
    id: raw.id,
    ...sanitizeShortcutFields(raw),
  };
};

const sanitizeItemData = (type: string, rawData: unknown): Rec | undefined => {
  if (type === 'countdown') {
    const record = isRecord(rawData) ? rawData : {};
    return {
      variant: pick(record.variant, COUNTDOWN_VARIANTS, 'default'),
      countdownEvents: sanitizeCountdownEvents(record.countdownEvents),
    };
  }

  if (!isRecord(rawData)) return undefined;

  if (type === 'shortcut') {
    const sanitized = sanitizeShortcutFields(rawData);
    return Object.keys(sanitized).length > 0 ? sanitized : undefined;
  }

  if (type === 'folder') {
    const sanitized: Rec = {};
    if (typeof rawData.title === 'string') sanitized.title = rawData.title;
    if (Array.isArray(rawData.items)) {
      const items: Rec[] = [];
      for (const child of rawData.items) {
        const sanitizedChild = sanitizeFolderItem(child);
        if (sanitizedChild) items.push(sanitizedChild);
      }
      sanitized.items = items;
    }
    return Object.keys(sanitized).length > 0 ? sanitized : undefined;
  }

  if (type === 'note') {
    const sanitized: Rec = {};
    if (typeof rawData.variant === 'string') sanitized.variant = rawData.variant;
    if (typeof rawData.noteId === 'string' && rawData.noteId.trim().length > 0) {
      sanitized.noteId = rawData.noteId.trim();
    }
    return Object.keys(sanitized).length > 0 ? sanitized : undefined;
  }

  if (typeof rawData.variant === 'string') {
    return { variant: rawData.variant };
  }

  return undefined;
};

const ROTATIONS: RotationMode[] = ['tab', 'session', 'hourly', 'daily', 'manual'];
const SOURCES: WallpaperSourceId[] = ['bing', 'unsplash', 'wallhaven', 'favorites', 'local', 'color'];
const LABEL_STYLES: LabelStyle[] = ['auto', 'light', 'dark', 'pill'];
const ICON_SIZES: IconSize[] = ['sm', 'md', 'lg'];
export const PAGE_SWITCHER_POSITIONS: readonly PageSwitcherPosition[] = ['bottom', 'top'];
const THEME_PRESETS: ThemePresetId[] = ['aurora', 'crystal', 'jade', 'warm-paper', 'custom'];
const CURATED_THEME_PRESETS: CuratedThemePresetId[] = ['aurora', 'crystal', 'jade', 'warm-paper'];
const WIDGET_RADII: WidgetRadiusId[] = ['sharp', 'rounded', 'pill'];
const ACCENT_COLORS: AccentColorId[] = ['indigo', 'sky', 'emerald', 'amber', 'rose', 'violet'];
const CLOCK_FONT_STYLES: readonly ClockFontStyle[] = ['sans', 'serif', 'mono', 'rounded'];
const CLOCK_FONT_WEIGHTS: readonly ClockFontWeight[] = ['thin', 'regular', 'bold'];

const clampNumber = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

const createUniqueLegacyEngine = (
  template: string,
  existing: readonly CustomSearchEngine[],
): CustomSearchEngine => {
  const usedIds = new Set(existing.map((entry) => entry.id));
  const usedKeywords = new Set(existing.map((entry) => normalizeSearchKeyword(entry.keyword)));

  let id = 'legacy-custom';
  let idSuffix = 1;
  while (usedIds.has(id)) {
    id = `legacy-custom-${idSuffix}`;
    idSuffix += 1;
  }

  let keyword = 'custom';
  let kwSuffix = 1;
  while (usedKeywords.has(keyword)) {
    keyword = `custom${kwSuffix}`;
    kwSuffix += 1;
  }

  return {
    id,
    name: '自定义引擎',
    keyword,
    template,
  };
};

const sanitizeCustomSearchEngines = (raw: unknown): CustomSearchEngine[] => {
  if (!Array.isArray(raw)) return [];

  const engines: CustomSearchEngine[] = [];
  const seenIds = new Set<string>();
  const seenKeywords = new Set<string>();

  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const keyword = typeof entry.keyword === 'string' ? normalizeSearchKeyword(entry.keyword) : '';
    const template = typeof entry.template === 'string' ? entry.template.trim() : '';

    if (!id || !name || !isValidSearchKeyword(keyword) || !isValidCustomSearchTemplate(template)) {
      continue;
    }
    if (seenIds.has(id) || seenKeywords.has(keyword)) continue;

    seenIds.add(id);
    seenKeywords.add(keyword);
    engines.push({ id, name, keyword, template });
  }

  return engines;
};

export const migrateGeneral = (raw: unknown): GeneralConfig => {
  const general = isRecord(raw) ? raw : {};
  const rawEngine: SearchEngineId =
    typeof general.searchEngine === 'string' && isSearchEngineId(general.searchEngine)
      ? general.searchEngine
      : DEFAULT_GENERAL_CONFIG.searchEngine;
  const legacyTemplate =
    typeof general.customSearchTemplate === 'string' ? general.customSearchTemplate.trim() : '';
  const hasExplicitEnginesArray = Array.isArray(general.customSearchEngines);
  const customSearchEngines = sanitizeCustomSearchEngines(general.customSearchEngines);

  const rawActiveId =
    typeof general.activeCustomEngineId === 'string' ? general.activeCustomEngineId.trim() : '';
  let activeCustomEngineId: string | null =
    rawActiveId && customSearchEngines.some((entry) => entry.id === rawActiveId)
      ? rawActiveId
      : null;

  // Migrate legacy v5 `customSearchTemplate` into `customSearchEngines[]` without data loss.
  const shouldMigrateLegacyTemplate =
    isValidCustomSearchTemplate(legacyTemplate) &&
    ((!hasExplicitEnginesArray &&
      (rawEngine === 'custom' || legacyTemplate !== DEFAULT_CUSTOM_SEARCH_TEMPLATE)) ||
      (rawEngine === 'custom' && activeCustomEngineId === null));

  let migratedLegacyId: string | null = null;
  if (shouldMigrateLegacyTemplate) {
    const existingMatch = customSearchEngines.find((entry) => entry.template === legacyTemplate);
    if (existingMatch) {
      migratedLegacyId = existingMatch.id;
    } else {
      const migratedEntry = createUniqueLegacyEngine(legacyTemplate, customSearchEngines);
      customSearchEngines.push(migratedEntry);
      migratedLegacyId = migratedEntry.id;
    }
  }

  let searchEngine: SearchEngineId = rawEngine;
  if (searchEngine === 'custom') {
    if (activeCustomEngineId === null) {
      activeCustomEngineId = migratedLegacyId ?? customSearchEngines[0]?.id ?? null;
    }
    if (activeCustomEngineId === null) {
      searchEngine = DEFAULT_GENERAL_CONFIG.searchEngine;
    }
  } else {
    activeCustomEngineId = null;
  }

  return {
    searchEngine,
    activeCustomEngineId,
    customSearchEngines,
    openInNewTab:
      typeof general.openInNewTab === 'boolean'
        ? general.openInNewTab
        : DEFAULT_GENERAL_CONFIG.openInNewTab,
  };
};

/** v3 `wallpaper` ({mode, presetId, ...}) or partial v4 object → complete v4 settings. */
export const migrateWallpaper = (raw: unknown): WallpaperSettings => {
  const wallpaper = isRecord(raw) ? raw : {};

  if (typeof wallpaper.mode === 'string' && wallpaper.source === undefined) {
    const base = { ...DEFAULT_WALLPAPER_SETTINGS };
    switch (wallpaper.mode) {
      case 'bing':
        return { ...base, source: 'bing' };
      case 'unsplash':
        return { ...base, source: 'wallhaven', wallhavenTopic: 'landscape' };
      case 'local':
        return { ...base, source: 'local' };
      case 'preset':
        return {
          ...base,
          source: 'color',
          colorId: LEGACY_PRESET_MAP[String(wallpaper.presetId)] ?? DEFAULT_COLOR_PRESET_ID,
        };
      default:
        return base;
    }
  }

  const str = (value: unknown, fallback: string) => (typeof value === 'string' ? value : fallback);
  return {
    source: pick(wallpaper.source, SOURCES, DEFAULT_WALLPAPER_SETTINGS.source),
    rotation: pick(wallpaper.rotation, ROTATIONS, DEFAULT_WALLPAPER_SETTINGS.rotation),
    paused: typeof wallpaper.paused === 'boolean' ? wallpaper.paused : false,
    bingMarket: pick(
      wallpaper.bingMarket,
      BING_MARKETS.map((market) => market.id),
      DEFAULT_WALLPAPER_SETTINGS.bingMarket,
    ),
    unsplashKey: str(wallpaper.unsplashKey, '').trim(),
    unsplashTopic: pick(
      wallpaper.unsplashTopic,
      UNSPLASH_TOPICS.map((topic) => topic.id),
      DEFAULT_WALLPAPER_SETTINGS.unsplashTopic,
    ),
    unsplashCustom: str(wallpaper.unsplashCustom, ''),
    unsplashOrder: pick(wallpaper.unsplashOrder, ['popular', 'latest'] as const, 'popular'),
    wallhavenRange: pick(wallpaper.wallhavenRange, ['1w', '1M', '1y'] as const, '1M'),
    wallhavenTopic: pick(
      wallpaper.wallhavenTopic,
      WALLHAVEN_TOPICS.map((topic) => topic.id),
      DEFAULT_WALLPAPER_SETTINGS.wallhavenTopic,
    ),
    wallhavenCustom: typeof wallpaper.wallhavenCustom === 'string' ? wallpaper.wallhavenCustom : '',
    colorId: typeof wallpaper.colorId === 'string' ? wallpaper.colorId : DEFAULT_COLOR_PRESET_ID,
    customColor:
      typeof wallpaper.customColor === 'string' && /^#[0-9a-f]{6}$/i.test(wallpaper.customColor)
        ? wallpaper.customColor
        : '',
    dim: clampNumber(wallpaper.dim, 0, 60, DEFAULT_WALLPAPER_SETTINGS.dim),
    blur: clampNumber(wallpaper.blur, 0, 20, DEFAULT_WALLPAPER_SETTINGS.blur),
  };
};

export const migrateAppearance = (raw: unknown): AppearanceSettings => {
  const appearance = isRecord(raw) ? raw : {};
  const themePreset = pick(appearance.themePreset, THEME_PRESETS, DEFAULT_APPEARANCE.themePreset);
  const basePreset: CuratedThemePresetId =
    themePreset !== 'custom'
      ? themePreset
      : pick(appearance.basePreset, CURATED_THEME_PRESETS, DEFAULT_APPEARANCE.basePreset);
  return {
    labelStyle: pick(appearance.labelStyle, LABEL_STYLES, DEFAULT_APPEARANCE.labelStyle),
    showLabels: typeof appearance.showLabels === 'boolean' ? appearance.showLabels : DEFAULT_APPEARANCE.showLabels,
    iconSize: pick(appearance.iconSize, ICON_SIZES, DEFAULT_APPEARANCE.iconSize),
    pageSwitcherPosition: pick(
      appearance.pageSwitcherPosition,
      PAGE_SWITCHER_POSITIONS,
      DEFAULT_APPEARANCE.pageSwitcherPosition,
    ),
    themePreset,
    basePreset,
    glassBlur: clampNumber(appearance.glassBlur, 0, 32, DEFAULT_APPEARANCE.glassBlur),
    glassOpacity: clampNumber(appearance.glassOpacity, 20, 150, DEFAULT_APPEARANCE.glassOpacity),
    widgetRadius: pick(appearance.widgetRadius, WIDGET_RADII, DEFAULT_APPEARANCE.widgetRadius),
    accentColor: pick(appearance.accentColor, ACCENT_COLORS, DEFAULT_APPEARANCE.accentColor),
  };
};

export const sanitizePageName = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  return Array.from(raw.trim()).slice(0, MAX_PAGE_NAME_LENGTH).join('');
};

export const sanitizePageIcon = (raw: unknown): PageIcon | undefined => {
  if (!isRecord(raw)) return undefined;
  if (raw.type === 'lucide') {
    if (
      typeof raw.name === 'string' &&
      (WORKSPACE_ICON_IDS as readonly string[]).includes(raw.name)
    ) {
      return { type: 'lucide', name: raw.name as WorkspaceIconId };
    }
    return undefined;
  }
  if (raw.type === 'emoji') {
    if (typeof raw.value !== 'string') return undefined;
    const trimmed = raw.value.trim();
    if (!trimmed) return undefined;
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'grapheme' });
      const first = segmenter.segment(trimmed)[Symbol.iterator]().next().value;
      const grapheme = first?.segment?.trim();
      if (grapheme && grapheme.length <= 16) {
        return { type: 'emoji', value: grapheme };
      }
      return undefined;
    }
    const fallback = Array.from(trimmed).slice(0, 4).join('').trim();
    return fallback ? { type: 'emoji', value: fallback } : undefined;
  }
  return undefined;
};

export const normalizePageMeta = (raw: unknown, pageCount: number): PageMeta[] => {
  const count = Math.max(0, Math.floor(Number.isFinite(pageCount) ? pageCount : 0));
  const list = Array.isArray(raw) ? raw : [];
  const result: PageMeta[] = [];

  for (let index = 0; index < count; index += 1) {
    const entry = list[index];
    if (!isRecord(entry)) {
      result.push({ name: '' });
      continue;
    }
    const name = sanitizePageName(entry.name);
    const icon = sanitizePageIcon(entry.icon);
    result.push(icon ? { name, icon } : { name });
  }

  return result;
};

const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

const CALENDAR_WEEK_STARTS: readonly CalendarWeekStart[] = ['monday', 'sunday'];

const migrateWorldClockCities = (rawWorldClock: unknown): WorldClockCity[] => {
  if (!isRecord(rawWorldClock) || !Array.isArray(rawWorldClock.cities)) {
    return DEFAULT_WORLD_CLOCK_CITIES.map((city) => ({ ...city }));
  }

  const cities: WorldClockCity[] = [];
  const seen = new Set<string>();

  for (const entry of rawWorldClock.cities) {
    if (!isRecord(entry)) continue;
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const timeZone = typeof entry.timeZone === 'string' ? entry.timeZone.trim() : '';
    if (!name || !timeZone || !isValidTimeZone(timeZone)) continue;

    const id =
      typeof entry.id === 'string' && entry.id.trim().length > 0
        ? entry.id.trim()
        : `${timeZone.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${name}`;
    const dedupeKey = `${timeZone}|${name}`;
    if (seen.has(dedupeKey) || seen.has(id)) continue;
    seen.add(dedupeKey);
    seen.add(id);

    cities.push({ id, name, timeZone });
    if (cities.length >= MAX_WORLD_CLOCK_CITIES) break;
  }

  return cities;
};

const sanitizeClockText = (value: unknown, maxLength: number): string => {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLength);
};

export const migrateWidgets = (raw: unknown): WidgetSettings => {
  const widgets = isRecord(raw) ? raw : {};
  const clock = isRecord(widgets.clock) ? widgets.clock : {};
  const weather = isRecord(widgets.weather) ? widgets.weather : {};
  const search = isRecord(widgets.search) ? widgets.search : {};
  const calendar = isRecord(widgets.calendar) ? widgets.calendar : {};
  const pomodoro = isRecord(widgets.pomodoro) ? widgets.pomodoro : {};
  const city = isRecord(weather.city) ? weather.city : null;
  const validCity =
    city &&
    typeof city.name === 'string' &&
    typeof city.latitude === 'number' &&
    Number.isFinite(city.latitude) &&
    typeof city.longitude === 'number' &&
    Number.isFinite(city.longitude)
      ? {
          name: city.name,
          latitude: city.latitude,
          longitude: city.longitude,
          admin: typeof city.admin === 'string' ? city.admin : undefined,
          country: typeof city.country === 'string' ? city.country : undefined,
        }
      : null;
  return {
    clock: {
      hour24: bool(clock.hour24, DEFAULT_WIDGET_SETTINGS.clock.hour24),
      showSeconds: bool(clock.showSeconds, DEFAULT_WIDGET_SETTINGS.clock.showSeconds),
      showLunar: bool(clock.showLunar, DEFAULT_WIDGET_SETTINGS.clock.showLunar),
      showGreeting: bool(clock.showGreeting, DEFAULT_WIDGET_SETTINGS.clock.showGreeting),
      greetingName: sanitizeClockText(clock.greetingName, MAX_CLOCK_GREETING_NAME_LENGTH),
      showQuote: bool(clock.showQuote, DEFAULT_WIDGET_SETTINGS.clock.showQuote),
      customMotto: sanitizeClockText(clock.customMotto, MAX_CLOCK_CUSTOM_MOTTO_LENGTH),
      fontStyle: pick(clock.fontStyle, CLOCK_FONT_STYLES, DEFAULT_WIDGET_SETTINGS.clock.fontStyle),
      fontWeight: pick(clock.fontWeight, CLOCK_FONT_WEIGHTS, DEFAULT_WIDGET_SETTINGS.clock.fontWeight),
    },
    worldClock: {
      cities: migrateWorldClockCities(widgets.worldClock),
    },
    weather: {
      locationMode: 'city',
      city: validCity,
    },
    search: { suggest: bool(search.suggest, DEFAULT_WIDGET_SETTINGS.search.suggest) },
    calendar: {
      weekStartsOn: pick(
        calendar.weekStartsOn,
        CALENDAR_WEEK_STARTS,
        DEFAULT_CALENDAR_SETTINGS.weekStartsOn,
      ),
      showLunar: bool(calendar.showLunar, DEFAULT_CALENDAR_SETTINGS.showLunar),
      showHolidays: bool(calendar.showHolidays, DEFAULT_CALENDAR_SETTINGS.showHolidays),
    },
    pomodoro: {
      focusMinutes: clampNumber(pomodoro.focusMinutes, 5, 90, DEFAULT_POMODORO_SETTINGS.focusMinutes),
      shortBreakMinutes: clampNumber(
        pomodoro.shortBreakMinutes,
        1,
        30,
        DEFAULT_POMODORO_SETTINGS.shortBreakMinutes,
      ),
      longBreakMinutes: clampNumber(
        pomodoro.longBreakMinutes,
        5,
        60,
        DEFAULT_POMODORO_SETTINGS.longBreakMinutes,
      ),
      calmMode: bool(pomodoro.calmMode, DEFAULT_POMODORO_SETTINGS.calmMode),
      soundEnabled: bool(pomodoro.soundEnabled, DEFAULT_POMODORO_SETTINGS.soundEnabled),
      ambientSound: pick(
        pomodoro.ambientSound,
        POMODORO_AMBIENT_SOUNDS,
        DEFAULT_POMODORO_SETTINGS.ambientSound,
      ),
      audioVolume: clampNumber(
        pomodoro.audioVolume,
        0,
        100,
        DEFAULT_POMODORO_SETTINGS.audioVolume,
      ),
    },
    showFocusGlance: bool(widgets.showFocusGlance, DEFAULT_WIDGET_SETTINGS.showFocusGlance),
  };
};

const POMODORO_AMBIENT_SOUNDS: readonly PomodoroAmbientSound[] = ['off', 'white', 'rain', 'warm'];
const POMODORO_PHASES: readonly PomodoroPhase[] = ['focus', 'shortBreak', 'longBreak'];
const POMODORO_STATUSES: readonly PomodoroStatus[] = ['idle', 'running', 'paused'];
export const MAX_POMODORO_HISTORY_DAYS = 7;

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const isValidDateKey = (key: string): boolean => {
  const match = DATE_KEY_RE.exec(key);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
};

export const sanitizePomodoroHistory = (
  raw: unknown,
): Record<string, PomodoroHistoryEntry> => {
  if (!isRecord(raw)) return {};
  const entries: [string, PomodoroHistoryEntry][] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (!isValidDateKey(key) || !isRecord(value)) continue;
    const { count, minutes } = value;
    if (
      typeof count !== 'number' ||
      !Number.isFinite(count) ||
      count < 0 ||
      typeof minutes !== 'number' ||
      !Number.isFinite(minutes) ||
      minutes < 0
    ) {
      continue;
    }
    entries.push([
      key,
      {
        count: Math.floor(count),
        minutes: Math.floor(minutes),
      },
    ]);
  }
  entries.sort((a, b) => b[0].localeCompare(a[0]));
  const bounded = entries.slice(0, MAX_POMODORO_HISTORY_DAYS).reverse();
  const result: Record<string, PomodoroHistoryEntry> = {};
  for (const [key, entry] of bounded) {
    result[key] = entry;
  }
  return result;
};

const phaseMinutes = (phase: PomodoroPhase, settings: PomodoroSettings): number => {
  switch (phase) {
    case 'focus':
      return settings.focusMinutes;
    case 'shortBreak':
      return settings.shortBreakMinutes;
    case 'longBreak':
      return settings.longBreakMinutes;
  }
};

export const migrateProductivity = (
  raw: unknown,
  pomodoroSettings: PomodoroSettings = DEFAULT_POMODORO_SETTINGS,
  now: Date = new Date(),
): ProductivityState => {
  const data = isRecord(raw) ? raw : {};
  const rawTodos = Array.isArray(data.todos) ? data.todos : [];
  const todos: TodoItem[] = [];
  const seenIds = new Set<string>();

  for (const entry of rawTodos) {
    if (!isRecord(entry)) continue;
    const id = typeof entry.id === 'string' && entry.id.trim().length > 0 ? entry.id.trim() : '';
    const text = typeof entry.text === 'string' ? entry.text.trim() : '';
    if (!id || !text || seenIds.has(id)) continue;
    seenIds.add(id);
    todos.push({
      id,
      text,
      completed: bool(entry.completed, false),
      createdAt:
        typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt)
          ? entry.createdAt
          : 0,
    });
  }

  const rawHabits = Array.isArray(data.habits) ? data.habits : [];
  const habits: HabitItem[] = [];
  const seenHabitIds = new Set<string>();

  for (const entry of rawHabits) {
    if (!isRecord(entry)) continue;
    const id = typeof entry.id === 'string' && entry.id.trim().length > 0 ? entry.id.trim() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    if (!id || !name || seenHabitIds.has(id)) continue;
    seenHabitIds.add(id);
    const rawIcon = typeof entry.icon === 'string' ? entry.icon.trim() : '';
    const icon = rawIcon.length > 0 ? Array.from(rawIcon).slice(0, 4).join('') : DEFAULT_HABIT_ICON;
    const rawCheckIns = Array.isArray(entry.checkIns)
      ? entry.checkIns.filter((value): value is string => typeof value === 'string')
      : [];
    habits.push({
      id,
      name,
      icon,
      checkIns: pruneOldCheckIns(rawCheckIns, now),
      createdAt:
        typeof entry.createdAt === 'number' && Number.isFinite(entry.createdAt)
          ? entry.createdAt
          : 0,
    });
  }

  const rawPomodoro = isRecord(data.pomodoro) ? data.pomodoro : {};
  const phase = pick(rawPomodoro.phase, POMODORO_PHASES, 'focus');
  const rawStatus = pick(rawPomodoro.status, POMODORO_STATUSES, 'idle');
  const endAt =
    typeof rawPomodoro.endAt === 'number' && Number.isFinite(rawPomodoro.endAt)
      ? rawPomodoro.endAt
      : null;
  const status: PomodoroStatus = rawStatus === 'running' && endAt === null ? 'idle' : rawStatus;
  const defaultRemainingMs = phaseMinutes(phase, pomodoroSettings) * 60_000;
  const remainingMs =
    typeof rawPomodoro.remainingMs === 'number' &&
    Number.isFinite(rawPomodoro.remainingMs) &&
    rawPomodoro.remainingMs >= 0
      ? Math.round(rawPomodoro.remainingMs)
      : defaultRemainingMs;

  const legacyNotes = typeof data.notes === 'string' ? data.notes : '';
  const rawNoteItems = Array.isArray(data.noteItems) ? data.noteItems : [];
  const noteItems: NoteItem[] = [];
  const seenNoteIds = new Set<string>();

  for (const entry of rawNoteItems) {
    if (!isRecord(entry)) continue;
    const id = typeof entry.id === 'string' && entry.id.trim().length > 0 ? entry.id.trim() : '';
    if (!id || seenNoteIds.has(id)) continue;
    seenNoteIds.add(id);
    const rawTitle = typeof entry.title === 'string' ? entry.title.trim().slice(0, MAX_NOTE_TITLE_LENGTH) : '';
    const title = rawTitle.length > 0 ? rawTitle : id === DEFAULT_NOTE_ID ? DEFAULT_NOTE_TITLE : '未命名便签';
    const content = typeof entry.content === 'string' ? entry.content : '';
    const tint = pick(entry.tint, NOTE_TINTS, 'default');
    const updatedAt =
      typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt) && entry.updatedAt >= 0
        ? entry.updatedAt
        : 0;
    noteItems.push({ id, title, content, tint, updatedAt });
  }

  if (noteItems.length === 0) {
    noteItems.push(createDefaultNoteItem(legacyNotes, 0));
  }

  const primaryNote = noteItems.find((item) => item.id === DEFAULT_NOTE_ID) ?? noteItems[0];
  const rawActiveNoteId = typeof data.activeNoteId === 'string' ? data.activeNoteId.trim() : '';
  const activeNoteId = noteItems.some((item) => item.id === rawActiveNoteId)
    ? rawActiveNoteId
    : primaryNote.id;

  return {
    dailyFocus: typeof data.dailyFocus === 'string' ? data.dailyFocus : '',
    dailyFocusCompleted: bool(data.dailyFocusCompleted, false),
    todos,
    habits,
    notes: primaryNote.content,
    noteItems,
    activeNoteId,
    pomodoro: {
      phase,
      status,
      remainingMs,
      endAt: status === 'running' ? endAt : null,
      focusLabel: typeof rawPomodoro.focusLabel === 'string' ? rawPomodoro.focusLabel : '',
      completedToday:
        typeof rawPomodoro.completedToday === 'number' &&
        Number.isFinite(rawPomodoro.completedToday) &&
        rawPomodoro.completedToday >= 0
          ? Math.floor(rawPomodoro.completedToday)
          : 0,
      completedDate:
        typeof rawPomodoro.completedDate === 'string' ? rawPomodoro.completedDate : '',
      cycleCount: clampNumber(rawPomodoro.cycleCount, 0, 3, 0),
      history: sanitizePomodoroHistory(rawPomodoro.history),
    },
  };
};

const COUNTDOWN_MODES: readonly CountdownEventMode[] = ['countdown', 'anniversary'];
const COUNTDOWN_VARIANTS = ['default', 'list'] as const;

const isValidCalendarDateString = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(year, month - 1, day);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === month - 1 &&
    probe.getDate() === day
  );
};

const formatTodayLocalDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/** Sanitizes persisted countdown event lists, dropping malformed dates and clamping to MAX_COUNTDOWN_EVENTS. */
export const sanitizeCountdownEvents = (raw: unknown): CountdownEvent[] => {
  if (!Array.isArray(raw)) return [];
  const today = formatTodayLocalDate();
  const events: CountdownEvent[] = [];
  const seenIds = new Set<string>();

  for (let index = 0; index < raw.length && events.length < MAX_COUNTDOWN_EVENTS; index += 1) {
    const entry = raw[index];
    if (!isRecord(entry)) continue;

    const title = typeof entry.title === 'string' ? entry.title.trim().slice(0, 40) : '';
    if (!title) continue;

    const rawTargetDate = typeof entry.targetDate === 'string' ? entry.targetDate.trim() : '';
    if (!isValidCalendarDateString(rawTargetDate)) continue;

    let id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!id || seenIds.has(id)) {
      let suffix = index + 1;
      id = `countdown-ev-${suffix}`;
      while (seenIds.has(id)) {
        suffix += 1;
        id = `countdown-ev-${suffix}`;
      }
    }
    seenIds.add(id);

    const rawCreatedAt = typeof entry.createdAt === 'string' ? entry.createdAt.trim() : '';
    const createdAt = isValidCalendarDateString(rawCreatedAt) ? rawCreatedAt : today;
    const rawEmoji = typeof entry.emoji === 'string' ? entry.emoji.trim() : '';
    const emoji = rawEmoji ? Array.from(rawEmoji).slice(0, 2).join('') : '📅';

    events.push({
      id,
      title,
      targetDate: rawTargetDate,
      mode: pick(entry.mode, COUNTDOWN_MODES, 'countdown'),
      repeatYearly: bool(entry.repeatYearly, false),
      emoji,
      accentColor: pick(entry.accentColor, ACCENT_COLORS, 'indigo'),
      createdAt,
    });
  }

  return events;
};

/** Fills missing sizes from DEFAULT_ITEM_SIZES, sanitizes items by allowlist, and repairs overlaps / out-of-grid items. */
export const normalizePages = (pages: unknown[]): unknown[][] => {
  const typed = pages.map((page) => {
    const items: (PlacedItem & Rec)[] = [];
    for (const rawItem of Array.isArray(page) ? page : []) {
      if (!isRecord(rawItem)) continue;
      const type = typeof rawItem.type === 'string' ? rawItem.type : '';
      if (!VALID_ITEM_TYPES.has(type)) continue;
      if (typeof rawItem.i !== 'string' || rawItem.i.trim().length === 0) continue;

      const defaults = DEFAULT_ITEM_SIZES[type] ?? { w: 2, h: 2 };
      const data = sanitizeItemData(type, rawItem.data);
      const x = typeof rawItem.x === 'number' && Number.isFinite(rawItem.x) ? rawItem.x : 0;
      const y = typeof rawItem.y === 'number' && Number.isFinite(rawItem.y) ? rawItem.y : 0;
      let w = isPositiveFiniteNumber(rawItem.w) ? rawItem.w : defaults.w;
      let h = isPositiveFiniteNumber(rawItem.h) ? rawItem.h : defaults.h;

      // v0.2 weather "forecast" was 3×2; v0.3 forecast is 4×2 (repairPages moves it if it now collides).
      if (type === 'weather' && data?.variant === 'forecast' && w === 3 && h === 2) {
        w = 4;
        h = 2;
      }
      const sanitized: PlacedItem & Rec = {
        i: rawItem.i,
        x,
        y,
        w,
        h,
        type,
      };
      if (isPositiveFiniteNumber(rawItem.minW)) sanitized.minW = rawItem.minW;
      if (isPositiveFiniteNumber(rawItem.minH)) sanitized.minH = rawItem.minH;
      if (typeof rawItem.pinned === 'boolean') sanitized.pinned = rawItem.pinned;
      if (data) sanitized.data = data;

      items.push(sanitized);
    }
    return items;
  });
  return repairPages(typed);
};

const inferSearchVariant = (w: number): string => (w <= 6 ? 'short' : w <= 8 ? 'default' : 'long');

/** v<5 → v5: shift every item right by V5_COLUMN_SHIFT and give search widgets an explicit width variant. */
const upgradeToV5Pages = (pages: unknown[]): unknown[] =>
  pages.map((page) =>
    (Array.isArray(page) ? page : []).map((item) => {
      if (!isRecord(item)) return item;
      const baseX = typeof item.x === 'number' && Number.isFinite(item.x) ? item.x : 0;
      const next: Rec = { ...item, x: baseX + V5_COLUMN_SHIFT };
      if (item.type === 'search') {
        const data = isRecord(item.data) ? item.data : {};
        if (typeof data.variant !== 'string') {
          const w = isPositiveFiniteNumber(item.w) ? item.w : 6;
          next.data = { ...data, variant: inferSearchVariant(w) };
        }
      }
      return next;
    }),
  );

const UNSAFE_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const collectShortcutIdsFromPages = (pages: unknown[]): Set<string> => {
  const ids = new Set<string>();
  for (const page of pages) {
    if (!Array.isArray(page)) continue;
    for (const item of page) {
      if (!isRecord(item)) continue;
      if (item.type === 'shortcut' && typeof item.i === 'string' && item.i.trim().length > 0) {
        ids.add(item.i);
      } else if (item.type === 'folder' && isRecord(item.data) && Array.isArray(item.data.items)) {
        for (const child of item.data.items) {
          if (isRecord(child) && typeof child.id === 'string' && child.id.trim().length > 0) {
            ids.add(child.id);
          }
        }
      }
    }
  }
  return ids;
};

export const migrateShortcutLaunchHistory = (
  raw: unknown,
  pages?: unknown[],
): ShortcutLaunchHistory => {
  if (!isRecord(raw)) return {};

  const sanitized: ShortcutLaunchHistory = {};
  for (const [id, entry] of Object.entries(raw)) {
    if (!id.trim() || UNSAFE_RECORD_KEYS.has(id)) continue;
    if (!isRecord(entry)) continue;
    if (typeof entry.count !== 'number' || !Number.isFinite(entry.count) || entry.count < 1) {
      continue;
    }
    const count = Math.floor(entry.count);
    if (count < 1) continue;
    const lastUsedAt =
      typeof entry.lastUsedAt === 'number' &&
      Number.isFinite(entry.lastUsedAt) &&
      entry.lastUsedAt >= 0
        ? entry.lastUsedAt
        : 0;
    sanitized[id] = { count, lastUsedAt };
  }

  const validIds = Array.isArray(pages) ? collectShortcutIdsFromPages(pages) : undefined;
  return pruneAndCapLaunchHistory(sanitized, validIds, MAX_SHORTCUT_LAUNCH_HISTORY);
};

/**
 * zustand persist `migrate`. Accepts any older version (0–3) and returns the v4 persisted shape.
 * Pages are preserved item-for-item (v1 `layout` is converted to a single page).
 */
export const migrateLayoutState = (persisted: unknown, version: number): Rec => {
  const state: Rec = isRecord(persisted) ? persisted : {};

  let pages = state.pages;
  if (!Array.isArray(pages) && Array.isArray(state.layout)) {
    pages = [
      (state.layout as unknown[])
        .filter(isRecord)
        .map((item) => ({
          ...item,
          pinned: ['clock', 'search', 'weather'].includes(String(item.type)),
        })),
    ];
  }

  const widgets = migrateWidgets(state.widgets);
  const result: Rec = {
    isZenMode: bool(state.isZenMode, false),
    general: migrateGeneral(state.general),
    wallpaper: migrateWallpaper(state.wallpaper),
    appearance: migrateAppearance(state.appearance),
    widgets,
    productivity: migrateProductivity(state.productivity, widgets.pomodoro),
  };
  let normalizedPages: unknown[][] | undefined;
  if (Array.isArray(pages)) {
    const upgraded = version < 5 ? upgradeToV5Pages(pages) : pages;
    const normalized = upgraded.length > 0 ? normalizePages(upgraded) : [[]];
    normalizedPages = normalized;
    result.pages = normalized;
    result.pageMeta = normalizePageMeta(state.pageMeta, normalized.length);
    const currentPage =
      typeof state.currentPage === 'number' && Number.isFinite(state.currentPage)
        ? Math.floor(state.currentPage)
        : 0;
    result.currentPage = Math.min(Math.max(0, currentPage), Math.max(0, normalized.length - 1));
  }
  result.shortcutLaunchHistory = migrateShortcutLaunchHistory(
    state.shortcutLaunchHistory,
    normalizedPages,
  );
  return result;
};
