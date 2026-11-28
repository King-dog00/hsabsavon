import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { Platform } from 'react-native';
import { recordSale } from '../db/sales';
import type { ProductWithCategory } from '../db/types';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { cartTotal, useCart } from '../store/cart';
import { formatMoney } from '../utils/format';
import { useMutation } from './data';

function haptic(ok: boolean) {
  if (Platform.OS === 'web') return;
  Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(
    () => undefined,
  );
}

/**
 * Sell button behaviour. In basket mode (default) the product is added to the basket;
 * in instant mode a sale is recorded right away.
 */
export function useSell() {
  const mutate = useMutation();
  const t = useT();
  const mode = useApp((s) => s.settings.sellMode);
  const showToast = useApp((s) => s.showToast);
  const add = useCart((s) => s.add);
  return useCallback(
    async (p: ProductWithCategory, qty: number) => {
      if (mode === 'cart') {
        const ok = add(p, qty);
        if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        if (!ok) {
          haptic(false);
          showToast(t('err_insufficient_stock'), 'error');
        }
        return ok;
      }
      const id = await mutate(
        (db) => recordSale(db, [{ productId: p.id, quantity: qty }]),
        t('sold_toast', { qty, name: p.name }),
      );
      haptic(!!id);
      return !!id;
    },
    [mutate, t, mode, add, showToast],
  );
}

/** Records the whole basket as one sale (one customer), then empties it. */
export function useCheckout() {
  const mutate = useMutation();
  const t = useT();
  const currency = useApp((s) => s.settings.currency);
  const lang = useApp((s) => s.settings.language);
  return useCallback(async () => {
    const { lines, received, clear } = useCart.getState();
    if (lines.length === 0) return false;
    const total = cartTotal(lines);
    const change = received !== null && received >= total ? received - total : null;
    const id = await mutate(
      (db) => recordSale(db, lines.map((l) => ({ productId: l.productId, quantity: l.qty }))),
      change !== null && change > 0
        ? t('sale_done_change', { change: formatMoney(change, currency, lang) })
        : t('sale_done'),
    );
    haptic(!!id);
    if (id) clear();
    return !!id;
  }, [mutate, t, currency, lang]);
}
