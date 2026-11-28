import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { ProductWithCategory } from '../db/types';
import { useMoney } from '../hooks/data';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { useCart } from '../store/cart';
import { useTheme } from '../theme';
import { Sheet } from './overlays';
import { ProductThumb } from './ProductCard';
import { QtyStepper } from './QtyStepper';
import { Button, Row, Txt } from './ui';

/** Sell several units at once: [ - ] 3 [ + ] then CONFIRM SALE. */
export function SellSheet({
  product,
  onClose,
  onConfirm,
}: {
  product: ProductWithCategory | null;
  onClose: () => void;
  onConfirm: (p: ProductWithCategory, qty: number) => Promise<void>;
}) {
  const { c } = useTheme();
  const t = useT();
  const money = useMoney();
  const [qty, setQty] = useState(1);
  const mode = useApp((s) => s.settings.sellMode);
  const inCart = useCart((s) => s.lines.find((l) => l.productId === product?.id)?.qty ?? 0);
  const max = mode === 'cart' && product ? Math.max(1, product.stock - inCart) : product?.stock ?? 1;
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (product) setQty(1);
  }, [product]);

  return (
    <Sheet visible={!!product} onClose={onClose}>
      {product && (
        <View style={{ gap: 18 }}>
          <Row gap={12}>
            <View style={{ backgroundColor: c.input, borderRadius: 18, padding: 4 }}>
              <ProductThumb product={product} size={56} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt variant="h2" numberOfLines={2}>
                {product.name}
              </Txt>
              <Txt variant="caption">
                {money(product.sell_price)} · {t('available_n', { n: product.stock })}
              </Txt>
            </View>
          </Row>
          <View style={{ gap: 8 }}>
            <Txt variant="label" center>
              {t('quantity')}
            </Txt>
            <QtyStepper value={qty} onChange={setQty} min={1} max={max} />
          </View>
          <View style={{ backgroundColor: c.greenSoft, borderRadius: 18, padding: 16, alignItems: 'center' }}>
            <Txt variant="caption" color={c.green}>
              {t('total')}
            </Txt>
            <Txt variant="display" color={c.green}>
              {money(product.sell_price * qty)}
            </Txt>
          </View>
          <Button
            title={mode === 'cart' ? t('add_to_basket') : t('confirm_sale')}
            icon="checkmark-circle"
            size="lg"
            loading={busy}
            disabled={qty < 1 || qty > max || (mode === 'cart' && inCart >= product.stock)}
            onPress={async () => {
              setBusy(true);
              try {
                await onConfirm(product, qty);
              } finally {
                setBusy(false);
              }
            }}
          />
        </View>
      )}
    </Sheet>
  );
}
