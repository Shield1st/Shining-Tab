// @vitest-environment jsdom
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useDismissibleLayer } from './useDismissibleLayer';
import { resetOverlayStackForTests } from '../utils/overlayGuard';

describe('useDismissibleLayer', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('toggles cleanly on trigger click without closing and reopening, and dismisses on outside mousedown or Escape', () => {
    function MenuHarness() {
      const [open, setOpen] = useState(false);
      const containerRef = useRef<HTMLDivElement>(null);
      const triggerRef = useRef<HTMLButtonElement>(null);

      useDismissibleLayer({
        open,
        layer: 'add-widget-menu',
        containerRef,
        triggerRef,
        onDismiss: () => setOpen(false),
      });

      return (
        <div>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <button
            ref={triggerRef}
            type="button"
            data-testid="trigger"
            onClick={() => setOpen((prev) => !prev)}
          >
            Toggle
          </button>
          {open && (
            <div ref={containerRef} data-testid="menu">
              <button type="button" data-testid="menu-item">
                Item
              </button>
            </div>
          )}
        </div>
      );
    }

    render(<MenuHarness />);

    const trigger = screen.getByTestId('trigger');
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
    expect(screen.getByTestId('menu')).toBeTruthy();

    // Clicking inside menu keeps it open
    fireEvent.mouseDown(screen.getByTestId('menu-item'));
    expect(screen.getByTestId('menu')).toBeTruthy();

    // Clicking trigger again (mousedown + click) closes menu instead of reopening it
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByTestId('menu')).toBeNull();

    // Reopen and dismiss via outside mousedown
    fireEvent.mouseDown(trigger);
    fireEvent.click(trigger);
    expect(screen.getByTestId('menu')).toBeTruthy();

    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByTestId('menu')).toBeNull();

    // Reopen and dismiss via Escape
    fireEvent.click(trigger);
    expect(screen.getByTestId('menu')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('menu')).toBeNull();
  });

  it('routes Escape strictly to the topmost active layer in stack order', () => {
    const onDismissParent = vi.fn();
    const onDismissChild = vi.fn();

    function StackedHarness({ childOpen }: { childOpen: boolean }) {
      useDismissibleLayer({
        open: true,
        layer: 'settings-panel',
        onDismiss: onDismissParent,
        dismissOnOutsideClick: false,
      });

      useDismissibleLayer({
        open: childOpen,
        layer: 'current-wallpaper-menu',
        onDismiss: onDismissChild,
        dismissOnOutsideClick: false,
      });

      return <div data-testid="stacked" />;
    }

    const { rerender } = render(<StackedHarness childOpen={true} />);

    // First Escape dismisses only the higher-priority child layer
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismissChild).toHaveBeenCalledTimes(1);
    expect(onDismissParent).not.toHaveBeenCalled();

    // After child closes, next Escape dismisses parent
    rerender(<StackedHarness childOpen={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismissParent).toHaveBeenCalledTimes(1);
  });
});
