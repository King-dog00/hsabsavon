import { useCallback } from 'react';
import { I18nManager, Platform } from 'react-native';
import type { Language } from '../db/settings';
import { AppError } from '../db/types';
import { useApp } from '../store/app';
import { ar } from './ar';
import { en, type TKey } from './en';
import { fr } from './fr';

export type { TKey };

const dictionaries: Record<Language, Record<TKey, string>> = { en, fr, ar };

export const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'ar', label: 'العربية' },
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];

export function translate(lang: Language, key: TKey, params?: Record<string, string | number>): string {
  let s = dictionaries[lang]?.[key] ?? en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function useT() {
  const lang = useApp((s) => s.settings.language);
  return useCallback(
    (key: TKey, params?: Record<string, string | number>) => translate(lang, key, params),
    [lang],
  );
}

export function errorMessage(lang: Language, e: unknown): string {
  if (e instanceof AppError && e.code in en) return translate(lang, e.code as TKey);
  console.warn(e);
  return translate(lang, 'err_db');
}

/**
 * Layout direction handled in JS so switching to Arabic applies instantly without restarting.
 * If the native layer is already RTL (device in Arabic) it flips rows by itself, so we only flip
 * when the wanted direction differs from the native one.
 */
export function useDirection() {
  const lang = useApp((s) => s.settings.language);
  const rtl = lang === 'ar';
  const nativeRTL = Platform.OS === 'web' ? false : !!I18nManager.isRTL;
  const flip = rtl !== nativeRTL;
  return {
    rtl,
    row: (flip ? 'row-reverse' : 'row') as 'row' | 'row-reverse',
    textAlign: (flip ? 'right' : 'left') as 'left' | 'right',
    alignStart: (flip ? 'flex-end' : 'flex-start') as 'flex-start' | 'flex-end',
    writingDirection: (rtl ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
  };
}
