import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { addExpense, EXPENSE_CATEGORIES, type ExpenseCategory } from '../db/expenses';
import { createSupply, deleteSupply, setSupplyQuantity, supplyStatus, updateSupply, type Supply, type SupplyStatus } from '../db/supplies';
import { useMutation } from '../hooks/data';
import { useDirection, useT, type TKey } from '../i18n';
import { useApp } from '../store/app';
import { useTheme, type Colors } from '../theme';
import { parseMoney } from '../utils/format';
import { HScroll } from './HScroll';
import { Sheet } from './overlays';
import { Button, Chip, Field, Row, Txt, type IconName } from './ui';

export const EXPENSE_ICONS: Record<ExpenseCategory, IconName> = {
  supplies: 'bag-handle-outline',
  gas: 'flame-outline',
  water: 'water-outline',
  place: 'location-outline',
  transport: 'car-outline',
  other: 'ellipsis-horizontal-circle-outline',
};

export const SUPPLY_ICONS: Record<string, IconName> = {
  cups: 'cafe-outline',
  milk: 'pint-outline',
  coffee: 'leaf-outline',
  gas: 'flame-outline',
  water: 'water-outline',
};

/** Up to 3 decimals, no trailing zeros: 1.5, 0.25, 200. */
export function fmtQty(n: number) {
  return String(Math.round(n * 1000) / 1000);
}

function parseQty(s: string): number | null {
  const v = s.replace(',', '.').trim();
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  return Number(v);
}

/** Built-in supplies follow the app language; custom ones show what the user typed. */
export function useSupplyText() {
  const t = useT();
  return (s: Supply) => ({
    name: s.key ? t(`supply_${s.key}` as TKey) : s.name,
    unit: s.key ? t(`unit_${s.key}` as TKey) : s.unit,
  });
}

export function supplyColors(c: Colors, st: SupplyStatus) {
  if (st === 'out') return { fg: c.red, bg: c.redSoft, key: 'supply_out' as TKey };
  if (st === 'low') return { fg: c.orange, bg: c.orangeSoft, key: 'supply_low' as TKey };
  if (st === 'unset') return { fg: c.muted, bg: c.input, key: 'supply_unset' as TKey };
  return { fg: c.green, bg: c.greenSoft, key: 'supply_ok' as TKey };
}

