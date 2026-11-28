import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/overlays';
import { Screen } from '@/components/Screen';
import { InfoNote, MovementRow } from '@/components/widgets';
import { Badge, Button, Card, Divider, EmptyState, Field, Row, SectionHeader, Txt } from '@/components/ui';
import { getSale, reverseSale } from '@/db/sales';
import { useMoney, useMutation, useQuery } from '@/hooks/data';
import { useDeleteSales } from '@/hooks/selection';
import { useT } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { formatDateTime } from '@/utils/format';

export default function SaleDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { c } = useTheme();
  const money = useMoney();
  const lang = useApp((s) => s.settings.language);
  const mutate = useMutation();
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const { data } = useQuery((db) => getSale(db, id), [id]);
  const confirmDeleteSales = useDeleteSales();

  if (data === undefined) return <Screen><View /></Screen>;
  if (data === null) return <Screen><EmptyState icon="receipt-outline" title={t('no_data')} /></Screen>;

  const { sale, items, movements } = data;
  const reversed = sale.status === 'reversed';
  const profit = sale.total_cost !== null ? sale.total - sale.total_cost : null;

  return (
    <>
      <Screen>
        <View style={{ backgroundColor: reversed ? c.redSoft : c.greenSoft, borderRadius: 28, padding: 20, gap: 6 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="caption">{formatDateTime(sale.created_at, lang)}</Txt>
            {reversed && <Badge label={t('reversed')} color="#fff" bg={c.red} />}
          </Row>
          <Txt variant="display" color={reversed ? c.red : c.green} style={{ textDecorationLine: reversed ? 'line-through' : 'none' }}>
            {money(sale.total)}
          </Txt>
          <Txt variant="caption">
            {t('n_units', { n: sale.item_count })}
            {profit !== null ? ` · ${t('gross_profit')}: ${money(profit)}` : ''}
          </Txt>
        </View>

        {reversed && sale.reversed_at && (
          <InfoNote
            accent="red"
            icon="arrow-undo"
            text={`${t('reversed_on', { date: formatDateTime(sale.reversed_at, lang) })}${sale.reversal_reason ? ` — ${sale.reversal_reason}` : ''}`}
          />
        )}

        <Card style={{ gap: 4 }}>
          {items.map((it, i) => (
            <View key={it.id} style={{ gap: 8 }}>
              {i > 0 && <Divider />}
              <Txt variant="h2">{it.product_name}</Txt>
              <Detail label={t('qty_sold')} value={String(it.quantity)} />
              <Detail label={t('unit_price')} value={money(it.unit_price)} />
              <Detail label={t('purchase_price')} value={it.unit_cost !== null ? money(it.unit_cost) : '—'} />
              <Detail label={t('total')} value={money(it.line_total)} bold />
            </View>
          ))}
        </Card>

        <SectionHeader title={t('audit_trail')} />
        <Card style={{ paddingVertical: 4 }}>
          {movements.map((m, i) => (
            <View key={m.id}>
              {i > 0 && <Divider />}
              <MovementRow m={m} showProduct />
            </View>
          ))}
        </Card>

        <Button
          title={t('delete_sale')}
          icon="trash-outline"
          kind="ghost"
          color="red"
          onPress={() => confirmDeleteSales([sale.id], () => (router.canGoBack() ? router.back() : router.replace('/sales')))}
        />
        {!reversed && (
          <Button
            title={t('reverse_sale')}
            icon="arrow-undo"
            kind="soft"
            color="red"
            onPress={() => {
              setReason('');
              setReverseOpen(true);
            }}
          />
        )}
      </Screen>

      <Sheet visible={reverseOpen} onClose={() => setReverseOpen(false)} title={t('reverse_sale_q')}>
        <View style={{ gap: 14 }}>
          <Txt variant="caption" style={{ fontSize: 15, lineHeight: 22 }}>
            {t('reverse_sale_text')}
          </Txt>
          <Field label={`${t('reason')} *`} placeholder={t('reverse_reason_ph')} value={reason} onChangeText={setReason} autoFocus />
          <Button
            title={t('reverse_sale')}
            kind="danger"
            icon="arrow-undo"
            size="lg"
            loading={busy}
            disabled={!reason.trim()}
            onPress={async () => {
              setBusy(true);
              const ok = await mutate(async (db) => {
                await reverseSale(db, sale.id, reason);
                return true;
              }, t('sale_reversed'));
              setBusy(false);
              if (ok) setReverseOpen(false);
            }}
          />
        </View>
      </Sheet>
    </>
  );
}

function Detail({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt variant="caption" style={{ fontSize: 15 }}>
        {label}
      </Txt>
      <Txt variant={bold ? 'h2' : 'label'}>{value}</Txt>
    </Row>
  );
}
