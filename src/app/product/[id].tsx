import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { MovementSelection } from '@/components/MovementSelection';
import { Sheet } from '@/components/overlays';
import { ProductThumb, statusColors } from '@/components/ProductCard';
import { QtyStepper } from '@/components/QtyStepper';
import { Screen } from '@/components/Screen';
import { SellSheet } from '@/components/SellSheet';
import { MovementRow } from '@/components/widgets';
import { Badge, Button, Card, Chip, Divider, EmptyState, Field, IconButton, Row, SectionHeader, Txt } from '@/components/ui';
import { adjustStock, listMovements, type AdjustmentType } from '@/db/inventory';
import { getProduct } from '@/db/products';
import { stockStatus } from '@/db/types';
import { useMoney, useMutation, useQuery } from '@/hooks/data';
import { useSelection } from '@/hooks/selection';
import { useSell } from '@/hooks/sell';
import { useT } from '@/i18n';
import { useApp } from '@/store/app';
import { PRODUCT_ACCENTS, soft, useTheme } from '@/theme';
import { imageSource } from '@/utils/images';

type Mode = 'add' | 'remove' | 'correct' | null;

export default function ProductDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { c } = useTheme();
  const money = useMoney();
  const sell = useSell();
  const mutate = useMutation();
  const [mode, setMode] = useState<Mode>(null);
  const [selling, setSelling] = useState(false);
  const sel = useSelection();
  const sellMode = useApp((s) => s.settings.sellMode);

  const { data: product } = useQuery((db) => getProduct(db, id), [id]);
  const { data: movements } = useQuery((db) => listMovements(db, { productId: id, limit: 100 }), [id]);
  const { data: totals } = useQuery(
    (db) =>
      db.first<{ units: number; revenue: number }>(
        `SELECT COALESCE(SUM(si.quantity), 0) AS units, COALESCE(SUM(si.line_total), 0) AS revenue
         FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE si.product_id = ? AND s.status = 'completed'`,
        [id],
      ),
    [id],
  );

  if (product === undefined) return <Screen><View /></Screen>;
  if (product === null || product.is_deleted) {
    return (
      <Screen>
        <EmptyState icon="cube-outline" title={t('err_product_not_found')} />
      </Screen>
    );
  }

  const status = stockStatus(product);
  const imageUri = imageSource(product.image);
  const sc = statusColors(c, status);
  const accent = PRODUCT_ACCENTS[product.color_index % PRODUCT_ACCENTS.length];

  return (
    <>
      <Stack.Screen
        options={{
          title: product.name,
          headerRight: () => (
            <IconButton icon="create-outline" onPress={() => router.push({ pathname: '/product/form', params: { id } })} label={t('edit')} size={38} />
          ),
        }}
      />
      <Screen>
        <View style={{ backgroundColor: soft(c, accent), borderRadius: 28, padding: 18, gap: 14 }}>
          {imageUri && (
            <Image source={imageUri} style={{ width: '100%', aspectRatio: 1.4, borderRadius: 22 }} resizeMode="cover" />
          )}
          <Row gap={14}>
            {!imageUri && <ProductThumb product={product} size={84} />}
            <View style={{ flex: 1, gap: 4 }}>
              <Txt variant="title" numberOfLines={2}>
                {product.name}
              </Txt>
              {product.category_name && <Badge label={product.category_name} color="#fff" bg={product.category_color ?? c.blue} />}
            </View>
          </Row>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <Txt variant="caption">{t('selling_price')}</Txt>
              <Txt variant="display" color={c[accent]}>
                {money(product.sell_price)}
              </Txt>
              <Txt variant="caption">
                {t('purchase_price')}: {product.purchase_price !== null ? money(product.purchase_price) : '—'}
              </Txt>
            </View>
            <View style={{ alignItems: 'center', backgroundColor: sc.bg, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 16 }}>
              <Txt style={{ fontSize: 30, fontWeight: '800' }} color={sc.fg}>
                {product.stock}
              </Txt>
              <Txt variant="caption" color={sc.fg} style={{ fontWeight: '700' }}>
                {t(sc.key)}
              </Txt>
            </View>
          </Row>
          {product.description ? <Txt variant="caption">{product.description}</Txt> : null}
        </View>

        <Row gap={12}>
          <Card style={{ flex: 1 }}>
            <Txt variant="caption">{t('sold_units')}</Txt>
            <Txt variant="h2">{totals?.units ?? 0}</Txt>
          </Card>
          <Card style={{ flex: 1 }}>
            <Txt variant="caption">{t('revenue')}</Txt>
            <Txt variant="h2" numberOfLines={1} adjustsFontSizeToFit>
              {money(totals?.revenue ?? 0)}
            </Txt>
          </Card>
        </Row>

        <Button title={status === 'out' ? t('out_of_stock') : t('quick_sell')} icon="cart" size="lg" disabled={status === 'out'} onPress={() => setSelling(true)} />

        <SectionHeader title={t('adjust_stock')} />
        <Row gap={8}>
          <Button title={t('add_stock')} icon="add-circle-outline" kind="soft" color="blue" style={{ flex: 1 }} size="sm" onPress={() => setMode('add')} />
          <Button title={t('remove_stock')} icon="remove-circle-outline" kind="soft" color="red" style={{ flex: 1 }} size="sm" onPress={() => setMode('remove')} />
          <Button title={t('correct_stock')} icon="create-outline" kind="soft" color="purple" style={{ flex: 1 }} size="sm" onPress={() => setMode('correct')} />
        </Row>

        <SectionHeader title={t('stock_history')} />
        <Card style={{ paddingVertical: 4 }}>
          {movements && movements.length === 0 ? (
            <Txt variant="caption" style={{ paddingVertical: 12 }}>
              {t('no_movements')}
            </Txt>
          ) : (
            movements?.map((m, i) => (
              <View key={m.id}>
                {i > 0 && <Divider />}
                <MovementRow
                  m={m}
                  selecting={sel.active}
                  selected={sel.has(m.id)}
                  onPress={sel.active ? () => sel.toggle(m.id) : undefined}
                  onLongPress={() => (sel.active ? sel.toggle(m.id) : sel.start(m.id))}
                />
              </View>
            ))
          )}
        </Card>
        {movements && movements.length > 0 && (
          <Txt variant="caption" center>
            {t('long_press_hint')}
          </Txt>
        )}
        {sel.active && <View style={{ height: 130 }} />}
      </Screen>
      <MovementSelection sel={sel} movements={movements ?? []} />

      <SellSheet
        product={selling ? product : null}
        onClose={() => setSelling(false)}
        onConfirm={async (p, qty) => {
          if (await sell(p, qty)) {
            setSelling(false);
            // In basket mode go back to the products screen where the basket and change are shown.
            if (sellMode === 'cart') router.navigate('/products');
          }
        }}
      />
      <AdjustSheet
        mode={mode}
        currentStock={product.stock}
        onClose={() => setMode(null)}
        onSubmit={async (type, quantity, reason) => {
          const after = await mutate(
            (db) => adjustStock(db, product.id, { type, quantity, reason }),
            (n) => t('stock_updated', { n }),
          );
          if (after !== undefined) setMode(null);
        }}
      />
    </>
  );
}

