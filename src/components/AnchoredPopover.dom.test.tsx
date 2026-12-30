// @vitest-environment jsdom
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AnchoredPopover } from './AnchoredPopover';
import { computeAnchoredPosition } from '../utils/popoverPosition';
import {
  OVERLAY_PRIORITY,
  OVERLAY_Z_INDEX,
  Z_INDEX,
  resetOverlayStackForTests,
} from '../utils/overlayGuard';

function mockRect(rect: Partial<DOMRect>): DOMRect {
  const top = rect.top ?? 0;
  const left = rect.left ?? 0;
  const width = rect.width ?? 0;
  const height = rect.height ?? 0;
  const right = rect.right ?? left + width;
  const bottom = rect.bottom ?? top + height;
  return {
    top,
    left,
    right,
    bottom,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

describe('Z_INDEX and OVERLAY_Z_INDEX scale', () => {
  it('orders all overlay layers monotonically with OVERLAY_PRIORITY and keeps Toaster on top', () => {
    expect(Z_INDEX.wallpaper).toBeLessThan(Z_INDEX.gridItem);
    expect(Z_INDEX.gridItem).toBeLessThan(Z_INDEX.gridItemEdit);
    expect(Z_INDEX.gridItemEdit).toBeLessThan(Z_INDEX.fixedChrome);
    expect(Z_INDEX.fixedChrome).toBeLessThan(Z_INDEX.folderPanel);
    expect(Z_INDEX.folderPanel).toBeLessThan(Z_INDEX.drawer);
    expect(Z_INDEX.drawer).toBeLessThan(Z_INDEX.modal);
    expect(Z_INDEX.modal).toBeLessThan(Z_INDEX.dialog);
    expect(Z_INDEX.dialog).toBeLessThan(Z_INDEX.popover);
    expect(Z_INDEX.popover).toBeLessThan(Z_INDEX.workspaceMetaPopover);
    expect(Z_INDEX.workspaceMetaPopover).toBeLessThan(Z_INDEX.addWidgetMenu);
    expect(Z_INDEX.addWidgetMenu).toBeLessThan(Z_INDEX.contextMenu);
    expect(Z_INDEX.contextMenu).toBeLessThan(Z_INDEX.contextSubmenu);
    expect(Z_INDEX.contextSubmenu).toBeLessThan(Z_INDEX.commandPalette);
    expect(Z_INDEX.commandPalette).toBeLessThan(Z_INDEX.dragOverlay);
    expect(Z_INDEX.dragOverlay).toBeLessThan(Z_INDEX.toast);

    expect(OVERLAY_Z_INDEX['search-suggestions']).toBe(Z_INDEX.popover);
    expect(OVERLAY_Z_INDEX['wallpaper-controls-menu']).toBe(Z_INDEX.popover);
    expect(OVERLAY_Z_INDEX['workspace-meta-popover']).toBe(Z_INDEX.workspaceMetaPopover);

    const layers = Object.keys(OVERLAY_PRIORITY) as Array<keyof typeof OVERLAY_PRIORITY>;
    for (const a of layers) {
      for (const b of layers) {
        if (OVERLAY_PRIORITY[a] > OVERLAY_PRIORITY[b]) {
          expect(OVERLAY_Z_INDEX[a]).toBeGreaterThan(OVERLAY_Z_INDEX[b]);
        }
      }
    }
  });
});

describe('computeAnchoredPosition', () => {
  const viewport = { width: 1280, height: 800 };

  it('positions bottom-end aligned to anchor right edge and bottom + offset', () => {
    const pos = computeAnchoredPosition(
      { top: 40, bottom: 80, left: 820, right: 900, width: 80, height: 40 },
      { width: 256, height: 220 },
      viewport,
      { placement: 'bottom-end', offset: 8, viewportPadding: 12 },
    );
    expect(pos).toEqual({ top: 88, left: 644 });
  });

  it('positions bottom-start aligned to anchor left edge', () => {
    const pos = computeAnchoredPosition(
      { top: 100, bottom: 132, left: 200, right: 260, width: 60, height: 32 },
      { width: 180, height: 140 },
      viewport,
      { placement: 'bottom-start', offset: 6, viewportPadding: 12 },
    );
    expect(pos).toEqual({ top: 138, left: 200 });
  });

  it('clamps horizontal overflow within viewportPadding on left and right edges', () => {
    const leftClamped = computeAnchoredPosition(
      { top: 40, bottom: 72, left: 10, right: 42, width: 32, height: 32 },
      { width: 200, height: 120 },
      viewport,
      { placement: 'bottom-end', offset: 6, viewportPadding: 12 },
    );
    expect(leftClamped.left).toBe(12);

    const rightClamped = computeAnchoredPosition(
      { top: 40, bottom: 72, left: 1200, right: 1260, width: 60, height: 32 },
      { width: 240, height: 120 },
      viewport,
      { placement: 'bottom-start', offset: 6, viewportPadding: 12 },
    );
    expect(rightClamped.left).toBe(1280 - 12 - 240);
  });

  it('flips vertically above anchor when bottom placement overflows viewport', () => {
    const pos = computeAnchoredPosition(
      { top: 720, bottom: 752, left: 400, right: 440, width: 40, height: 32 },
      { width: 160, height: 180 },
      viewport,
      { placement: 'bottom-end', offset: 6, viewportPadding: 12 },
    );
    expect(pos.top).toBe(720 - 6 - 180);
  });

  it('centers horizontally for bottom-center and top-center placements and clamps near edges', () => {
    const centeredBelow = computeAnchoredPosition(
      { top: 24, bottom: 64, left: 440, right: 840, width: 400, height: 40 },
      { width: 308, height: 340 },
      viewport,
      { placement: 'bottom-center', offset: 12, viewportPadding: 12 },
    );
    expect(centeredBelow).toEqual({ top: 76, left: 486 });

    const centeredAboveClamped = computeAnchoredPosition(
      { top: 720, bottom: 760, left: 10, right: 110, width: 100, height: 40 },
      { width: 308, height: 340 },
      viewport,
      { placement: 'top-center', offset: 12, viewportPadding: 12 },
    );
    expect(centeredAboveClamped).toEqual({ top: 368, left: 12 });
  });
});

describe('AnchoredPopover', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('renders into document.body via portal, anchors to trigger, and repositions on resize/scroll', () => {
    let anchorTop = 100;
    let anchorRight = 600;

    function Harness() {
      const anchorRef = useRef<HTMLButtonElement>(null);
      const [open, setOpen] = useState(true);
      return (
        <div data-testid="transformed-parent" style={{ transform: 'translate3d(10px, 10px, 0)' }}>
          <button
            ref={(el) => {
              anchorRef.current = el;
              if (el) {
                el.getBoundingClientRect = () =>
                  mockRect({
                    top: anchorTop,
                    bottom: anchorTop + 32,
                    left: anchorRight - 80,
                    right: anchorRight,
                    width: 80,
                    height: 32,
                  });
              }
            }}
            type="button"
            data-testid="trigger"
            onClick={() => setOpen((v) => !v)}
          >
            Trigger
          </button>
          <AnchoredPopover
            open={open}
            anchorRef={anchorRef}
            onClose={() => setOpen(false)}
            layer="widget-appearance-popover"
            placement="bottom-end"
            offset={6}
            testId="test-popover"
          >
            <div>Menu Item</div>
          </AnchoredPopover>
        </div>
      );
    }

    render(<Harness />);

    const popover = screen.getByTestId('test-popover');
    const transformedParent = screen.getByTestId('transformed-parent');

    // Portaled directly into document.body, outside transformed ancestor
    expect(popover.parentElement).toBe(document.body);
    expect(transformedParent.contains(popover)).toBe(false);
    expect(popover.style.position).toBe('fixed');
    expect(popover.style.zIndex).toBe(String(OVERLAY_Z_INDEX['widget-appearance-popover']));

    // Mock popover dimensions and trigger resize -> repositions accurately
    popover.getBoundingClientRect = () => mockRect({ width: 160, height: 120 });
    fireEvent(window, new Event('resize'));
    expect(popover.style.top).toBe('138px');
    expect(popover.style.left).toBe('440px');

    // Move anchor and trigger scroll -> repositions again
    anchorTop = 220;
    anchorRight = 900;
    fireEvent(window, new Event('scroll'));
    expect(popover.style.top).toBe('258px');
    expect(popover.style.left).toBe('740px');
  });

  it('dismisses on outside mousedown and Escape, while exempting clicks on anchor and inside popover', () => {
    const onClose = vi.fn();

    function Harness() {
      const anchorRef = useRef<HTMLButtonElement>(null);
      return (
        <div>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <button ref={anchorRef} type="button" data-testid="trigger">
            Trigger
          </button>
          <AnchoredPopover
            open
            anchorRef={anchorRef}
            onClose={onClose}
            layer="add-widget-menu"
            testId="test-popover"
          >
            <button type="button" data-testid="inside-item">
              Inside
            </button>
          </AnchoredPopover>
        </div>
      );
    }

    render(<Harness />);

    // Clicking inside popover does NOT close
    fireEvent.mouseDown(screen.getByTestId('inside-item'));
    expect(onClose).not.toHaveBeenCalled();

    // Clicking anchor trigger does NOT close via outside-click listener
    fireEvent.mouseDown(screen.getByTestId('trigger'));
    expect(onClose).not.toHaveBeenCalled();

    // Clicking outside closes
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Pressing Escape closes via overlayGuard
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('tracks anchor width on mount and resize when matchAnchorWidth is enabled', () => {
    let anchorWidth = 480;

    function Harness() {
      const anchorRef = useRef<HTMLDivElement>(null);
      return (
        <div>
          <div
            ref={(el) => {
              anchorRef.current = el;
              if (el) {
                el.getBoundingClientRect = () =>
                  mockRect({
                    top: 120,
                    bottom: 164,
                    left: 300,
                    right: 300 + anchorWidth,
                    width: anchorWidth,
                    height: 44,
                  });
              }
            }}
            data-testid="search-pill-anchor"
          />
          <AnchoredPopover
            open
            anchorRef={anchorRef}
            onClose={() => {}}
            layer="search-suggestions"
            placement="bottom-start"
            offset={8}
            matchAnchorWidth
            testId="matched-popover"
          >
            <div>Suggestion</div>
          </AnchoredPopover>
        </div>
      );
    }

    render(<Harness />);
    const popover = screen.getByTestId('matched-popover');
    expect(popover.style.width).toBe('480px');
    expect(popover.getAttribute('data-overlay-layer')).toBe('search-suggestions');
    expect(popover.style.zIndex).toBe(String(Z_INDEX.popover));

    anchorWidth = 620;
    fireEvent(window, new Event('resize'));
    expect(popover.style.width).toBe('620px');
  });

  it('uses custom onEscape handler separately from outside-click onClose', () => {
    const onClose = vi.fn();
    const onEscape = vi.fn();

    render(
      <div>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <AnchoredPopover
          open
          onClose={onClose}
          onEscape={onEscape}
          layer="search-engine-menu"
          testId="custom-escape-popover"
        >
          <div>Item</div>
        </AnchoredPopover>
      </div>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
