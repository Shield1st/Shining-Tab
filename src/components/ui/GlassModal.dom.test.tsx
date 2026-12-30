// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GlassModal } from './GlassModal';
import { resetOverlayStackForTests } from '../../utils/overlayGuard';

describe('GlassModal', () => {
  beforeEach(() => {
    resetOverlayStackForTests();
  });

  afterEach(() => {
    cleanup();
    resetOverlayStackForTests();
    vi.restoreAllMocks();
  });

  it('renders nothing when closed', () => {
    render(
      <GlassModal open={false} onClose={vi.fn()} layer="add-shortcut-modal" title="测试弹窗">
        <div>内容</div>
      </GlassModal>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('exposes dialog ARIA attributes, labeled close button, Esc hint, and DESIGN §7.1 glass classes', () => {
    const onClose = vi.fn();
    render(
      <GlassModal
        open={true}
        onClose={onClose}
        layer="add-shortcut-modal"
        title="测试弹窗"
        footer={<button type="button">确定</button>}
      >
        <p>正文内容</p>
      </GlassModal>,
    );

    const dialog = screen.getByRole('dialog', { name: '测试弹窗' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    const heading = document.getElementById(labelledBy!);
    expect(heading?.textContent).toBe('测试弹窗');

    const closeBtn = screen.getByRole('button', { name: '关闭' });
    expect(closeBtn.getAttribute('title')).toBe('关闭');
    expect(screen.getByText('Esc')).toBeTruthy();

    const panel = dialog.querySelector('[data-glass-modal-panel]') as HTMLElement;
    expect(panel).toBeTruthy();
    expect(panel.className).toContain('bg-[var(--glass-bg-elevated)]');
    expect(panel.className).toContain('backdrop-blur-[length:var(--glass-blur)]');
    expect(panel.className).toContain('border-[var(--glass-border)]');
    expect(panel.className).toContain('rounded-[min(var(--widget-radius),24px)]');
    expect(panel.className).not.toContain('bg-white/85');
    expect(panel.className).not.toContain('dark:bg-zinc-900/80');

    // Escape closes modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Close button closes modal
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(2);

    // Backdrop click closes modal
    fireEvent.click(dialog.firstElementChild as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
