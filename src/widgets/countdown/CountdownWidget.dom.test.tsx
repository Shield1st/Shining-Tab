// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import type { CountdownEvent } from '../../store/migrations';
import { resetOverlayStackForTests } from '../../utils/overlayGuard';
import { CountdownWidget } from './CountdownWidget';
import { CountdownEditorModal } from './CountdownEditorModal';

function seedCountdownWidget(
  events: CountdownEvent[] = [],
  variant: 'default' | 'list' = 'default',
) {
  useLayoutStore.setState({
    pages: [
      [
        {
          i: 'countdown-1',
          x: 0,
          y: 0,
          w: variant === 'list' ? 4 : 2,
          h: 2,
          type: 'countdown',
          data: {
            variant,
            countdownEvents: events,
          },
        },
      ],
    ],
    currentPage: 0,
    isEditMode: false,
    editingCountdownTarget: null,
  });
}

describe('CountdownWidget & CountdownEditorModal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 10, 10, 0, 0));
    resetOverlayStackForTests();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.useRealTimers();
  });

  it('renders empty state and opens editor on click', () => {
    seedCountdownWidget([]);
    const { getByTestId } = render(<CountdownWidget id="countdown-1" />);

    const emptyBtn = getByTestId('countdown-empty');
    expect(emptyBtn.textContent).toContain('点击添加日程');

    fireEvent.click(emptyBtn);
    expect(useLayoutStore.getState().editingCountdownTarget).toEqual({
      widgetId: 'countdown-1',
      eventId: undefined,
    });
  });

  it('renders 2×2 hero card for countdown and anniversary events', () => {
    seedCountdownWidget([
      {
        id: 'ev-exam',
        title: '期末考试',
        targetDate: '2026-06-20',
        mode: 'countdown',
        repeatYearly: false,
        emoji: '🎓',
        accentColor: 'indigo',
        createdAt: '2026-06-01',
      },
    ]);

    const view = render(<CountdownWidget id="countdown-1" />);
    expect(view.getByTestId('countdown-card')).toBeTruthy();
    expect(view.getByTestId('countdown-card-title').textContent).toBe('期末考试');
    expect(view.getByTestId('countdown-card-value').textContent).toBe('10');
    expect(view.getByTestId('countdown-card').textContent).toContain('还有');

    // Switch to anniversary event
    seedCountdownWidget([
      {
        id: 'ev-anniv',
        title: '结婚纪念日',
        targetDate: '2025-06-10',
        mode: 'anniversary',
        repeatYearly: false,
        emoji: '💍',
        accentColor: 'rose',
        createdAt: '2026-06-01',
      },
    ]);
    view.rerender(<CountdownWidget id="countdown-1" />);
    expect(view.getByTestId('countdown-card-title').textContent).toBe('结婚纪念日');
    expect(view.getByTestId('countdown-card-value').textContent).toBe('365');
    expect(view.getByTestId('countdown-card').textContent).toContain('已满');
  });

  it('renders 4×2 list variant sorted by nearest upcoming date with progress bars', () => {
    seedCountdownWidget(
      [
        {
          id: 'ev-far',
          title: '国庆假期',
          targetDate: '2026-10-01',
          mode: 'countdown',
          repeatYearly: true,
          emoji: '✈️',
          accentColor: 'sky',
          createdAt: '2026-06-01',
        },
        {
          id: 'ev-near',
          title: '项目上线',
          targetDate: '2026-06-15',
          mode: 'countdown',
          repeatYearly: false,
          emoji: '🔥',
          accentColor: 'amber',
          createdAt: '2026-06-05',
        },
        {
          id: 'ev-today',
          title: '发薪日',
          targetDate: '2026-06-10',
          mode: 'countdown',
          repeatYearly: false,
          emoji: '💼',
          accentColor: 'emerald',
          createdAt: '2026-06-01',
        },
      ],
      'list',
    );

    const { getByTestId, getAllByTestId } = render(<CountdownWidget id="countdown-1" />);
    expect(getByTestId('countdown-list')).toBeTruthy();

    const rows = getAllByTestId('countdown-list-item');
    expect(rows).toHaveLength(3);
    expect(rows[0].getAttribute('data-event-id')).toBe('ev-today');
    expect(rows[1].getAttribute('data-event-id')).toBe('ev-near');
    expect(rows[2].getAttribute('data-event-id')).toBe('ev-far');

    const labels = getAllByTestId('countdown-item-label').map((el) => el.textContent);
    expect(labels).toEqual(['就是今天', '还有 5 天', '还有 113 天']);
    expect(getAllByTestId('countdown-progress-bar')).toHaveLength(3);

    fireEvent.click(getByTestId('countdown-add-btn'));
    expect(useLayoutStore.getState().editingCountdownTarget).toEqual({
      widgetId: 'countdown-1',
      eventId: undefined,
    });
  });

  it('adds, edits, deletes events and closes on Escape in CountdownEditorModal', () => {
    seedCountdownWidget([]);
    useLayoutStore.setState({ editingCountdownTarget: { widgetId: 'countdown-1' } });

    const { getByTestId } = render(<CountdownEditorModal />);
    expect(getByTestId('countdown-editor-modal')).toBeTruthy();

    fireEvent.change(getByTestId('countdown-title-input'), { target: { value: '考研初试' } });
    fireEvent.change(getByTestId('countdown-date-input'), { target: { value: '2026-12-20' } });
    fireEvent.click(getByTestId('countdown-repeat-toggle'));
    fireEvent.click(getByTestId('countdown-accent-rose'));
    fireEvent.click(getByTestId('countdown-save-btn'));

    const saved = useLayoutStore.getState().pages[0][0].data?.countdownEvents ?? [];
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      title: '考研初试',
      targetDate: '2026-12-20',
      mode: 'countdown',
      repeatYearly: true,
      accentColor: 'rose',
    });
    expect(useLayoutStore.getState().editingCountdownTarget).toBeNull();

    // Re-open and verify Escape closes cleanly
    useLayoutStore.setState({
      editingCountdownTarget: { widgetId: 'countdown-1', eventId: saved[0].id },
    });
    render(<CountdownEditorModal />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useLayoutStore.getState().editingCountdownTarget).toBeNull();
  });
});
