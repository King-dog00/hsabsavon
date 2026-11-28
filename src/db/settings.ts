import type { DB } from './driver';

export type Language = 'ar' | 'fr' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  shopName: string;
  currency: string; // currency symbol shown next to amounts, e.g. DH, MAD, €
  language: Language;
  theme: ThemeMode;
  onboarded: boolean;
  /** 'cart': taps fill a basket with total and change, then one confirm. 'instant': each tap is a sale. */
  sellMode: SellMode;
  /** Upload a copy online automatically when signed in and the internet is available. */
  autoBackup: boolean;
  lastCloudBackup: number | null;
}

export type SellMode = 'cart' | 'instant';

export const DEFAULT_SETTINGS: AppSettings = {
  shopName: '',
  currency: 'DH',
  language: 'ar',
  theme: 'system',
  onboarded: false,
  sellMode: 'cart',
  autoBackup: true,
  lastCloudBackup: null,
};

export async function loadSettings(db: DB): Promise<AppSettings> {
  const rows = await db.all<{ key: string; value: string }>('SELECT key, value FROM settings');
  const out: AppSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    try {
      const v = JSON.parse(r.value);
      if (r.key in out) (out as unknown as Record<string, unknown>)[r.key] = v;
    } catch {
      // ignore malformed values and keep the default
    }
  }
  return out;
}

export async function saveSetting<K extends keyof AppSettings>(db: DB, key: K, value: AppSettings[K]) {
  await db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
    key,
    JSON.stringify(value),
  ]);
}
