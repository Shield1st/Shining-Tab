// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLayoutStore } from '../store/layoutStore';
import { AddShortcutModal, SHORTCUT_HTML_MAX_BYTES, SHORTCUT_HTML_TIMEOUT_MS } from './AddShortcutModal';

const { fetchBestShortcutIconMock } = vi.hoisted(() => ({
  fetchBestShortcutIconMock: vi.fn(),
}));

vi.mock('../utils/shortcutHelpers', async (importOriginal) => {
  const original = await importOriginal<typeof import('../utils/shortcutHelpers')>();
  return {
    ...original,
    fetchBestShortcutIcon: fetchBestShortcutIconMock,
  };
});

const initialLayoutState = useLayoutStore.getState();

describe('AddShortcutModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLayoutStore.setState(
      {
        ...initialLayoutState,
        isAddShortcutOpen: true,
        editingWidgetId: null,
        editingFolderShortcut: null,
        pendingAddPosition: null,
        pendingShortcutData: null,
      },
      true,
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('aborts active icon and HTML fetches when the modal closes', async () => {
    let iconSignal: AbortSignal | undefined;
    fetchBestShortcutIconMock.mockImplementation((_url: string, _pref: unknown, signal?: AbortSignal) => {
      iconSignal = signal;
      return new Promise<string | null>(() => undefined);
    });

    render(<AddShortcutModal />);
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput, { target: { value: 'https://slow.example.com' } });
    fireEvent.blur(urlInput);

    expect(fetchBestShortcutIconMock).toHaveBeenCalledTimes(1);
    expect(iconSignal?.aborted).toBe(false);

    // Click backdrop to close modal.
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog.firstElementChild!);

    expect(iconSignal?.aborted).toBe(true);
    expect(useLayoutStore.getState().isAddShortcutOpen).toBe(false);
  });

  it('ignores stale responses when a newer metadata fetch starts', async () => {
    const firstIcon = Promise.withResolvers<string | null>();
    const secondIcon = Promise.withResolvers<string | null>();

    fetchBestShortcutIconMock
      .mockImplementationOnce(() => firstIcon.promise)
      .mockImplementationOnce(() => secondIcon.promise);

    const fetchMock = vi.fn(async (input: string) => {
      if (input.includes('second.example')) {
        return new Response('<html><head><title>Second Site</title></head></html>', { status: 200 });
      }
      return new Response('<html><head><title>First Site</title></head></html>', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AddShortcutModal />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');

    fireEvent.change(urlInput, { target: { value: 'https://first.example' } });
    fireEvent.blur(urlInput);

    fireEvent.change(urlInput, { target: { value: 'https://second.example' } });
    fireEvent.blur(urlInput);

    secondIcon.resolve('data:image/png;base64,SECOND');
    await waitFor(() => {
      expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Second Site');
    });

    // Resolve stale first request later; it must not overwrite the newer title.
    firstIcon.resolve('data:image/png;base64,FIRST');
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Second Site');
  });

  it('falls back to hostname title when HTML fetch returns non-OK or oversized body', async () => {
    fetchBestShortcutIconMock.mockResolvedValue(null);

    // Non-OK status -> hostname fallback.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html><head><title>502 Error</title></head></html>', { status: 502 })),
    );

    const { unmount } = render(<AddShortcutModal />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput, { target: { value: 'https://www.github.com' } });
    fireEvent.blur(urlInput);

    await waitFor(() => {
      expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Github');
    });
    unmount();

    // Oversized Content-Length -> hostname fallback without reading huge body.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('<html><head><title>Huge Page</title></head></html>', {
            status: 200,
            headers: { 'content-length': String(SHORTCUT_HTML_MAX_BYTES + 1) },
          }),
      ),
    );

    render(<AddShortcutModal />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    const urlInput2 = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput2, { target: { value: 'https://docs.example.com' } });
    fireEvent.blur(urlInput2);

    await waitFor(() => {
      expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Docs');
    });
  });

  it('falls back to hostname title when HTML fetch times out', async () => {
    vi.useFakeTimers();
    fetchBestShortcutIconMock.mockResolvedValue(null);

    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('Aborted', 'AbortError')),
              { once: true },
            );
          }),
      ),
    );

    render(<AddShortcutModal />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    const urlInput = screen.getByPlaceholderText('例如: bilibili.com');
    fireEvent.change(urlInput, { target: { value: 'https://hung.example.com' } });
    fireEvent.blur(urlInput);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SHORTCUT_HTML_TIMEOUT_MS + 50);
    });

    expect((screen.getByPlaceholderText('网站标题') as HTMLInputElement).value).toBe('Hung');
  });
});
