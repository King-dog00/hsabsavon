import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useMoney } from '../hooks/data';
import { useCheckout } from '../hooks/sell';
import { useDirection, useT } from '../i18n';
import { useApp } from '../store/app';
import { cartCount, cartTotal, useCart } from '../store/cart';
import { useTheme } from '../theme';
import { parseMoney } from '../utils/format';
import { Sheet } from './overlays';
import { Button, Divider, Field, IconButton, PressScale, Row, Txt } from './ui';

// Moroccan notes and the most common coin, in dirhams.
const CASH = [10, 20, 50, 100, 200];

/**
 * Sticky basket at the top of the products screen: running total, cash received
 * (quick bill buttons) and the change to give back, then one tap to record the sale.
 */
export function CartBar() {
  const { c } = useTheme();
  const t = useT();
  const dir = useDirection();
  const money = useMoney();
  const lines = useCart((s) => s.lines);
  const received = useCart((s) => s.received);
  const addCash = useCart((s) => s.addCash);
  const setReceived = useCart((s) => s.setReceived);
  const clear = useCart((s) => s.clear);
  const askConfirm = useApp((s) => s.askConfirm);
  const checkout = useCheckout();
  const [basketOpen, setBasketOpen] = useState(false);
  const [otherOpen, setOtherOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (lines.length === 0) return null;

  const total = cartTotal(lines);
  const count = cartCount(lines);
  const diff = received === null ? null : received - total;

  const cashChip = (label: string, onPress: () => void, active?: boolean, icon?: keyof typeof Ionicons.glyphMap) => (
    <PressScale
      key={label}
      onPress={onPress}
      accessibilityLabel={label}
      ripple="rgba(255,255,255,0.3)"
      style={{
        height: 44,
        minWidth: 52,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: active ? c.green : c.card,
        borderWidth: 1,
        borderColor: active ? c.green : c.border,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 4,
      }}
    >
      {icon && <Ionicons name={icon} size={16} color={active ? '#fff' : c.muted} />}
      <Text style={{ fontWeight: '800', fontSize: 15, color: active ? '#fff' : c.text }}>{label}</Text>
    </PressScale>
  );

  const chips = [
    cashChip(t('exact'), () => setReceived(total), received === total),
    ...CASH.map((v) => cashChip(`+${v}`, () => addCash(v * 100))),
    cashChip(t('other_amount'), () => setOtherOpen(true), false, 'create-outline'),
    ...(received !== null ? [cashChip(t('reset_cash'), () => setReceived(null), false, 'close')] : []),
  ];

  return (
    <View style={{ marginHorizontal: 16, marginBottom: 8, backgroundColor: c.greenSoft, borderRadius: 24, padding: 12, gap: 10 }}>
      {/* Total + basket */}
      <Row gap={10}>
        <Pressable onPress={() => setBasketOpen(true)} style={{ flex: 1 }} accessibilityLabel={t('basket')}>
          <Txt variant="caption" color={c.green} style={{ fontWeight: '700' }}>
            {t('total')} · {t('items_n', { n: count })}
          </Txt>
          <Txt style={{ fontSize: 30, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
            {money(total)}
          </Txt>
        </Pressable>
        <IconButton icon="basket-outline" bg={c.card} color={c.green} onPress={() => setBasketOpen(true)} label={t('basket')} />
        <IconButton
          icon="trash-outline"
          bg={c.card}
          color={c.red}
          label={t('clear_basket')}
          onPress={async () => {
            if (await askConfirm({ title: t('clear_basket_q'), confirmLabel: t('clear_basket'), destructive: true })) clear();
          }}
        />
      </Row>

      {/* Cash received: quick buttons */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: dir.row }}>
        {chips}
      </ScrollView>

      {/* Change to give back */}
      {diff !== null && (
        <Row
          style={{
            justifyContent: 'space-between',
            backgroundColor: diff >= 0 ? c.card : c.redSoft,
            borderRadius: 16,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <View>
            <Txt variant="caption">{t('received')}</Txt>
            <Txt variant="h2">{money(received!)}</Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="caption" color={diff >= 0 ? c.green : c.red} style={{ fontWeight: '700' }}>
              {diff >= 0 ? t('change_due') : t('missing_amount')}
            </Txt>
            <Txt style={{ fontSize: 28, fontWeight: '900' }} color={diff >= 0 ? c.green : c.red}>
              {money(Math.abs(diff))}
            </Txt>
          </View>
        </Row>
      )}

      <Button
        title={t('confirm_sale')}
        icon="checkmark-circle"
        size="lg"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          try {
            await checkout();
          } finally {
            setBusy(false);
          }
        }}
      />

      <BasketSheet visible={basketOpen} onClose={() => setBasketOpen(false)} />
      <OtherAmountSheet visible={otherOpen} onClose={() => setOtherOpen(false)} onSubmit={(v) => setReceived(v)} />
    </View>
  );
}

function BasketSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const t = useT();
  const money = useMoney();
  const lines = useCart((s) => s.lines);
  const setQty = useCart((s) => s.setQty);
  return (
    <Sheet visible={visible && lines.length > 0} onClose={onClose} title={t('basket')}>
      <View style={{ gap: 4 }}>
        {lines.map((l, i) => (
          <View key={l.productId}>
            {i > 0 && <Divider />}
            <Row gap={10} style={{ paddingVertical: 8 }}>
              <View style={{ flex: 1 }}>
                <Txt variant="label" style={{ fontSize: 16 }} numberOfLines={1}>
                  {l.name}
                </Txt>
                <Txt variant="caption">
                  {l.qty} × {money(l.price)}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'center', gap: 8 }}>
                <IconButton icon={l.qty === 1 ? 'trash-outline' : 'remove'} size={40} bg={c.redSoft} color={c.red} onPress={() => setQty(l.productId, l.qty - 1)} label="-" />
                <Text style={{ minWidth: 28, textAlign: 'center', fontSize: 18, fontWeight: '800', color: c.text }}>{l.qty}</Text>
                <IconButton
                  icon="add"
                  size={40}
                  bg={c.greenSoft}
                  color={c.green}
                  onPress={() => setQty(l.productId, l.qty + 1)}
                  label="+"
                />
              </View>
              <Txt variant="label" style={{ minWidth: 70, fontSize: 16 }}>
                {money(l.price * l.qty)}
              </Txt>
            </Row>
          </View>
        ))}
        <Divider />
        <Row style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
          <Txt variant="h2">{t('total')}</Txt>
          <Txt variant="title" color={c.green}>
            {money(cartTotal(lines))}
          </Txt>
        </Row>
        <Button title={t('done')} kind="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}

function OtherAmountSheet({ visible, onClose, onSubmit }: { visible: boolean; onClose: () => void; onSubmit: (cents: number) => void }) {
  const t = useT();
  const currency = useApp((s) => s.settings.currency);
  const [value, setValue] = useState('');
  const cents = parseMoney(value);
  const submit = () => {
    if (cents === null) return;
    onSubmit(cents);
    setValue('');
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('received')}>
      <View style={{ gap: 14 }}>
        <Field
          label={`${t('received')} (${currency})`}
          value={value}
          onChangeText={setValue}
          keyboardType="decimal-pad"
          autoFocus
          onSubmitEditing={submit}
          placeholder="200"
        />
        <Button title={t('apply')} size="lg" disabled={cents === null} onPress={submit} />
      </View>
    </Sheet>
  );
}
