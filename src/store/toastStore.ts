import { create } from 'zustand';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

interface ToastState {
  toasts: ToastItem[];
  push: (message: string, tone: ToastItem['tone']) => void;
  remove: (id: number) => void;
}

const MAX_TOASTS = 3;
const TOAST_MS = 3000;

let nextId = 1;

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  push: (message, tone) => {
    const id = nextId++;
    set((state) => ({ toasts: [...state.toasts, { id, message, tone }].slice(-MAX_TOASTS) }));
    window.setTimeout(() => get().remove(id), TOAST_MS);
  },
  remove: (id) => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),
}));

export const toast = (message: string, options: { tone?: ToastItem['tone'] } = {}) =>
  useToastStore.getState().push(message, options.tone ?? 'info');