function AdjustSheet({
  mode,
  currentStock,
  onClose,
  onSubmit,
}: {
  mode: Mode;
  currentStock: number;
  onClose: () => void;
  onSubmit: (type: AdjustmentType, qty: number, reason: string) => Promise<void>;
}) {
  const t = useT();
  const { c } = useTheme();
  const [qty, setQty] = useState(1);
  const [removeType, setRemoveType] = useState<'damage' | 'loss'>('damage');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastMode, setLastMode] = useState<Mode>(null);

  // Reset the form each time the sheet opens.
  if (mode !== lastMode) {
    setLastMode(mode);
    if (mode) {
      setQty(mode === 'correct' ? currentStock : 1);
      setReason('');
      setRemoveType('damage');
    }
  }

  const type: AdjustmentType = mode === 'add' ? 'restock' : mode === 'remove' ? removeType : 'correction';
  const after = mode === 'add' ? currentStock + qty : mode === 'remove' ? currentStock - qty : qty;
  const title = mode === 'add' ? t('adj_restock') : mode === 'remove' ? t('remove_stock') : t('adj_correction');
  const question = mode === 'add' ? t('adj_qty_add') : mode === 'remove' ? t('adj_qty_remove') : t('adj_qty_count');

  return (
    <Sheet visible={!!mode} onClose={onClose} title={title}>
      <View style={{ gap: 16 }}>
        {mode === 'remove' && (
          <Row gap={8}>
            <Chip label={t('adj_damage')} icon="warning-outline" active={removeType === 'damage'} color={c.red} onPress={() => setRemoveType('damage')} />
            <Chip label={t('adj_loss')} icon="help-circle-outline" active={removeType === 'loss'} color={c.red} onPress={() => setRemoveType('loss')} />
          </Row>
        )}
        <Txt variant="label" center>
          {question}
        </Txt>
        <QtyStepper value={qty} onChange={setQty} min={mode === 'correct' ? 0 : 1} max={mode === 'remove' ? Math.max(1, currentStock) : undefined} />
        <Row style={{ justifyContent: 'center' }} gap={16}>
          <Txt variant="caption">
            {t('current_stock')}: <Txt variant="label">{currentStock}</Txt>
          </Txt>
          <Txt variant="caption">
            {t('new_stock')}:{' '}
            <Txt variant="label" color={after < 0 ? c.red : c.green}>
              {after}
            </Txt>
          </Txt>
        </Row>
        <Field
          label={`${t('reason')}${mode === 'correct' ? ' *' : ` (${t('optional')})`}`}
          placeholder={t('reason_ph')}
          value={reason}
          onChangeText={setReason}
        />
        <Button
          title={t('confirm')}
          icon="checkmark-circle"
          size="lg"
          color={mode === 'remove' ? 'red' : mode === 'add' ? 'blue' : 'purple'}
          loading={busy}
          disabled={after < 0 || (mode === 'correct' && after === currentStock)}
          onPress={async () => {
            setBusy(true);
            try {
              await onSubmit(type, qty, reason);
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
    </Sheet>
  );
}
