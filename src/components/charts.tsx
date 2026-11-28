import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { useDirection } from '../i18n';
import { useTheme } from '../theme';
import { Row, Txt } from './ui';

/** Simple animated vertical bar chart built from Views (no native dependency). */
export function BarChart({
  data,
  color,
  height = 160,
  formatValue,
}: {
  data: { label: string; value: number }[];
  color: string;
  height?: number;
  formatValue: (v: number) => string;
}) {
  const { c } = useTheme();
  const dir = useDirection();
  const max = Math.max(1, ...data.map((d) => d.value));
  const anim = useRef(new Animated.Value(0)).current;
  const key = data.map((d) => d.value).join(',');

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 500, useNativeDriver: false }).start();
  }, [key, anim]);

  const lastIndex = data.length - 1;
  return (
    <View style={{ flexDirection: dir.row, alignItems: 'flex-end', gap: 6, height: height + 40 }}>
      {data.map((d, i) => {
        const h = (d.value / max) * height;
        return (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: height + 40 }}>
            <Text style={{ fontSize: 10, color: c.muted, marginBottom: 4 }} numberOfLines={1}>
              {d.value > 0 ? formatValue(d.value) : ''}
            </Text>
            <Animated.View
              style={{
                width: '78%',
                maxWidth: 34,
                height: anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(d.value > 0 ? 4 : 2, h)] }),
                backgroundColor: d.value > 0 ? color : c.border,
                opacity: i === lastIndex ? 1 : 0.75,
                borderRadius: 8,
              }}
            />
            <Text style={{ fontSize: 10, color: i === lastIndex ? c.text : c.muted, marginTop: 6, fontWeight: i === lastIndex ? '700' : '400' }} numberOfLines={1}>
              {d.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Horizontal bars for rankings (best sellers). */
export function RankBars({
  data,
  colors,
}: {
  data: { label: string; value: number; caption: string }[];
  colors: string[];
}) {
  const { c } = useTheme();
  const dir = useDirection();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View style={{ gap: 14 }}>
      {data.map((d, i) => (
        <View key={i} style={{ gap: 6 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="label" numberOfLines={1} style={{ flex: 1 }}>
              {i + 1}. {d.label}
            </Txt>
            <Txt variant="caption">{d.caption}</Txt>
          </Row>
          <View style={{ height: 12, backgroundColor: c.input, borderRadius: 6, overflow: 'hidden', flexDirection: dir.row }}>
            <View style={{ width: `${(d.value / max) * 100}%`, backgroundColor: colors[i % colors.length], borderRadius: 6 }} />
          </View>
        </View>
      ))}
    </View>
  );
}
