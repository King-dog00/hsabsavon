import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { EXPENSE_ICONS, ExpenseSheet, SupplyBanner } from '@/components/cafe';
import { Screen } from '@/components/Screen';
import { Button, Card, Divider, IconButton, ListRow, Row, SectionHeader, Txt } from '@/components/ui';
import { lowSupplies } from '@/db/supplies';
import { dayReport } from '@/db/stats';
import { useMoney, useQuery } from '@/hooks/data';
import { useDirection, useT, type TKey } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { addDays, startOfDay } from '@/utils/dates';
import { formatDate, formatTime } from '@/utils/format';

/** End-of-day report: money in, money out, what is left, and what sold. Browse previous days. */
export default function Report() {
  const t = useT();
  const { c } = useTheme();
  const dir = useDirection();
  const money = useMoney();
  const settings = useApp((s) => s.settings);
  const [day, setDay] = useState(() => startOfDay(Date.now()));
  const [adding, setAdding] = useState(false);
  const { data: r } = useQuery((db) => dayReport(db, day), [day]);
  const { data: low } = useQuery((db) => lowSupplies(db), []);
  const isToday = day === startOfDay(Date.now());
  const loss = (r?.net ?? 0) < 0;

  const share = () => {
    if (!r) return;
    const lines = [
      `${settings.shopName || t('app_name')} · ${t('day_report')}`,
      formatDate(day, settings.language),
      '',
      `${t('report_income')}: ${money(r.revenue)} (${t('n_sales', { n: r.salesCount })})`,
      `${t('report_expenses')}: ${money(r.expenses)}`,
      `${loss ? t('report_loss') : t('report_net')}: ${money(Math.abs(r.net))}`,
      '',
      `${t('report_sold')}:`,
      ...r.products.map((p) => `• ${p.name} × ${p.units} = ${money(p.revenue)}`),
      ...(r.expenseLines.length
        ? ['', `${t('expenses')}:`, ...r.expenseLines.map((e) => `• ${e.note || t(`exp_cat_${e.category}` as TKey)}: ${money(e.amount)}`)]
        : []),
    ];
    Share.share({ message: lines.join('\n') }).catch(() => undefined);
  };

  const big = (label: string, value: string, fg: string, bg: string, icon: keyof typeof Ionicons.glyphMap) => (
    <Row gap={12} style={{ backgroundColor: bg, borderRadius: 20, padding: 14 }}>
      <Ionicons name={icon} size={26} color={fg} />
      <Txt variant="label" style={{ flex: 1, fontSize: 16 }}>
        {label}
      </Txt>
      <Txt style={{ fontSize: 24, fontWeight: '900' }} color={fg} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
    </Row>
  );

  return (
    <>
      <Screen>
        {/* Day picker: previous / next day */}
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton
            icon={dir.row === 'row' ? 'chevron-back' : 'chevron-forward'}
            onPress={() => setDay(addDays(day, -1))}
            label="-1"
            size={44}
          />
          <View style={{ alignItems: 'center' }}>
            <Txt variant="h2">{isToday ? t('today') : formatDate(day, settings.language)}</Txt>
            {isToday && <Txt variant="caption">{formatDate(day, settings.language)}</Txt>}
          </View>
          <View style={{ opacity: isToday ? 0.3 : 1 }}>
            <IconButton
              icon={dir.row === 'row' ? 'chevron-forward' : 'chevron-back'}
              onPress={() => !isToday && setDay(addDays(day, 1))}
              label="+1"
              size={44}
            />
          </View>
        </Row>

        {r && (
          <>
            <View style={{ gap: 8 }}>
              {big(t('report_income'), money(r.revenue), c.green, c.greenSoft, 'arrow-down-circle')}
              {big(t('report_expenses'), money(r.expenses), c.red, c.redSoft, 'arrow-up-circle')}
              <View style={{ backgroundColor: loss ? c.red : c.green, borderRadius: 24, padding: 18, alignItems: 'center', gap: 2 }}>
                <Txt color="#fff" style={{ fontWeight: '700' }}>
                  {loss ? t('report_loss') : t('report_net')}
                </Txt>
                <Txt color="#fff" style={{ fontSize: 40, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
                  {money(Math.abs(r.net))}
                </Txt>
                <Txt color="#fff" variant="caption" style={{ opacity: 0.9 }}>
                  {t('net_profit_hint')}
                </Txt>
              </View>
            </View>

            <Row gap={8} style={{ justifyContent: 'center' }}>
              <Txt variant="caption">{t('n_sales', { n: r.salesCount })}</Txt>
              <Txt variant="caption">·</Txt>
              <Txt variant="caption">{t('units_today', { n: r.units })}</Txt>
            </Row>
            {r.firstSale !== null && r.lastSale !== null && (
              <Txt variant="caption" center>
                {t('report_hours', { a: formatTime(r.firstSale), b: formatTime(r.lastSale) })}
              </Txt>
            )}

            {isToday && <SupplyBanner supplies={low} />}

            <SectionHeader title={t('report_sold')} />
            <Card style={{ paddingVertical: 6 }}>
              {r.products.length === 0 ? (
                <Txt variant="caption" style={{ paddingVertical: 12 }}>
                  {t('report_empty')}
                </Txt>
              ) : (
                r.products.map((p, i) => (
                  <View key={p.name + i}>
                    {i > 0 && <Divider />}
                    <Row style={{ paddingVertical: 10 }} gap={10}>
                      <View
                        style={{ minWidth: 40, height: 32, borderRadius: 10, backgroundColor: c.greenSoft, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Txt style={{ fontWeight: '800' }} color={c.green}>
                          ×{p.units}
                        </Txt>
                      </View>
                      <Txt variant="label" style={{ flex: 1, fontSize: 16 }} numberOfLines={1}>
                        {p.name}
                      </Txt>
                      <Txt variant="label">{money(p.revenue)}</Txt>
                    </Row>
                  </View>
                ))
              )}
            </Card>

            <SectionHeader title={t('expenses')} action={t('add_expense')} onAction={() => setAdding(true)} />
            <Card style={{ paddingVertical: 4 }}>
              {r.expenseLines.length === 0 ? (
                <Txt variant="caption" style={{ paddingVertical: 12 }}>
                  {t('no_expenses')}
                </Txt>
              ) : (
                r.expenseLines.map((e, i) => (
                  <View key={e.id}>
                    {i > 0 && <Divider />}
                    <ListRow
                      title={e.note || t(`exp_cat_${e.category}` as TKey)}
                      subtitle={`${t(`exp_cat_${e.category}` as TKey)} · ${formatTime(e.created_at)}`}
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
                ))
              )}
            </Card>

            <Button title={t('share_report')} icon="share-social-outline" kind="soft" color="blue" size="lg" onPress={share} />
          </>
        )}
      </Screen>
      <ExpenseSheet visible={adding} onClose={() => setAdding(false)} />
    </>
  );
}
