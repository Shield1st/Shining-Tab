// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useLayoutStore } from '../../store/layoutStore';
import { DEFAULT_PRODUCTIVITY_STATE } from '../../store/migrations';
import { PRODUCTIVITY_TAB_EVENT } from '../../components/productivityNavigation';
import { NoteWidget } from './NoteWidget';

function resetStore() {
  useLayoutStore.setState({
    pages: [
      [
        { i: 'note-compact', x: 0, y: 0, w: 2, h: 2, type: 'note', data: { variant: 'default' } },
        { i: 'note-wide', x: 2, y: 0, w: 4, h: 2, type: 'note', data: { variant: 'wide' } },
      ],
    ],
    currentPage: 0,
    isEditMode: false,
    isProductivityOpen: false,
    productivity: {
      ...DEFAULT_PRODUCTIVITY_STATE,
      notes: '',
      pomodoro: { ...DEFAULT_PRODUCTIVITY_STATE.pomodoro },
    },
  });
}

describe('NoteWidget', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders compact (2×2) and wide (4×2) variants and updates store on live typing', () => {
    const view = render(<NoteWidget id="note-compact" />);
    expect(view.getByTestId('note-widget-compact')).toBeTruthy();
    expect(view.getByTestId('note-widget-summary').textContent).toBe('0 字');

    const textarea = view.getByTestId('note-widget-textarea') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '明天记得带伞' } });

    expect(useLayoutStore.getState().productivity.notes).toBe('明天记得带伞');
    expect(view.getByTestId('note-widget-summary').textContent).toBe('6 字');

    act(() => {
      useLayoutStore.getState().changeVariant('note-compact', 'wide', 4, 2);
    });
    expect(view.getByTestId('note-widget-wide')).toBeTruthy();
  });

  it('parses Markdown checkboxes and toggles them via toggleNoteCheckbox in wide and compact modes', () => {
    useLayoutStore.getState().setNotes('周报草稿\n- [ ] 同步设计稿\n- [x] 修复回归');

    const { getByTestId } = render(<NoteWidget id="note-wide" />);
    expect(getByTestId('note-widget-wide')).toBeTruthy();
    expect(getByTestId('note-widget-summary').textContent).toBe('清单 1/2');
    expect(getByTestId('note-widget-checklist')).toBeTruthy();

    fireEvent.click(getByTestId('note-widget-checkbox-1'));
    expect(useLayoutStore.getState().productivity.notes).toBe(
      '周报草稿\n- [x] 同步设计稿\n- [x] 修复回归',
    );
    expect(getByTestId('note-widget-summary').textContent).toBe('清单 2/2');
  });

  it('opens the notes tab in ProductivityDrawer and stops pointer-down bubbling', () => {
    const tabListener = vi.fn();
    window.addEventListener(PRODUCTIVITY_TAB_EVENT, tabListener);

    const parentMouseDown = vi.fn();
    const { getByTestId } = render(
      <div onMouseDown={parentMouseDown}>
        <NoteWidget id="note-compact" />
      </div>,
    );

    const textarea = getByTestId('note-widget-textarea');
    expect(textarea.className).toContain('no-drag');
    fireEvent.mouseDown(textarea);
    expect(parentMouseDown).not.toHaveBeenCalled();

    const openBtn = getByTestId('note-widget-open-drawer');
    expect(openBtn.className).toContain('no-drag');
    fireEvent.mouseDown(openBtn);
    expect(parentMouseDown).not.toHaveBeenCalled();

    fireEvent.click(openBtn);
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(tabListener).toHaveBeenCalledTimes(1);
    expect((tabListener.mock.calls[0][0] as CustomEvent).detail).toBe('notes');

    window.removeEventListener(PRODUCTIVITY_TAB_EVENT, tabListener);
  });

  it('supports compact single-pane mode toggle on short cards and renders full (4×4) variant', () => {
    useLayoutStore.getState().setNotes('会议笔记\n- [ ] 检查清单\n- [x] 已完成');

    const view = render(<NoteWidget id="note-compact" />);
    const compactRoot = view.getByTestId('note-widget-compact');
    expect(compactRoot.style.containerType).toBe('size');

    // Editor-first on short cards: checklist hidden under cq-note-single until toggled
    const toggleBtn = view.getByTestId('note-widget-mode-toggle');
    expect(toggleBtn.className).toContain('cq-note-single:flex');
    expect(view.getByTestId('note-widget-checklist').className).toContain('cq-note-single:hidden');

    fireEvent.click(toggleBtn);
    expect(view.getByTestId('note-widget-textarea').className).toContain('cq-note-single:hidden');
    expect(view.getByTestId('note-widget-checklist').className).toContain('cq-note-single:flex-1');

    act(() => {
      useLayoutStore.getState().changeVariant('note-compact', 'full', 4, 4);
    });
    const fullRoot = view.getByTestId('note-widget-full');
    expect(fullRoot.style.containerType).toBe('size');
    expect(view.getByTestId('note-widget-textarea')).toBeTruthy();
    expect(view.getByTestId('note-widget-checklist')).toBeTruthy();
    expect(view.queryByTestId('note-widget-mode-toggle')).toBeNull();
  });
});
