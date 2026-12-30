// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { isValidTimeZone } from '../clock/clockText';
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
});
