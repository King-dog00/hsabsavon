import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { BarChart, RankBars } from '@/components/charts';
import { HScroll } from '@/components/HScroll';
import { Screen } from '@/components/Screen';
import { InfoNote, StatCard } from '@/components/widgets';
import { Card, Chip, Row, SectionHeader, Txt } from '@/components/ui';
import { dailyRevenue, financialStats, monthlyRevenue } from '@/db/stats';
import { useMoney, useQuery } from '@/hooks/data';
import { useT, type TKey } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { periodRange, type PeriodKey } from '@/utils/dates';
import { compactMoney, monthName, shortDay } from '@/utils/format';

const PERIODS: PeriodKey[] = ['today', 'week', 'month', 'year', 'all'];

export default function Stats() {
  const t = useT();
  const { c } = useTheme();
  const money = useMoney();
  const lang = useApp((s) => s.settings.language);
  const [period, setPeriod] = useState<PeriodKey>('month');
  const range = useMemo(() => periodRange(period), [period]);

  const { data: f } = useQuery((db) => financialStats(db, range.from, range.to), [range.from, range.to]);
  const { data: daily } = useQuery((db) => dailyRevenue(db, 7), []);
  const { data: monthly } = useQuery((db) => monthlyRevenue(db, 6), []);

  const hasCostData = f ? f.revenue - f.revenueWithoutCost > 0 : false;
  const profitAvailable = f ? f.revenue === 0 || hasCostData : true;
  const margin = f && f.revenue - f.revenueWithoutCost > 0 ? Math.round((f.grossProfit / (f.revenue - f.revenueWithoutCost)) * 100) : null;

  return (
    <Screen title={t('statistics')}>
      <HScroll>
        {PERIODS.map((p) => (
          <Chip key={p} label={t(`period_${p}` as TKey)} active={period === p} onPress={() => setPeriod(p)} />
        ))}
      </HScroll>

      <Row gap={12}>
        <StatCard label={t('total_revenue')} value={money(f?.revenue ?? 0)} icon="trending-up" accent="green" sub={t('n_sales', { n: f?.salesCount ?? 0 })} />
        <StatCard
          label={t('gross_profit')}
          value={profitAvailable ? money(f?.grossProfit ?? 0) : '—'}
          icon="wallet-outline"
          accent="purple"
          sub={margin !== null ? t('margin', { p: margin }) : undefined}
        />
      </Row>
      <Row gap={12}>
        <StatCard label={t('cogs')} value={profitAvailable ? money(f?.cogs ?? 0) : '—'} icon="pricetag-outline" accent="orange" />
        <StatCard label={t('units_sold')} value={String(f?.units ?? 0)} icon="cube-outline" accent="blue" />
      </Row>
      <Row gap={12}>
        <StatCard label={t('expenses')} value={money(f?.expenses ?? 0)} icon="wallet-outline" accent="red" onPress={() => router.push('/expenses')} />
        <StatCard
          label={t('net_profit')}
          value={money(f?.net ?? 0)}
          icon="trending-up"
          accent={(f?.net ?? 0) < 0 ? 'red' : 'teal'}
          sub={t('net_profit_hint')}
          onPress={() => router.push('/report')}
        />
      </Row>

      {f && f.unitsWithoutCost > 0 && (
        <InfoNote
          text={
            hasCostData
              ? t('profit_incomplete', { units: f.unitsWithoutCost, amount: money(f.revenueWithoutCost) })
              : t('profit_unavailable')
          }
        />
      )}

      <SectionHeader title={t('daily_revenue')} />
      <Card>
        {daily && (
          <BarChart
            color={c.green}
            formatValue={compactMoney}
            data={daily.map((d) => ({ label: shortDay(d.start, lang), value: d.value }))}
          />
        )}
      </Card>

      <SectionHeader title={t('monthly_revenue')} />
      <Card>
        {monthly && (
          <BarChart
            color={c.blue}
            formatValue={compactMoney}
            data={monthly.map((m) => ({ label: monthName(new Date(m.start).getMonth(), lang).slice(0, lang === 'ar' ? 6 : 4), value: m.value }))}
          />
        )}
      </Card>

      <SectionHeader title={t('best_sellers')} />
      <Card>
        {f && f.bestSellers.length > 0 ? (
          <RankBars
            colors={[c.purple, c.blue, c.green, c.orange, c.pink]}
            data={f.bestSellers.map((b) => ({ label: b.name, value: b.units, caption: `${b.units} · ${money(b.revenue)}` }))}
          />
        ) : (
          <View style={{ paddingVertical: 10 }}>
            <Txt variant="caption">{t('no_data')}</Txt>
          </View>
        )}
      </Card>
    </Screen>
  );
}
