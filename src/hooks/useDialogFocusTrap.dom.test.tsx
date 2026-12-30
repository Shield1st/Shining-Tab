// @vitest-environment jsdom
import { useRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useDialogFocusTrap } from './useDialogFocusTrap';

function TrapHarness({
  active,
  paused = false,
  emptyDialog = false,
  showNestedModal = false,
}: {
  active: boolean;
  paused?: boolean;
  emptyDialog?: boolean;
  showNestedModal?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(containerRef, active, { paused });

  return (
    <div>
      <button type="button" data-testid="trigger-btn">
        触发器
      </button>
      <button type="button" data-testid="outside-btn">
        页面按钮
      </button>

      {active && (
        <div ref={containerRef} role="dialog" aria-modal="true" tabIndex={-1} data-testid="dialog">
          {!emptyDialog && (
            <>
              <button type="button" data-testid="first-btn">
                首个按钮
              </button>
              <button type="button" data-testid="middle-btn">
                中间按钮
              </button>
              <button type="button" data-testid="last-btn">
                末尾按钮
              </button>
            </>
          )}
        </div>
      )}

      {showNestedModal && (
        <div role="dialog" aria-modal="true" data-testid="nested-modal">
          <input data-testid="nested-input" />
        </div>
      )}
    </div>
  );
}

describe('useDialogFocusTrap', () => {
  afterEach(() => {
    cleanup();
  });

  it('moves focus inside dialog on open, wraps Tab and Shift+Tab, and restores focus to trigger on close', () => {
    const { rerender } = render(<TrapHarness active={false} />);
    const trigger = screen.getByTestId('trigger-btn');
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    rerender(<TrapHarness active={true} />);
    const first = screen.getByTestId('first-btn');
    const last = screen.getByTestId('last-btn');
    expect(document.activeElement).toBe(first);

    // Shift+Tab from first wraps to last
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab from last wraps to first
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    // Closing restores focus to original trigger
    rerender(<TrapHarness active={false} />);
    expect(document.activeElement).toBe(trigger);
  });

  it('focuses the container itself when no focusable children exist', () => {
    const { rerender } = render(<TrapHarness active={false} emptyDialog={true} />);
    const trigger = screen.getByTestId('trigger-btn');
    trigger.focus();

    rerender(<TrapHarness active={true} emptyDialog={true} />);
    const dialog = screen.getByTestId('dialog');
    expect(document.activeElement).toBe(dialog);

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(dialog);

    rerender(<TrapHarness active={false} emptyDialog={true} />);
    expect(document.activeElement).toBe(trigger);
  });

  it('suspends Tab trapping when paused without restoring focus, then resumes and restores original trigger on close', () => {
    const { rerender } = render(<TrapHarness active={false} />);
    const trigger = screen.getByTestId('trigger-btn');
    trigger.focus();

    // Open parent dialog
    rerender(<TrapHarness active={true} paused={false} showNestedModal={false} />);
    const first = screen.getByTestId('first-btn');
    const last = screen.getByTestId('last-btn');
    expect(document.activeElement).toBe(first);

    // Pause parent trap while nested modal opens
    rerender(<TrapHarness active={true} paused={true} showNestedModal={true} />);
    // Must NOT have restored focus to trigger
    expect(document.activeElement).not.toBe(trigger);

    const nestedInput = screen.getByTestId('nested-input');
    nestedInput.focus();
    expect(document.activeElement).toBe(nestedInput);

    // Tab while paused must NOT be intercepted or pull focus back into parent dialog
    const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tabEvent);
    expect(tabEvent.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(nestedInput);

    // Resume parent trap when nested modal closes
    rerender(<TrapHarness active={true} paused={false} showNestedModal={false} />);
    expect(screen.getByTestId('dialog').contains(document.activeElement)).toBe(true);

    // Tab wrapping works again
    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Closing parent dialog restores focus to the ORIGINAL trigger (not nested modal)
    rerender(<TrapHarness active={false} paused={false} showNestedModal={false} />);
    expect(document.activeElement).toBe(trigger);
  });
});
