import { FlatList, View } from 'react-native';
import { MovementSelection } from '@/components/MovementSelection';
import { MovementRow } from '@/components/widgets';
import { Divider, EmptyState, Txt } from '@/components/ui';
import { listMovements } from '@/db/inventory';
import { useQuery } from '@/hooks/data';
import { useSelection } from '@/hooks/selection';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

/** Full inventory movement history (audit log of every stock change). */
export default function Movements() {
  const t = useT();
  const { c } = useTheme();
  const sel = useSelection();
  const { data } = useQuery((db) => listMovements(db, { limit: 500 }), []);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: sel.active ? 150 : 40 }}
        data={data ?? []}
        extraData={sel.ids}
        keyExtractor={(m) => m.id}
        ItemSeparatorComponent={Divider}
        ListEmptyComponent={data ? <EmptyState icon="swap-vertical" title={t('no_movements')} /> : undefined}
        ListHeaderComponent={
          data && data.length > 0 ? (
            <Txt variant="caption" center style={{ marginBottom: 8 }}>
              {t('long_press_hint')}
            </Txt>
          ) : undefined
        }
        renderItem={({ item }) => (
          <MovementRow
            m={item}
            showProduct
            selecting={sel.active}
            selected={sel.has(item.id)}
            onPress={sel.active ? () => sel.toggle(item.id) : undefined}
            onLongPress={() => (sel.active ? sel.toggle(item.id) : sel.start(item.id))}
          />
        )}
      />
      <MovementSelection sel={sel} movements={data ?? []} />
    </View>
  );
}
