import { create } from 'zustand';
import { getDb } from '../db/client';
import { DEFAULT_SETTINGS, saveSetting, type AppSettings } from '../db/settings';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastMsg {
  id: number;
  message: string;
  kind: ToastKind;
}

export interface ConfirmRequest {
  title: string;
  message?: string;
  confirmLabel?: string;
  destructive?: boolean;
  resolve: (ok: boolean) => void;
}

export interface Account {
  email: string;
}

interface AppState {
  settings: AppSettings;
  account: Account | null;
  setAccount: (a: Account | null) => void;
  /** Incremented after every write so screens re-query and stay in sync. */
  version: number;
  toast: ToastMsg | null;
  confirm: ConfirmRequest | null;
  setSettings: (s: AppSettings) => void;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
  bump: () => void;
  showToast: (message: string, kind?: ToastKind) => void;
  hideToast: () => void;
  askConfirm: (req: Omit<ConfirmRequest, 'resolve'>) => Promise<boolean>;
  closeConfirm: (ok: boolean) => void;
}

let toastId = 0;

export const useApp = create<AppState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  account: null,
  setAccount: (account) => set({ account }),
  version: 0,
  toast: null,
  confirm: null,
  setSettings: (settings) => set({ settings }),
  updateSetting: async (key, value) => {
    set({ settings: { ...get().settings, [key]: value } });
    await saveSetting(getDb(), key, value);
  },
  bump: () => set({ version: get().version + 1 }),
  showToast: (message, kind = 'success') => set({ toast: { id: ++toastId, message, kind } }),
  hideToast: () => set({ toast: null }),
  askConfirm: (req) =>
    new Promise<boolean>((resolve) => {
      get().confirm?.resolve(false);
      set({ confirm: { ...req, resolve } });
    }),
  closeConfirm: (ok) => {
    const c = get().confirm;
    set({ confirm: null });
    c?.resolve(ok);
  },
}));
