// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { AnalogClock } from './AnalogClock';
import { FlipClock } from './FlipClock';
import { MinimalClock } from './MinimalClock';
import { WideClock } from './WideClock';
import { formatQuoteCopyText, getDailyQuote } from './dailyQuotes';
import { resolveClockTypography } from './clockTypography';
import type { ClockSettings } from './types';

const at = (hour: number, minute = 0, second = 0) =>
  new Date(2026, 10, 16, hour, minute, second);

const makeSettings = (overrides: Partial<ClockSettings> = {}): ClockSettings => ({
  hour24: true,
  showSeconds: false,
  showLunar: true,
  showGreeting: false,
  greetingName: '',
  showQuote: false,
  customMotto: '',
  fontStyle: 'sans',
  fontWeight: 'thin',
  ...overrides,
});

describe('ClockWidget typography, container sizing, and wrap guards', () => {
  afterEach(() => {
    cleanup();
  });

  describe('MinimalClock', () => {
    it('keeps time row, meridiem, and seconds nowrap in 12-hour mode with seconds', () => {
      const { getByTestId, getByText } = render(
        <MinimalClock
          now={at(0, 34, 56)}
          settings={makeSettings({ hour24: false, showSeconds: true })}
        />,
      );

      const root = getByTestId('clock-minimal');
      const timeRow = root.firstElementChild as HTMLElement;
      const meridiem = getByText('上午');
      const seconds = getByText('56');

      expect(timeRow.className).toContain('whitespace-nowrap');
      expect(meridiem.className).toContain('whitespace-nowrap');
      expect(seconds.className).toContain('whitespace-nowrap');
      expect(getByText('12:34')).toBeTruthy();
    });

    it('preserves min(34cqw, 40cqh) in 24h mode without seconds and steps down cqw for meridiem/seconds', () => {
      const getFontSize = (settings: ClockSettings) => {
        const view = render(<MinimalClock now={at(12, 34, 56)} settings={settings} />);
        const timeRow = view.getByTestId('clock-minimal').firstElementChild as HTMLElement;
        const size = timeRow.style.fontSize;
        view.unmount();
        return size;
      };

      const h24 = getFontSize(makeSettings({ hour24: true, showSeconds: false }));
      const h24Sec = getFontSize(makeSettings({ hour24: true, showSeconds: true }));
      const h12 = getFontSize(makeSettings({ hour24: false, showSeconds: false }));
      const h12Sec = getFontSize(makeSettings({ hour24: false, showSeconds: true }));

      expect(h24).toBe('min(34cqw, 40cqh)');
      expect(h24Sec).toBe('min(28cqw, 40cqh)');
      expect(h12).toBe('min(26cqw, 40cqh)');
      expect(h12Sec).toBe('min(23cqw, 40cqh)');
    });

    it('renders compact greeting and truncated single-line quote on 2x2 MinimalClock when enabled', () => {
      const now = at(15, 30, 0);
      const { queryByTestId, rerender } = render(
        <MinimalClock now={now} settings={makeSettings()} />,
      );

      expect(queryByTestId('clock-minimal-greeting')).toBeNull();
      expect(queryByTestId('clock-minimal-quote')).toBeNull();

      rerender(
        <MinimalClock
          now={now}
          settings={makeSettings({
            showGreeting: true,
            greetingName: '林深',
            showQuote: true,
            hour24: false,
            showSeconds: true,
            showLunar: true,
          })}
        />,
      );

      const greetingEl = queryByTestId('clock-minimal-greeting');
      const quoteEl = queryByTestId('clock-minimal-quote');
      const timeRow = queryByTestId('clock-minimal-time');
      const dailyQuote = getDailyQuote(now);

      expect(greetingEl?.textContent).toBe('下午好，林深');
      expect(greetingEl?.className).toContain('truncate');
      expect(greetingEl?.getAttribute('title')).toBe('下午好，林深');
      expect(quoteEl?.textContent).toBe(dailyQuote.text);
      expect(quoteEl?.className).toContain('truncate');
      expect(quoteEl?.getAttribute('title')).toBe(formatQuoteCopyText(dailyQuote));
      expect(timeRow?.style.fontSize).toBe('min(20cqw, 26cqh)');

      rerender(
        <MinimalClock
          now={now}
          settings={makeSettings({
            showGreeting: true,
            greetingName: '',
            showQuote: true,
            customMotto: '保持专注',
          })}
        />,
      );

      expect(queryByTestId('clock-minimal-greeting')?.textContent).toBe('下午好');
      expect(queryByTestId('clock-minimal-quote')?.textContent).toBe('保持专注');
      expect(queryByTestId('clock-minimal-quote')?.getAttribute('title')).toBe('保持专注');
    });

    it('applies --clock-font-family and --clock-font-weight while keeping tabular-nums', () => {
      const { getByTestId, rerender } = render(
        <MinimalClock
          now={at(12, 34, 56)}
          settings={makeSettings({ fontStyle: 'sans', fontWeight: 'thin' })}
        />,
      );

      const root = getByTestId('clock-minimal');
      const timeRow = getByTestId('clock-minimal-time');
      expect(root.style.getPropertyValue('--clock-font-family')).toBe(
        resolveClockTypography({ fontStyle: 'sans', fontWeight: 'thin' }).fontFamily,
      );
      expect(root.style.getPropertyValue('--clock-font-weight')).toBe('250');
      expect(timeRow.style.fontFamily).toBe('var(--clock-font-family)');
      expect(timeRow.style.fontWeight).toBe('var(--clock-font-weight)');
      expect(timeRow.style.fontVariantNumeric).toBe('tabular-nums');

      rerender(
        <MinimalClock
          now={at(12, 34, 56)}
          settings={makeSettings({ fontStyle: 'serif', fontWeight: 'bold' })}
        />,
      );
      expect(root.style.getPropertyValue('--clock-font-family')).toBe(
        resolveClockTypography({ fontStyle: 'serif', fontWeight: 'bold' }).fontFamily,
      );
      expect(root.style.getPropertyValue('--clock-font-weight')).toBe('600');
    });
  });

  describe('WideClock', () => {
    it('does not declare a nested containerType on its 60% time column', () => {
      const { getByTestId } = render(
        <WideClock
          now={at(12, 34, 56)}
          settings={makeSettings({ hour24: false, showSeconds: true })}
        />,
      );

      const root = getByTestId('clock-wide');
      expect(root.style.containerType).toBe('size');

      const row = root.firstElementChild as HTMLElement;
      const leftColumn = row.firstElementChild as HTMLElement;
      expect(leftColumn.style.width).toBe('60%');
      expect(leftColumn.style.containerType).toBe('');
    });

    it('keeps time row, meridiem, and seconds nowrap and applies mode-aware widget cqw caps', () => {
      const getFontSize = (settings: ClockSettings) => {
        const view = render(<WideClock now={at(0, 34, 56)} settings={settings} />);
        const root = view.getByTestId('clock-wide');
        const leftColumn = (root.firstElementChild as HTMLElement).firstElementChild as HTMLElement;
        const timeRow = leftColumn.firstElementChild as HTMLElement;
        expect(timeRow.className).toContain('whitespace-nowrap');

        if (!settings.hour24) {
          expect(view.getByText('上午').className).toContain('whitespace-nowrap');
        }
        if (settings.showSeconds) {
          expect(view.getByText('56').className).toContain('whitespace-nowrap');
        }

        const size = timeRow.style.fontSize;
        view.unmount();
        return size;
      };

      expect(getFontSize(makeSettings({ hour24: true, showSeconds: false }))).toBe(
        'min(21cqw, 70cqh)',
      );
      expect(getFontSize(makeSettings({ hour24: true, showSeconds: true }))).toBe(
        'min(18cqw, 70cqh)',
      );
      expect(getFontSize(makeSettings({ hour24: false, showSeconds: false }))).toBe(
        'min(16.5cqw, 70cqh)',
      );
      expect(getFontSize(makeSettings({ hour24: false, showSeconds: true }))).toBe(
        'min(14.5cqw, 70cqh)',
      );
    });

    it('renders optional greeting and single-line truncated daily quote or custom motto when enabled', () => {
      const now = at(15, 30, 0);
      const { queryByTestId, rerender } = render(
        <WideClock now={now} settings={makeSettings()} />,
      );
      expect(queryByTestId('clock-wide-greeting')).toBeNull();
      expect(queryByTestId('clock-wide-quote')).toBeNull();

      rerender(
        <WideClock
          now={now}
          settings={makeSettings({ showGreeting: true, greetingName: '林深', showQuote: true })}
        />,
      );
      const greetingEl = queryByTestId('clock-wide-greeting');
      const quoteEl = queryByTestId('clock-wide-quote');
      expect(greetingEl?.textContent).toBe('下午好，林深');
      expect(greetingEl?.className).toContain('truncate');
      expect(quoteEl?.textContent).toBe(getDailyQuote(now).text);
      expect(quoteEl?.className).toContain('truncate');

      rerender(
        <WideClock
          now={now}
          settings={makeSettings({
            showGreeting: true,
            greetingName: '',
            showQuote: true,
            customMotto: '静水流深，步履不停',
          })}
        />,
      );
      expect(queryByTestId('clock-wide-greeting')?.textContent).toBe('下午好');
      expect(queryByTestId('clock-wide-quote')?.textContent).toBe('静水流深，步履不停');
    });

    it('applies --clock-font-family and --clock-font-weight while keeping tabular-nums', () => {
      const { getByTestId } = render(
        <WideClock
          now={at(12, 34, 56)}
          settings={makeSettings({ fontStyle: 'mono', fontWeight: 'regular' })}
        />,
      );

      const root = getByTestId('clock-wide');
      const timeRow = getByTestId('clock-wide-time');
      expect(root.style.getPropertyValue('--clock-font-family')).toBe(
        resolveClockTypography({ fontStyle: 'mono', fontWeight: 'regular' }).fontFamily,
      );
      expect(root.style.getPropertyValue('--clock-font-weight')).toBe('400');
      expect(timeRow.style.fontFamily).toBe('var(--clock-font-family)');
      expect(timeRow.style.fontWeight).toBe('var(--clock-font-weight)');
      expect(timeRow.style.fontVariantNumeric).toBe('tabular-nums');
    });
  });

  describe('AnalogClock', () => {
    const getHandTransitions = (now: Date, settings = makeSettings({ showSeconds: true })) => {
      const view = render(<AnalogClock now={now} settings={settings} />);
      const root = view.getByTestId('clock-analog');
      const hour = root.querySelector('[data-hand="hour"]') as HTMLElement;
      const minute = root.querySelector('[data-hand="minute"]') as HTMLElement;
      const second = root.querySelector('[data-hand="second"]') as HTMLElement | null;
      const transitions = {
        hour: hour.style.transition,
        minute: minute.style.transition,
        second: second?.style.transition ?? null,
      };
      view.unmount();
      return transitions;
    };

    it('disables transition on all three hands at 12:00:00 and 00:00:00', () => {
      expect(getHandTransitions(at(12, 0, 0))).toEqual({
        hour: 'none',
        minute: 'none',
        second: 'none',
      });
      expect(getHandTransitions(at(0, 0, 0))).toEqual({
        hour: 'none',
        minute: 'none',
        second: 'none',
      });
    });

    it('disables transition only on wrapping hands at hour, minute, and second boundaries', () => {
      const onTheHour = getHandTransitions(at(3, 0, 0));
      expect(onTheHour.hour).toContain('transform');
      expect(onTheHour.minute).toBe('none');
      expect(onTheHour.second).toBe('none');

      const onTheMinute = getHandTransitions(at(3, 15, 0));
      expect(onTheMinute.hour).toContain('transform');
      expect(onTheMinute.minute).toContain('transform');
      expect(onTheMinute.second).toBe('none');

      const midMinute = getHandTransitions(at(11, 59, 59));
      expect(midMinute.hour).toContain('transform');
      expect(midMinute.minute).toContain('transform');
      expect(midMinute.second).toContain('transform');
    });

    it('hides the second hand when settings.showSeconds is false and shows it when true', () => {
      const view = render(
        <AnalogClock now={at(14, 30, 15)} settings={makeSettings({ showSeconds: false })} />,
      );
      expect(view.getByTestId('clock-analog').querySelector('[data-hand="second"]')).toBeNull();

      view.rerender(
        <AnalogClock now={at(14, 30, 15)} settings={makeSettings({ showSeconds: true })} />,
      );
      expect(view.getByTestId('clock-analog').querySelector('[data-hand="second"]')).toBeTruthy();
    });
  });

  describe('Accessible labels (role="img" and Chinese aria-label)', () => {
    it('exposes role="img" and localized Chinese time/date aria-label on Minimal, Wide, and Analog views', () => {
      const now = at(14, 35, 9);
      const settings = makeSettings({ hour24: true, showSeconds: true, showLunar: true });

      for (const element of [
        <MinimalClock key="minimal" now={now} settings={settings} />,
        <WideClock key="wide" now={now} settings={settings} />,
        <AnalogClock key="analog" now={now} settings={settings} />,
      ]) {
        const view = render(element);
        const img = view.getByRole('img');
        const label = img.getAttribute('aria-label') ?? '';
        expect(label).toContain('当前时间 14:35:09');
        expect(label).toContain('11月16日');
        expect(label).toContain('星期一');
        expect(label).toContain('农历');
        view.unmount();
      }
    });

    it('omits seconds and lunar from aria-label when disabled and uses 12-hour meridiem when hour24 is false', () => {
      const { getByRole } = render(
        <AnalogClock
          now={at(14, 35, 9)}
          settings={makeSettings({ hour24: false, showSeconds: false, showLunar: false })}
        />,
      );
      const label = getByRole('img').getAttribute('aria-label') ?? '';
      expect(label).toContain('当前时间 下午2:35');
      expect(label).not.toContain(':09');
      expect(label).not.toContain('农历');
    });
  });

  describe('FlipClock', () => {
    it('renders 24h hours and minutes cards with date/lunar metadata and hides seconds by default', () => {
      const { getByTestId, queryByTestId } = render(
        <FlipClock now={at(15, 5, 9)} settings={makeSettings({ hour24: true, showSeconds: false, showLunar: true })} />,
      );

      expect(getByTestId('clock-flip')).toBeTruthy();
      expect(getByTestId('clock-flip-hours').getAttribute('aria-label')).toBe('小时 15');
      expect(getByTestId('clock-flip-minutes').getAttribute('aria-label')).toBe('分钟 05');
      expect(queryByTestId('clock-flip-seconds')).toBeNull();
      expect(queryByTestId('clock-flip-meridiem')).toBeNull();
      expect(getByTestId('clock-flip-meta').textContent).toContain('11月16日 周一');
      expect(getByTestId('clock-flip-meta').textContent).toContain('·');
    });

    it('respects 12-hour meridiem outside the hour card, showSeconds, and showLunar=false', () => {
      const { getByTestId } = render(
        <FlipClock now={at(15, 5, 9)} settings={makeSettings({ hour24: false, showSeconds: true, showLunar: false })} />,
      );

      const root = getByTestId('clock-flip');
      const hoursCard = getByTestId('clock-flip-hours');
      const meridiem = getByTestId('clock-flip-meridiem');
      const mainRow = root.firstElementChild as HTMLElement;

      expect(hoursCard.getAttribute('aria-label')).toBe('小时 03');
      expect(meridiem.textContent).toBe('下午');
      expect(hoursCard.contains(meridiem)).toBe(false);
      expect(mainRow.contains(meridiem)).toBe(true);
      expect(meridiem.style.fontSize).toBe('clamp(11px, 4.2cqw, 14px)');
      expect(mainRow.style.fontSize).toBe('min(11.4cqw, 40cqh)');
      expect(getByTestId('clock-flip-seconds').getAttribute('aria-label')).toBe('秒 09');
      expect(getByTestId('clock-flip-meta').textContent).toBe('11月16日 周一');
    });

    it('renders animated split-flap overlay layers when digits advance', () => {
      const settings = makeSettings({ hour24: true, showSeconds: true });
      const { getByTestId, rerender } = render(<FlipClock now={at(12, 34, 58)} settings={settings} />);

      expect(getByTestId('clock-flip-seconds').querySelector('.flip-card-flaps')).toBeNull();

      rerender(<FlipClock now={at(12, 34, 59)} settings={settings} />);
      expect(getByTestId('clock-flip-seconds').querySelector('.flip-card-flaps')).not.toBeNull();
      expect(getByTestId('clock-flip-seconds').getAttribute('aria-label')).toBe('秒 59');
      expect(getByTestId('clock-flip-minutes').querySelector('.flip-card-flaps')).toBeNull();
    });
    it('applies --clock-font-family and --clock-font-weight on FlipClock root and digit row', () => {
      const { getByTestId, rerender } = render(
        <FlipClock
          now={at(12, 34, 56)}
          settings={makeSettings({ fontStyle: 'sans', fontWeight: 'thin' })}
        />,
      );

      const root = getByTestId('clock-flip');
      const digitRow = getByTestId('clock-flip-time');
      expect(root.style.getPropertyValue('--clock-font-family')).toBe(
        resolveClockTypography({ fontStyle: 'sans', fontWeight: 'thin' }).fontFamily,
      );
      expect(root.style.getPropertyValue('--clock-font-weight')).toBe('250');
      expect(digitRow.className).not.toContain('font-semibold');
      expect(digitRow.style.fontFamily).toBe('var(--clock-font-family)');
      expect(digitRow.style.fontWeight).toBe('var(--clock-font-weight)');
      expect(digitRow.style.fontVariantNumeric).toBe('tabular-nums');

      rerender(
        <FlipClock
          now={at(12, 34, 56)}
          settings={makeSettings({ fontStyle: 'mono', fontWeight: 'bold' })}
        />,
      );
      expect(root.style.getPropertyValue('--clock-font-family')).toBe(
        resolveClockTypography({ fontStyle: 'mono', fontWeight: 'bold' }).fontFamily,
      );
      expect(root.style.getPropertyValue('--clock-font-weight')).toBe('600');
    });
  });
});
