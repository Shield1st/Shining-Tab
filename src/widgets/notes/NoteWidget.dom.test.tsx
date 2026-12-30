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

  it('binds separate cards by noteId with independent title, tint, content, checkboxes, and drawer deep-link', () => {
    const workId = useLayoutStore.getState().createNote({
      title: '工作会议',
      content: '- [ ] 准备演示文稿',
      tint: 'amber',
    });
    const studyId = useLayoutStore.getState().createNote({
      title: '学习清单',
      content: '- [ ] 复习算法题',
      tint: 'mint',
    });

    useLayoutStore.setState({
      pages: [
        [
          {
            i: 'card-work',
            x: 0,
            y: 0,
            w: 2,
            h: 2,
            type: 'note',
            data: { variant: 'default', noteId: workId },
          },
          {
            i: 'card-study',
            x: 2,
            y: 0,
            w: 4,
            h: 2,
            type: 'note',
            data: { variant: 'wide', noteId: studyId },
          },
        ],
      ],
    });

    const parentMouseDown = vi.fn();
    const view = render(
      <div onMouseDown={parentMouseDown}>
        <NoteWidget id="card-work" />
        <NoteWidget id="card-study" />
      </div>,
    );

    const workCard = view.getByTestId('note-widget-compact');
    const studyCard = view.getByTestId('note-widget-wide');
    expect(workCard.getAttribute('data-note-id')).toBe(workId);
    expect(workCard.getAttribute('data-note-tint')).toBe('amber');
    expect(studyCard.getAttribute('data-note-id')).toBe(studyId);
    expect(studyCard.getAttribute('data-note-tint')).toBe('mint');

    // Inline title editing on card 1 does not affect card 2 and stops pointer bubbling
    const titles = view.getAllByTestId('note-widget-title') as HTMLInputElement[];
    expect(titles[0].value).toBe('工作会议');
    expect(titles[1].value).toBe('学习清单');
    expect(titles[0].className).toContain('no-drag');
    fireEvent.mouseDown(titles[0]);
    expect(parentMouseDown).not.toHaveBeenCalled();

    fireEvent.change(titles[0], { target: { value: '产品周会' } });
    expect(titles[0].value).toBe('产品周会');
    expect(titles[1].value).toBe('学习清单');

    // Tint picker opens with 5 swatches, all with no-drag and stopPointer
    const tintTriggers = view.getAllByTestId('note-widget-tint-trigger');
    expect(tintTriggers[0].className).toContain('no-drag');
    fireEvent.mouseDown(tintTriggers[0]);
    expect(parentMouseDown).not.toHaveBeenCalled();
    fireEvent.click(tintTriggers[0]);

    expect(view.getByTestId('note-widget-tint-picker')).toBeTruthy();
    const roseBtn = view.getByTestId('note-widget-tint-rose');
    expect(roseBtn.className).toContain('no-drag');
    fireEvent.mouseDown(roseBtn);
    expect(parentMouseDown).not.toHaveBeenCalled();
    fireEvent.click(roseBtn);

    expect(workCard.getAttribute('data-note-tint')).toBe('rose');
    expect(studyCard.getAttribute('data-note-tint')).toBe('mint');

    // Toggling checkbox in card 1 leaves card 2 untouched
    const checkboxes = view.getAllByTestId('note-widget-checkbox-0');
    fireEvent.click(checkboxes[0]);
    const items = useLayoutStore.getState().productivity.noteItems;
    expect(items.find((n) => n.id === workId)?.content).toBe('- [x] 准备演示文稿');
    expect(items.find((n) => n.id === studyId)?.content).toBe('- [ ] 复习算法题');

    // Deep-linking from card 1 selects workId as activeNoteId and opens drawer
    const openBtns = view.getAllByTestId('note-widget-open-drawer');
    fireEvent.click(openBtns[0]);
    expect(useLayoutStore.getState().isProductivityOpen).toBe(true);
    expect(useLayoutStore.getState().productivity.activeNoteId).toBe(workId);
  });
});
