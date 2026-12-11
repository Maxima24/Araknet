import { create } from "zustand";

/* App-wide UI state: the busy lock that prevents any double-send, the toast,
   the sidebar, and the unread-receipts counter behind the bell (it only ever
   counts real settled answers the user hasn't viewed yet). Reads via
   useAppStore.getState() are synchronous, so async handlers always see the
   current lock, never a stale render's. */

interface AppState {
  busy: boolean;
  setBusy: (busy: boolean) => void;
  toastText: string;
  toastShown: boolean;
  showToast: (text: string) => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
  unread: number;
  addUnread: () => void;
  clearUnread: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useAppStore = create<AppState>((set) => ({
  busy: false,
  setBusy: (busy) => set({ busy }),
  toastText: "",
  toastShown: false,
  showToast: (text) => {
    set({ toastText: text, toastShown: true });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ toastShown: false }), 2200);
  },
  collapsed: false,
  toggleCollapsed: () => set((s) => ({ collapsed: !s.collapsed })),
  unread: 0,
  addUnread: () => set((s) => ({ unread: s.unread + 1 })),
  clearUnread: () => set({ unread: 0 }),
}));
