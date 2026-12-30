// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { DEFAULT_PRODUCTIVITY_STATE } from '../../store/migrations';
import { PRODUCTIVITY_TAB_EVENT } from '../../components/productivityNavigation';
import { TodoWidget } from './TodoWidget';

function resetStore() {
  useLayoutStore.setState({
    pages: [
      [
        { i: 'todo-compact', x: 0, y: 0, w: 2, h: 2, type: 'todo', data: { variant: 'default' } },
        { i: 'todo-wide', x: 2, y: 0, w: 4, h: 2, type: 'todo', data: { variant: 'wide' } },
      ],
    ],
    currentPage: 0,
    isEditMode: false,
    isProductivityOpen: false,
    productivity: {
      ...DEFAULT_PRODUCTIVITY_STATE,
      todos: [],
      pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
    },
  });
}

describe('TodoWidget', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders compact (2×2) and wide (4×2) variants and switches cleanly', () => {
    const compact = render(<TodoWidget id="todo-compact" />);
    expect(compact.getByTestId('todo-widget-compact')).toBeTruthy();
    expect(compact.getByTestId('todo-widget-empty')).toBeTruthy();
    compact.unmount();

    const wide = render(<TodoWidget id="todo-wide" />);
    expect(wide.getByTestId('todo-widget-wide')).toBeTruthy();

    act(() => {
      useLayoutStore.getState().changeVariant('todo-wide', 'default', 2, 2);
    });
    expect(wide.getByTestId('todo-widget-compact')).toBeTruthy();
  });

  it('adds and toggles todos in sync with layoutStore.productivity and shows today focus', () => {
    useLayoutStore.getState().setDailyFocus('完成季度评审');

    const { getByTestId } = render(<TodoWidget id="todo-wide" />);
    expect(getByTestId('todo-widget-daily-focus').textContent).toContain('完成季度评审');

    fireEvent.click(getByTestId('todo-widget-daily-focus-toggle'));
    expect(useLayoutStore.getState().productivity.dailyFocusCompleted).toBe(true);

    const input = getByTestId('todo-widget-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '整理会议纪要' } });
    fireEvent.submit(input.form!);

    expect(input.value).toBe('');
    const todos = useLayoutStore.getState().productivity.todos;
    expect(todos).toHaveLength(1);
    expect(todos[0].text).toBe('整理会议纪要');
    expect(todos[0].completed).toBe(false);

    fireEvent.click(getByTestId(`todo-widget-toggle-${todos[0].id}`));
    expect(useLayoutStore.getState().productivity.todos[0].completed).toBe(true);
    expect(getByTestId('todo-widget-count').textContent).toBe('1/1');
  });

  it('opens the todo tab in ProductivityDrawer and stops pointer-down bubbling', () => {
    const tabListener = vi.fn();
    window.addEventListener(PRODUCTIVITY_TAB_EVENT, tabListener);

    const parentMouseDown = vi.fn();
    const { getByTestId } = render(
      <div onMouseDown={parentMouseDown}>
        <TodoWidget id="todo-compact" />
      </div>,
    );

    const input = getByTestId('todo-widget-input');
    expect(input.className).toContain('no-drag');
    fireEvent.mouseDown(input);
    expect(parentMouseDown).not.toHaveBeenCalled();

    const openBtn = getByTestId('todo-widget-open-drawer');
    expect(openBtn.className).toContain('no-drag');
    fireEvent.mouseDown(openBtn);
    expect(parentMouseDown).not.toHaveBeenCalled();

    fireEvent.click(openBtn);
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(tabListener).toHaveBeenCalledTimes(1);
    expect((tabListener.mock.calls[0][0] as CustomEvent).detail).toBe('todo');

    window.removeEventListener(PRODUCTIVITY_TAB_EVENT, tabListener);
  });

  it('renders full (4×4) variant and sets containerType size with short-card density classes', () => {
    useLayoutStore.getState().setDailyFocus('完成季度评审');
    useLayoutStore.getState().addTodo('整理会议纪要');

    const wide = render(<TodoWidget id="todo-wide" />);
    const wideRoot = wide.getByTestId('todo-widget-wide');
    expect(wideRoot.style.containerType).toBe('size');
    expect(wide.getByTestId('todo-widget-input').className).toContain('cq-short:h-6');
    expect(wide.getByTestId('todo-widget-scroll')).toBeTruthy();

    act(() => {
      useLayoutStore.getState().changeVariant('todo-wide', 'full', 4, 4);
    });
    const fullRoot = wide.getByTestId('todo-widget-full');
    expect(fullRoot.style.containerType).toBe('size');
    expect(wide.getByTestId('todo-widget-daily-focus').textContent).toContain('完成季度评审');
    expect(wide.getByTestId('todo-widget-input').className).toContain('h-8');
  });
});
