import { useState } from 'react';
import { View } from 'react-native';
import { fmtQty, SUPPLY_ICONS, SupplySheet, supplyColors, useSupplyText } from '@/components/cafe';
import { Screen } from '@/components/Screen';
import { InfoNote } from '@/components/widgets';
import { Button, Card, Divider, ListRow, Txt } from '@/components/ui';
import { listSupplies, supplyStatus, type Supply } from '@/db/supplies';
import { useQuery } from '@/hooks/data';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

/** Café supplies (cups, milk, coffee, gas, water…) with their level and alert threshold. */
export default function Supplies() {
  const t = useT();
  const { c } = useTheme();
  const text = useSupplyText();
  const { data: supplies } = useQuery((db) => listSupplies(db), []);
  const [editing, setEditing] = useState<Supply | 'new' | null>(null);

  return (
    <>
      <Screen>
        <InfoNote text={t('supply_hint')} accent="blue" icon="notifications-outline" />
        <Card style={{ paddingVertical: 4 }}>
          {supplies?.map((s, i) => {
            const st = supplyStatus(s);
            const sc = supplyColors(c, st);
            const { name, unit } = text(s);
            return (
              <View key={s.id}>
                {i > 0 && <Divider />}
                <ListRow
                  title={name}
                  subtitle={st === 'unset' ? t('supply_unset') : `${t(sc.key)} · ${t('supply_alert_level')} ${fmtQty(s.min_level)} ${unit}`}
                  icon={s.key ? SUPPLY_ICONS[s.key] : 'cube-outline'}
                  iconColor={sc.fg}
                  iconBg={sc.bg}
                  right={
                    st === 'unset' ? undefined : (
                      <View style={{ alignItems: 'center', minWidth: 56 }}>
                        <Txt style={{ fontSize: 22, fontWeight: '800' }} color={sc.fg}>
                          {fmtQty(s.quantity)}
                        </Txt>
                        <Txt variant="caption">{unit}</Txt>
                      </View>
                    )
                  }
                  onPress={() => setEditing(s)}
                />
              </View>
            );
          })}
        </Card>
        <Button title={t('add_supply')} icon="add" kind="soft" color="blue" onPress={() => setEditing('new')} />
      </Screen>
      <SupplySheet supply={editing} onClose={() => setEditing(null)} />
    </>
  );
}
