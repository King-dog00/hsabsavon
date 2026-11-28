import { useCallback, useEffect, useRef, useState } from 'react';
import { getDb } from '../db/client';
import type { DB } from '../db/driver';
import { errorMessage } from '../i18n';
import { useApp } from '../store/app';
import { formatMoney } from '../utils/format';

/** Runs a read query and re-runs it automatically after any write (store version bump). */
export function useQuery<T>(fn: (db: DB) => Promise<T>, deps: unknown[]) {
  const version = useApp((s) => s.version);
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let alive = true;
    fnRef
      .current(getDb())
      .then((d) => {
        if (alive) {
          setData(d);
          setError(null);
        }
      })
      .catch((e) => {
        if (alive) setError(e);
        console.warn(e);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps]);

  return { data, error, loading: data === undefined && !error };
}

/**
 * Wraps a write: runs it, refreshes every screen, and shows a toast.
 * Returns the result, or undefined when it failed (the error toast is already shown).
 */
export function useMutation() {
  const bump = useApp((s) => s.bump);
  const showToast = useApp((s) => s.showToast);
  const lang = useApp((s) => s.settings.language);
  return useCallback(
    async <T>(fn: (db: DB) => Promise<T>, success?: string | ((r: T) => string)): Promise<T | undefined> => {
      try {
        const r = await fn(getDb());
        bump();
        if (success) showToast(typeof success === 'function' ? success(r) : success, 'success');
        return r;
      } catch (e) {
        showToast(errorMessage(lang, e), 'error');
        return undefined;
      }
    },
    [bump, showToast, lang],
  );
}

export function useMoney() {
  const currency = useApp((s) => s.settings.currency);
  const lang = useApp((s) => s.settings.language);
  return useCallback((cents: number) => formatMoney(cents, currency, lang), [currency, lang]);
}
