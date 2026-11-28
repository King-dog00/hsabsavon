import { router } from 'expo-router';
import { View } from 'react-native';
import { statusColors } from '@/components/ProductCard';
import { Screen } from '@/components/Screen';
import { SelectionBar } from '@/components/selection';
import { SaleRow, StatCard } from '@/components/widgets';
import { ExpenseSheet, SupplyBanner } from '@/components/cafe';
import { useState } from 'react';
import { Button, Card, Divider, EmptyState, ListRow, Row, SectionHeader, Txt } from '@/components/ui';
import { dashboardStats } from '@/db/stats';
import { stockStatus } from '@/db/types';
import { useMoney, useQuery } from '@/hooks/data';
import { useDeleteSales, useSelection } from '@/hooks/selection';
import { useT } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { formatDate } from '@/utils/format';

export default function Dashboard() {
  const t = useT();
  const { c } = useTheme();
  const money = useMoney();
  const settings = useApp((s) => s.settings);
  const sel = useSelection();
  const confirmDeleteSales = useDeleteSales();
  const { data } = useQuery((db) => dashboardStats(db), []);
  const [addingExpense, setAddingExpense] = useState(false);
  const net = (data?.todayRevenue ?? 0) - (data?.todayExpenses ?? 0);

  return (
    <View style={{ flex: 1 }}>
    <Screen title={settings.shopName || t('your_shop')} subtitle={`${t('hello')} · ${formatDate(Date.now(), settings.language)}`}>
      <SupplyBanner supplies={data?.lowSupplies} />
      {/* Four main statistics cards */}
      <Row gap={12}>
        <StatCard
          label={t('sales_today')}
          value={money(data?.todayRevenue ?? 0)}
          icon="cash-outline"
          accent="green"
          sub={t('transactions_today', { n: data?.todayCount ?? 0 })}
          onPress={() => router.navigate('/sales')}
        />
        <StatCard
          label={t('products_count')}
          value={String(data?.productCount ?? 0)}
          icon="pricetags-outline"
          accent="blue"
          onPress={() => router.navigate('/products')}
        />
      </Row>
      <Row gap={12}>
        <StatCard
          label={t('items_in_stock')}
          value={String(data?.totalStock ?? 0)}
          icon="cube-outline"
          accent="purple"
          sub={t('units_today', { n: data?.todayUnits ?? 0 })}
          onPress={() => router.navigate('/movements')}
        />
        <StatCard
          label={t('low_stock_alerts')}
          value={String(data?.lowStockCount ?? 0)}
          icon="alert-circle-outline"
          accent="orange"
          sub={data?.outOfStockCount ? `${data.outOfStockCount} · ${t('out_of_stock')}` : undefined}
          onPress={() => router.navigate('/products')}
        />
      </Row>

      <Row gap={12}>
        <StatCard
          label={t('expenses_today')}
          value={money(data?.todayExpenses ?? 0)}
          icon="wallet-outline"
          accent="red"
          onPress={() => router.push('/expenses')}
        />
        <StatCard
          label={t('net_profit')}
          value={money(net)}
          icon="trending-up"
          accent={net < 0 ? 'red' : 'teal'}
          sub={t('net_profit_hint')}
          onPress={() => router.push('/report')}
        />
      </Row>

      {/* Quick actions */}
      <Row gap={12}>
        <Button title={t('quick_sell')} icon="cart" size="lg" style={{ flex: 1 }} onPress={() => router.navigate('/products')} />
        <Button
          title={t('quick_add_product')}
          icon="add-circle"
          size="lg"
          kind="soft"
          color="blue"
          style={{ flex: 1 }}
          onPress={() => router.push('/product/form')}
        />
      </Row>
      <Button title={t('day_report')} icon="document-text-outline" kind="soft" color="teal" onPress={() => router.push('/report')} />
      <Row gap={12}>
        <Button title={t('add_expense')} icon="remove-circle-outline" kind="soft" color="red" style={{ flex: 1 }} onPress={() => setAddingExpense(true)} />
        <Button title={t('supplies')} icon="flask-outline" kind="soft" color="orange" style={{ flex: 1 }} onPress={() => router.push('/supplies')} />
      </Row>

      {data && data.productCount === 0 && (
        <Card>
          <EmptyState icon="storefront-outline" title={t('welcome_title')} text={t('welcome_text')}>
            <Button title={t('add_product')} kind="soft" color="purple" icon="add-circle" onPress={() => router.push('/product/form')} />
          </EmptyState>
        </Card>
      )}

      {/* Recent transactions */}
      <SectionHeader title={t('recent_transactions')} action={t('see_all')} onAction={() => router.navigate('/sales')} />
      <Card style={{ paddingVertical: 6 }}>
        {data && data.recent.length === 0 ? (
          <Txt variant="caption" style={{ paddingVertical: 14 }}>
            {t('no_sales_yet')}
          </Txt>
        ) : (
          data?.recent.map((s, i) => (
            <View key={s.id}>
              {i > 0 && <Divider />}
              <SaleRow
                sale={s}
                selecting={sel.active}
                selected={sel.has(s.id)}
                onPress={() => (sel.active ? sel.toggle(s.id) : router.push(`/sale/${s.id}`))}
                onLongPress={() => (sel.active ? sel.toggle(s.id) : sel.start(s.id))}
              />
            </View>
          ))
        )}
      </Card>

      {/* Running low */}
      <SectionHeader title={t('running_low')} />
      <Card style={{ paddingVertical: 4 }}>
        {data && data.lowProducts.length === 0 ? (
          <Txt variant="caption" style={{ paddingVertical: 14 }}>
            {t('all_stock_ok')}
          </Txt>
        ) : (
          data?.lowProducts.map((p, i) => {
            const sc = statusColors(c, stockStatus(p));
            return (
              <View key={p.id}>
                {i > 0 && <Divider />}
                <ListRow
                  title={p.name}
                  subtitle={`${t(sc.key)} · ${t('min_stock')} ${p.min_stock}`}
                  icon={p.stock === 0 ? 'close-circle' : 'warning'}
                  iconColor={sc.fg}
                  iconBg={sc.bg}
                  right={<Txt style={{ fontWeight: '800', fontSize: 18 }} color={sc.fg}>{p.stock}</Txt>}
                  onPress={() => router.push(`/product/${p.id}`)}
                />
              </View>
            );
          })
        )}
      </Card>
      {sel.active && <View style={{ height: 130 }} />}
    </Screen>
    <SelectionBar
      count={sel.count}
      onClose={sel.clear}
      onSelectAll={() => sel.setAll((data?.recent ?? []).map((x) => x.id))}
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
        { icon: 'trash-outline', label: t('delete'), color: 'red', onPress: () => confirmDeleteSales(sel.ids, sel.clear) },
      ]}
    />
    <ExpenseSheet visible={addingExpense} onClose={() => setAddingExpense(false)} />
    </View>
  );
}