/** Red/orange strip listing supplies about to run out. Tap opens the supplies screen. */
export function SupplyBanner({ supplies, style }: { supplies: Supply[] | undefined; style?: object }) {
  const { c } = useTheme();
  const t = useT();
  const dir = useDirection();
  const text = useSupplyText();
  if (!supplies || supplies.length === 0) return null;
  const anyOut = supplies.some((s) => s.quantity <= 0);
  const fg = anyOut ? c.red : c.orange;
  const list = supplies.map((s) => `${text(s).name} (${fmtQty(s.quantity)})`).join('، ');
  return (
    <Pressable
      onPress={() => router.push('/supplies')}
      accessibilityLabel={t('supplies')}
      style={({ pressed }) => [
        {
          flexDirection: dir.row,
          alignItems: 'center',
          gap: 10,
          backgroundColor: anyOut ? c.redSoft : c.orangeSoft,
          borderRadius: 16,
          paddingVertical: 10,
          paddingHorizontal: 14,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Ionicons name="warning" size={22} color={fg} />
      <Text style={{ flex: 1, color: fg, fontWeight: '800', fontSize: 15, textAlign: dir.textAlign }} numberOfLines={2}>
        {t('supply_low_banner', { list })}
      </Text>
      <Ionicons name={dir.row === 'row' ? 'chevron-forward' : 'chevron-back'} size={18} color={fg} />
    </Pressable>
  );
}

/** Quick expense entry: amount, type, optional note. */
export function ExpenseSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const currency = useApp((s) => s.settings.currency);
  const mutate = useMutation();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const cents = parseMoney(amount);

  const close = () => {
    setAmount('');
    setNote('');
    onClose();
  };
  const save = async () => {
    if (!cents) return;
    setBusy(true);
    const ok = await mutate((db) => addExpense(db, { amount: cents, category, note }), t('expense_added'));
    setBusy(false);
    if (ok !== undefined) close();
  };

  return (
    <Sheet visible={visible} onClose={close} title={t('add_expense')}>
      <View style={{ gap: 14 }}>
        <Field
          label={`${t('expense_amount')} (${currency})`}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          autoFocus
          placeholder="50"
        />
        <Txt variant="label">{t('expense_category')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EXPENSE_CATEGORIES.map((k) => (
            <Chip
              key={k}
              label={t(`exp_cat_${k}` as TKey)}
              icon={EXPENSE_ICONS[k]}
              active={category === k}
              onPress={() => setCategory(k)}
            />
          ))}
        </View>
        <Field label={`${t('note')} (${t('optional')})`} value={note} onChangeText={setNote} placeholder={t('expense_note_ph')} />
        <Button title={t('save')} icon="checkmark-circle" size="lg" color="red" loading={busy} disabled={!cents} onPress={save} />
      </View>
    </Sheet>
  );
}

/**
 * Edit one supply: quantity now (with quick +/- buttons), alert level, and the optional price
 * paid for a refill (saved as an expense). `supply === 'new'` creates a custom supply.
 */
export function SupplySheet({ supply, onClose }: { supply: Supply | 'new' | null; onClose: () => void }) {
  const t = useT();
  const { c } = useTheme();
  const currency = useApp((s) => s.settings.currency);
  const askConfirm = useApp((s) => s.askConfirm);
  const mutate = useMutation();
  const text = useSupplyText();
  const [qty, setQty] = useState('');
  const [min, setMin] = useState('');
  const [price, setPrice] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Supply | 'new' | null>(null);

  // Reset the form each time the sheet opens on a supply.
  if (supply !== last) {
    setLast(supply);
    if (supply) {
      const s = supply === 'new' ? null : supply;
      setQty(s && s.updated_at !== null ? fmtQty(s.quantity) : '');
      setMin(s ? fmtQty(s.min_level) : '');
      setPrice('');
      setName(s?.name ?? '');
      setUnit(s?.unit ?? '');
    }
  }

  const isNew = supply === 'new';
  const custom = isNew || (supply !== null && supply.key === null);
  const q = parseQty(qty);
  const m = parseQty(min);
  const cents = price.trim() ? parseMoney(price) : null;
  const priceOk = !price.trim() || (cents !== null && cents > 0);
  const valid = q !== null && m !== null && priceOk && (!custom || name.trim() !== '');
  const step = (d: number) => setQty(fmtQty(Math.max(0, (q ?? 0) + d)));
  const label = supply && supply !== 'new' ? text(supply) : { name: name || t('add_supply'), unit };

  const save = async () => {
    if (!valid || !supply) return;
    setBusy(true);
    const ok = await mutate(async (db) => {
      await db.tx(async (tx) => {
        const id = supply === 'new' ? await createSupply(tx, { name, unit, min_level: m! }) : supply.id;
        if (supply !== 'new') await updateSupply(tx, id, { name, unit, min_level: m! });
        await setSupplyQuantity(tx, id, q!);
        if (cents) {
          const key = supply === 'new' ? null : supply.key;
          const category: ExpenseCategory = key === 'gas' ? 'gas' : key === 'water' ? 'water' : 'supplies';
          await addExpense(tx, { amount: cents, category, note: label.name });
        }
      });
      return true;
    }, t('supply_saved'));
    setBusy(false);
    if (ok) onClose();
  };

  const remove = async () => {
    if (!supply || supply === 'new') return;
    if (!(await askConfirm({ title: t('delete_supply_q'), confirmLabel: t('delete'), destructive: true }))) return;
    if ((await mutate((db) => deleteSupply(db, supply.id))) !== undefined) onClose();
  };

  return (
    <Sheet visible={!!supply} onClose={onClose} title={label.name}>
      <View style={{ gap: 14 }}>
        {custom && (
          <Row gap={10}>
            <Field style={{ flex: 2 }} label={t('supply_name')} value={name} onChangeText={setName} />
            <Field style={{ flex: 1 }} label={t('supply_unit')} value={unit} onChangeText={setUnit} placeholder={t('supply_unit_ph')} />
          </Row>
        )}
        <Field
          label={`${t('supply_set_qty')}${label.unit ? ` (${label.unit})` : ''}`}
          value={qty}
          onChangeText={setQty}
          keyboardType="decimal-pad"
          placeholder="0"
        />
        <HScroll>
          {[-1, 1, 5, 10, 50].map((d) => (
            <Chip key={d} label={d > 0 ? `+${d}` : String(d)} active={false} color={d > 0 ? c.green : c.red} onPress={() => step(d)} />
          ))}
        </HScroll>
        <Field
          label={`${t('supply_alert_level')}${label.unit ? ` (${label.unit})` : ''}`}
          value={min}
          onChangeText={setMin}
          keyboardType="decimal-pad"
        />
        <Field
          label={`${t('supply_expense')} (${currency})`}
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
          error={priceOk ? undefined : t('err_price_invalid')}
        />
        <Button title={t('save')} icon="checkmark-circle" size="lg" loading={busy} disabled={!valid} onPress={save} />
        {custom && !isNew && <Button title={t('delete')} icon="trash-outline" kind="ghost" color="red" onPress={remove} />}
      </View>
    </Sheet>
  );
}

export { supplyStatus };
