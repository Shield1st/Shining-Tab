// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { isValidTimeZone } from '../clock/clockText';
import { resolveClockTypography } from '../clock/clockTypography';
import { CURATED_WORLD_CITIES, searchCuratedCities } from './cities';
import { WorldClockWidget } from './WorldClockWidget';

const FOUR_CITIES = [
  { id: 'asia-tokyo', name: '东京', timeZone: 'Asia/Tokyo' },
  { id: 'europe-london', name: '伦敦', timeZone: 'Europe/London' },
  { id: 'america-new-york', name: '纽约', timeZone: 'America/New_York' },
  { id: 'america-los-angeles', name: '旧金山', timeZone: 'America/Los_Angeles' },
];

describe('WorldClockWidget and curated city catalog', () => {
  beforeEach(() => {
    useLayoutStore.setState((state) => ({
      ...state,
      pages: [
        [
          {
            i: 'wc-compact',
            x: 0,
            y: 0,
            w: 2,
            h: 2,
            type: 'world-clock',
            data: { variant: 'default' },
          },
          {
            i: 'wc-wide',
            x: 2,
            y: 0,
            w: 4,
            h: 2,
            type: 'world-clock',
            data: { variant: 'wide' },
          },
        ],
      ],
      currentPage: 0,
      widgets: {
        ...state.widgets,
        clock: { ...state.widgets.clock, hour24: true },
        worldClock: { cities: FOUR_CITIES },
      },
    }));
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps every curated city on a valid IANA timezone and supports offline search', () => {
    expect(CURATED_WORLD_CITIES.length).toBeGreaterThanOrEqual(40);
    for (const city of CURATED_WORLD_CITIES) {
      expect(isValidTimeZone(city.timeZone)).toBe(true);
    }

    expect(searchCuratedCities('东京').some((city) => city.timeZone === 'Asia/Tokyo')).toBe(true);
    expect(searchCuratedCities('san francisco').some((city) => city.name === '旧金山')).toBe(true);
    expect(searchCuratedCities('Europe/Zurich').some((city) => city.name === '苏黎世')).toBe(true);
    expect(searchCuratedCities('   ')).toEqual([]);
  });

  it('shows up to 2 cities in compact (2×2) variant and up to 4 cities in wide (4×2) variant', () => {
    const compact = render(<WorldClockWidget id="wc-compact" />);
    expect(compact.getByTestId('world-clock-compact')).toBeTruthy();
    expect(compact.queryByTestId('world-clock-item-asia-tokyo')).not.toBeNull();
    expect(compact.queryByTestId('world-clock-item-europe-london')).not.toBeNull();
    expect(compact.queryByTestId('world-clock-item-america-new-york')).toBeNull();
    expect(compact.queryByTestId('world-clock-item-america-los-angeles')).toBeNull();
    compact.unmount();

    const wide = render(<WorldClockWidget id="wc-wide" />);
    expect(wide.getByTestId('world-clock-wide')).toBeTruthy();
    expect(wide.queryByTestId('world-clock-item-asia-tokyo')).not.toBeNull();
    expect(wide.queryByTestId('world-clock-item-europe-london')).not.toBeNull();
    expect(wide.queryByTestId('world-clock-item-america-new-york')).not.toBeNull();
    expect(wide.queryByTestId('world-clock-item-america-los-angeles')).not.toBeNull();
  });

  it('reduces wide-mode time font size in 12-hour mode to keep long city names legible', () => {
    const view24 = render(<WorldClockWidget id="wc-wide" />);
    const item24 = view24.getByTestId('world-clock-item-asia-tokyo');
    const time24 = item24.lastElementChild as HTMLElement;
    expect(time24.style.fontSize).toBe('min(7.8cqw, 24cqh)');
    view24.unmount();

    useLayoutStore.setState((state) => ({
      ...state,
      widgets: {
        ...state.widgets,
        clock: { ...state.widgets.clock, hour24: false },
        worldClock: {
          cities: [
            { id: 'europe-istanbul', name: '伊斯坦布尔', timeZone: 'Europe/Istanbul' },
            ...FOUR_CITIES.slice(0, 3),
          ],
        },
      },
    }));

    const view12 = render(<WorldClockWidget id="wc-wide" />);
    const item12 = view12.getByTestId('world-clock-item-europe-istanbul');
    const time12 = item12.lastElementChild as HTMLElement;
    expect(time12.style.fontSize).toBe('min(5.6cqw, 18cqh)');
    expect(time12.textContent).toMatch(/上午|下午/);
  });

  it('renders empty state with settings trigger when no cities are configured', () => {
    useLayoutStore.setState((state) => ({
      ...state,
      widgets: {
        ...state.widgets,
        worldClock: { cities: [] },
      },
    }));

    const { getByTestId, getByText } = render(<WorldClockWidget id="wc-compact" />);
    expect(getByText('未添加城市')).toBeTruthy();
    expect(getByTestId('world-clock-open-settings')).toBeTruthy();
  });

  it('applies clock fontStyle and fontWeight tokens to both wide and compact time readouts', () => {
    useLayoutStore.setState((state) => ({
      ...state,
      widgets: {
        ...state.widgets,
        clock: { ...state.widgets.clock, fontStyle: 'mono', fontWeight: 'bold' },
      },
    }));

    const expectedMonoBold = resolveClockTypography({ fontStyle: 'mono', fontWeight: 'bold' });

    const wide = render(<WorldClockWidget id="wc-wide" />);
    const wideRoot = wide.getByTestId('world-clock-wide');
    const wideTime = wide.getByTestId('world-clock-time-asia-tokyo');
    expect(wideRoot.style.getPropertyValue('--clock-font-family')).toBe(expectedMonoBold.fontFamily);
    expect(wideRoot.style.getPropertyValue('--clock-font-weight')).toBe('600');
    expect(wideTime.className).not.toContain('font-light');
    expect(wideTime.style.fontFamily).toBe('var(--clock-font-family)');
    expect(wideTime.style.fontWeight).toBe('var(--clock-font-weight)');
    expect(wideTime.style.fontVariantNumeric).toBe('tabular-nums');
    wide.unmount();

    useLayoutStore.setState((state) => ({
      ...state,
      widgets: {
        ...state.widgets,
        clock: { ...state.widgets.clock, fontStyle: 'serif', fontWeight: 'regular' },
      },
    }));

    const expectedSerifRegular = resolveClockTypography({
      fontStyle: 'serif',
      fontWeight: 'regular',
    });

    const compact = render(<WorldClockWidget id="wc-compact" />);
    const compactRoot = compact.getByTestId('world-clock-compact');
    const compactTime = compact.getByTestId('world-clock-time-asia-tokyo');
    expect(compactRoot.style.getPropertyValue('--clock-font-family')).toBe(
      expectedSerifRegular.fontFamily,
    );
    expect(compactRoot.style.getPropertyValue('--clock-font-weight')).toBe('400');
    expect(compactTime.className).not.toContain('font-light');
    expect(compactTime.style.fontFamily).toBe('var(--clock-font-family)');
    expect(compactTime.style.fontWeight).toBe('var(--clock-font-weight)');
    expect(compactTime.style.fontVariantNumeric).toBe('tabular-nums');
  });
});
