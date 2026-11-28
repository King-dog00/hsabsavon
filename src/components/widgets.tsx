import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import type { InventoryMovement, MovementType, SaleListRow } from '../db/types';
import { useMoney } from '../hooks/data';
import { useDirection, useT, type TKey } from '../i18n';
import { useApp } from '../store/app';
import { soft, useTheme, type Accent } from '../theme';
import { formatDateTime, formatTime } from '../utils/format';
import { sameDay } from '../utils/dates';
import { SelectCheck } from './selection';
import { Badge, IconBubble, PressScale, Row, Txt, type IconName } from './ui';

export function StatCard({
  label,
  value,
  icon,
  accent,
  sub,
  onPress,
}: {
  label: string;
  value: string;
  icon: IconName;
  accent: Accent;
  sub?: string;
  onPress?: () => void;
}) {
  const { c } = useTheme();
  return (
    <PressScale
      onPress={onPress}
      accessibilityLabel={label}
      style={{ backgroundColor: soft(c, accent), borderRadius: 24, padding: 16, gap: 10, flex: 1, minHeight: 128 }}
    >
      <IconBubble icon={icon} color={c.onColor} bg={c[accent]} size={40} />
      <View style={{ gap: 2 }}>
        <Txt style={{ fontSize: 24, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Txt>
        <Txt variant="caption" numberOfLines={1}>
          {label}
        </Txt>
        {sub ? (
          <Txt variant="caption" color={c[accent]} style={{ fontWeight: '700' }} numberOfLines={1}>
            {sub}
          </Txt>
        ) : null}
      </View>
    </PressScale>
  );
}

export function SaleRow({
  sale,
  onPress,
  onLongPress,
  selecting,
  selected,
}: {
  sale: SaleListRow;
  onPress?: () => void;
  onLongPress?: () => void;
  selecting?: boolean;
  selected?: boolean;
}) {
  const { c, isDark } = useTheme();
  const t = useT();
  const money = useMoney();
  const lang = useApp((s) => s.settings.language);
  const reversed = sale.status === 'reversed';
  const when = sameDay(sale.created_at, Date.now()) ? formatTime(sale.created_at) : formatDateTime(sale.created_at, lang);
  return (
    <PressScale
      onPress={onPress}
      onLongPress={onLongPress}
      ripple={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}
      accessibilityLabel={sale.products}
      style={{ paddingVertical: 10, paddingHorizontal: 6, borderRadius: 14, backgroundColor: selected ? c.blueSoft : 'transparent' }}
    >
      <Row gap={12}>
        {selecting && <SelectCheck selected={!!selected} />}
        <IconBubble
          icon={reversed ? 'arrow-undo' : 'bag-check'}
          color={reversed ? c.red : c.green}
          bg={reversed ? c.redSoft : c.greenSoft}
          size={42}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label" numberOfLines={1} style={{ fontSize: 16, textDecorationLine: reversed ? 'line-through' : 'none' }}>
            {sale.products}
          </Txt>
          <Txt variant="caption" numberOfLines={1}>
            {sale.units} × {money(sale.first_unit_price)} · {when}
          </Txt>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text
            style={{
              fontSize: 16,
              fontWeight: '800',
              color: reversed ? c.faint : c.text,
              textDecorationLine: reversed ? 'line-through' : 'none',
            }}
          >
            {money(sale.total)}
          </Text>
          {reversed && <Badge label={t('reversed')} color={c.red} bg={c.redSoft} />}
        </View>
      </Row>
    </PressScale>
  );
}

const MV_STYLE: Record<MovementType, { icon: IconName; accent: Accent }> = {
  initial: { icon: 'flag', accent: 'blue' },
  sale: { icon: 'cart', accent: 'green' },
  sale_reversal: { icon: 'arrow-undo', accent: 'orange' },
  restock: { icon: 'add-circle', accent: 'blue' },
  damage: { icon: 'warning', accent: 'red' },
  loss: { icon: 'help-circle', accent: 'red' },
  correction: { icon: 'create', accent: 'purple' },
};

export function MovementRow({
  m,
  showProduct,
  onPress,
  onLongPress,
  selecting,
  selected,
}: {
  m: InventoryMovement;
  showProduct?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  selecting?: boolean;
  selected?: boolean;
}) {
  const { c, isDark } = useTheme();
  const t = useT();
  const lang = useApp((s) => s.settings.language);
  const st = MV_STYLE[m.type];
  const positive = m.quantity_change > 0;
  const undone = m.undone_at !== null;
  const content = (
    <Row gap={12} style={{ paddingVertical: 10 }}>
      {selecting && <SelectCheck selected={!!selected} />}
      <IconBubble icon={st.icon} color={c[st.accent]} bg={soft(c, st.accent)} size={38} />
      <View style={{ flex: 1, gap: 2 }}>
        <Row gap={6}>
          <Txt variant="label" numberOfLines={1} style={{ flexShrink: 1, textDecorationLine: undone ? 'line-through' : 'none' }}>
            {showProduct ? `${m.product_name} · ` : ''}
            {t(`mv_${m.type}` as TKey)}
          </Txt>
          {undone && <Badge label={t('undone_badge')} color={c.red} bg={c.redSoft} />}
          {m.undo_of && <Ionicons name="arrow-undo" size={14} color={c.purple} />}
        </Row>
        <Txt variant="caption" numberOfLines={2}>
          {formatDateTime(m.created_at, lang)}
          {m.reason ? ` · ${m.reason}` : ''}
        </Txt>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontWeight: '800', fontSize: 16, color: undone ? c.faint : positive ? c.green : c.red, textDecorationLine: undone ? 'line-through' : 'none' }}>
          {positive ? '+' : ''}
          {m.quantity_change}
        </Text>
        <Text style={{ fontSize: 12, color: c.muted, writingDirection: 'ltr' }}>
          {'\u200E'}
          {m.stock_before} → {m.stock_after}
        </Text>
      </View>
    </Row>
  );
  if (!onPress && !onLongPress) return content;
  return (
    <PressScale
      onPress={onPress}
      onLongPress={onLongPress}
      ripple={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}
      style={{ paddingHorizontal: 6, borderRadius: 14, backgroundColor: selected ? c.blueSoft : 'transparent' }}
    >
      {content}
    </PressScale>
  );
}

export function InfoNote({ text, accent = 'orange', icon = 'information-circle' }: { text: string; accent?: Accent; icon?: IconName }) {
  const { c } = useTheme();
  const dir = useDirection();
  return (
    <View style={{ flexDirection: dir.row, gap: 10, backgroundColor: soft(c, accent), padding: 12, borderRadius: 16, alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={20} color={c[accent]} />
      <Txt variant="caption" color={c.text} style={{ flex: 1, lineHeight: 20 }}>
        {text}
      </Txt>
    </View>
  );
}
