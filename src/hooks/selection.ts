import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { deleteSales } from '../db/sales';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { useMutation } from './data';

/** Multi-select state: long-press an item to start, tap to toggle, back button to exit. */
export function useSelection() {
  const [ids, setIds] = useState<string[]>([]);
  const active = ids.length > 0;

  const start = useCallback((id: string) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    setIds((cur) => (cur.includes(id) ? cur : [...cur, id]));
  }, []);
  const toggle = useCallback(
    (id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])),
    [],
  );
  const clear = useCallback(() => setIds([]), []);
  const setAll = useCallback((all: string[]) => setIds(all), []);

  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setIds([]);
        return true;
      });
      return () => sub.remove();
    }, [active]),
  );

  return { ids, active, count: ids.length, has: (id: string) => ids.includes(id), start, toggle, clear, setAll };
}

/** Asks for confirmation, then permanently deletes the given sales. */
export function useDeleteSales() {
  const t = useT();
  const mutate = useMutation();
  const askConfirm = useApp((s) => s.askConfirm);
  return useCallback(
    async (ids: string[], onDone?: () => void) => {
      const ok = await askConfirm({
        title: t('delete_sales_q', { n: ids.length }),
        message: t('delete_sales_text'),
        confirmLabel: t('delete'),
        destructive: true,
      });
      if (!ok) return false;
      const n = await mutate((db) => deleteSales(db, ids), (n) => t('sales_deleted', { n }));
      if (n !== undefined) onDone?.();
      return n !== undefined;
    },
    [t, mutate, askConfirm],
  );
}
