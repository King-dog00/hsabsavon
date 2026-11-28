import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { DateRangeSheet } from '@/components/DateRangeSheet';
import { HScroll } from '@/components/HScroll';
import { Screen } from '@/components/Screen';
import { SelectionBar, TextPromptSheet } from '@/components/selection';
import { SaleRow } from '@/components/widgets';
import { Chip, Divider, EmptyState, Row, SearchBar, Txt } from '@/components/ui';
import { listSales, reverseSales, salesSummary } from '@/db/sales';
import { useMoney, useMutation, useQuery } from '@/hooks/data';
import { useDeleteSales, useSelection } from '@/hooks/selection';
import { useT, type TKey } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { addDays, periodRange, type PeriodKey, type Range } from '@/utils/dates';
import { formatDate } from '@/utils/format';

const PERIODS: PeriodKey[] = ['today', 'yesterday', 'week', 'month', 'all', 'custom'];

export default function Sales() {
  const t = useT();
  const { c } = useTheme();
  const money = useMoney();
  const lang = useApp((s) => s.settings.language);
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [custom, setCustom] = useState<Range>(() => periodRange('week'));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const sel = useSelection();
  const mutate = useMutation();
  const confirmDeleteSales = useDeleteSales();

  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const { data: sales } = useQuery((db) => listSales(db, { ...range, search }), [range.from, range.to, search]);
  const { data: summary } = useQuery((db) => salesSummary(db, { ...range, search }), [range.from, range.to, search]);

  const customLabel =
    period === 'custom' && custom.from !== null && custom.to !== null
      ? `${formatDate(custom.from, lang)} → ${formatDate(addDays(custom.to, -1), lang)}`
      : t('period_custom');

  return (
    <Screen title={t('sales_history')} scroll={false}>
      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <HScroll>
          {PERIODS.map((p) => (
            <Chip
              key={p}
              label={p === 'custom' ? customLabel : t(`period_${p}` as TKey)}
              icon={p === 'custom' ? 'calendar-outline' : undefined}
              active={period === p}
              onPress={() => (p === 'custom' ? setPickerOpen(true) : setPeriod(p))}
            />
          ))}
        </HScroll>

        {/* Revenue for the selected period */}
        <View style={{ backgroundColor: c.green, borderRadius: 24, padding: 18, gap: 4 }}>
          <Txt variant="caption" color="rgba(255,255,255,0.85)">
            {t('revenue_period')}
          </Txt>
          <Txt variant="display" color="#fff">
            {money(summary?.revenue ?? 0)}
          </Txt>
          <Row gap={14}>
            <Txt variant="label" color="rgba(255,255,255,0.9)">
              {t('n_sales', { n: summary?.count ?? 0 })}
            </Txt>
            <Txt variant="label" color="rgba(255,255,255,0.9)">
              {t('n_units', { n: summary?.units ?? 0 })}
            </Txt>
            {summary && summary.reversedCount > 0 ? (
              <Txt variant="label" color="rgba(255,255,255,0.9)">
                {summary.reversedCount} {t('reversed')}
              </Txt>
            ) : null}
          </Row>
        </View>
        <SearchBar value={search} onChangeText={setSearch} placeholder={t('search')} />
      </View>

      <FlatList
        data={sales ?? []}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ padding: 16, paddingBottom: sel.active ? 150 : 32 }}
        keyboardShouldPersistTaps="handled"
        extraData={sel.ids}
        ItemSeparatorComponent={Divider}
        ListEmptyComponent={sales ? <EmptyState icon="receipt-outline" title={t('no_sales_period')} /> : undefined}
        ListFooterComponent={
          sales && sales.length > 0 ? (
            <Txt variant="caption" center style={{ marginTop: 10 }}>
              {t('long_press_hint')}
            </Txt>
          ) : undefined
        }
        renderItem={({ item }) => (
          <SaleRow
            sale={item}
            selecting={sel.active}
            selected={sel.has(item.id)}
            onPress={() => (sel.active ? sel.toggle(item.id) : router.push(`/sale/${item.id}`))}
            onLongPress={() => (sel.active ? sel.toggle(item.id) : sel.start(item.id))}
          />
        )}
        style={{ flex: 1 }}
      />

      <SelectionBar
        count={sel.count}
        onClose={sel.clear}
        onSelectAll={() => sel.setAll((sales ?? []).map((x) => x.id))}
        actions={[
          {
            icon: 'eye-outline',
            label: t('details'),
            hidden: sel.count !== 1,
            onPress: () => {
              const id = sel.ids[0];
              sel.clear();
              router.push(`/sale/${id}`);
            },
          },
          { icon: 'arrow-undo', label: t('cancel_sales'), color: 'orange', onPress: () => setCancelOpen(true) },
          { icon: 'trash-outline', label: t('delete'), color: 'red', onPress: () => confirmDeleteSales(sel.ids, sel.clear) },
        ]}
      />
      <TextPromptSheet
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={t('cancel_sales_q', { n: sel.count })}
        message={t('reverse_sale_text')}
        label={t('reason')}
        placeholder={t('reverse_reason_ph')}
        confirmLabel={t('cancel_sales')}
        danger
        onSubmit={async (reason) => {
          const ids = sel.ids;
          const n = await mutate((db) => reverseSales(db, ids, reason), (n) => t('sales_cancelled', { n }));
          if (n !== undefined) {
            setCancelOpen(false);
            sel.clear();
          }
        }}
      />

      <DateRangeSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initial={custom}
        onApply={(r) => {
          setCustom(r);
          setPeriod('custom');
        }}
      />
    </Screen>
  );
}
