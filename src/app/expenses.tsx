import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { EXPENSE_ICONS, ExpenseSheet } from '@/components/cafe';
import { HScroll } from '@/components/HScroll';
import { Screen } from '@/components/Screen';
import { SelectCheck, SelectionBar } from '@/components/selection';
import { Button, Card, Chip, Divider, EmptyState, ListRow, Row, Txt } from '@/components/ui';
import { deleteExpenses, listExpenses } from '@/db/expenses';
import { useMoney, useMutation, useQuery } from '@/hooks/data';
import { useSelection } from '@/hooks/selection';
import { useT, type TKey } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { periodRange, type PeriodKey } from '@/utils/dates';
import { formatDateTime } from '@/utils/format';

const PERIODS: PeriodKey[] = ['today', 'week', 'month', 'all'];

export default function Expenses() {
  const t = useT();
  const { c } = useTheme();
  const money = useMoney();
  const lang = useApp((s) => s.settings.language);
  const askConfirm = useApp((s) => s.askConfirm);
  const mutate = useMutation();
  const sel = useSelection();
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [adding, setAdding] = useState(false);
  const range = useMemo(() => periodRange(period), [period]);
  const { data: list } = useQuery((db) => listExpenses(db, range.from, range.to), [range.from, range.to]);
  const total = (list ?? []).reduce((a, e) => a + e.amount, 0);

  const remove = async () => {
    const ids = sel.ids;
    if (!(await askConfirm({ title: t('delete_selected_q', { n: ids.length }), confirmLabel: t('delete'), destructive: true }))) return;
    if ((await mutate((db) => deleteExpenses(db, ids), (n) => t('expenses_deleted', { n }))) !== undefined) sel.clear();
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <HScroll>
          {PERIODS.map((p) => (
            <Chip key={p} label={t(`period_${p}` as TKey)} active={period === p} onPress={() => setPeriod(p)} />
          ))}
        </HScroll>
        <Row style={{ backgroundColor: c.redSoft, borderRadius: 24, padding: 16, justifyContent: 'space-between' }}>
          <View>
            <Txt variant="caption" color={c.red} style={{ fontWeight: '700' }}>
              {t('expenses')}
            </Txt>
            <Txt style={{ fontSize: 30, fontWeight: '900' }} color={c.red}>
              {money(total)}
            </Txt>
          </View>
          <Button title={t('add_expense')} icon="add" color="red" onPress={() => setAdding(true)} />
        </Row>
        {list && list.length === 0 ? (
          <EmptyState icon="wallet-outline" title={t('no_expenses')} />
        ) : (
          <Card style={{ paddingVertical: 4 }}>
            {list?.map((e, i) => (
              <View key={e.id}>
                {i > 0 && <Divider />}
                <Pressable
                  onPress={sel.active ? () => sel.toggle(e.id) : undefined}
                  onLongPress={() => (sel.active ? sel.toggle(e.id) : sel.start(e.id))}
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, flexDirection: 'row', alignItems: 'center', gap: 8 })}
                >
                  {sel.active && <SelectCheck selected={sel.has(e.id)} />}
                  <View style={{ flex: 1 }}>
                    <ListRow
                      title={e.note || t(`exp_cat_${e.category}` as TKey)}
                      subtitle={`${t(`exp_cat_${e.category}` as TKey)} · ${formatDateTime(e.created_at, lang)}`}
                      icon={EXPENSE_ICONS[e.category]}
                      iconColor={c.red}
                      iconBg={c.redSoft}
                      right={
                        <Txt variant="label" color={c.red}>
                          −{money(e.amount)}
                        </Txt>
                      }
                    />
                  </View>
                </Pressable>
              </View>
            ))}
          </Card>
        )}
        {list && list.length > 0 && (
          <Txt variant="caption" center>
            {t('long_press_hint')}
          </Txt>
        )}
        {sel.active && <View style={{ height: 130 }} />}
      </Screen>
      <SelectionBar
        count={sel.count}
        onClose={sel.clear}
        onSelectAll={() => sel.setAll((list ?? []).map((e) => e.id))}
        actions={[{ icon: 'trash-outline', label: t('delete'), color: 'red', onPress: remove }]}
      />
      <ExpenseSheet visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}
