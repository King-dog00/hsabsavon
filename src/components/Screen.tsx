import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Row, Txt } from './ui';

/** Tab screen container: safe area, big title, optional right actions. */
export function Screen({
  title,
  subtitle,
  right,
  children,
  scroll = true,
  contentStyle,
  onRefresh,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  onRefresh?: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const header = title ? (
    <Row style={{ justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: insets.top + 10, paddingBottom: 10 }}>
      <View style={{ flex: 1 }}>
        {subtitle ? <Txt variant="caption">{subtitle}</Txt> : null}
        <Txt variant="title" numberOfLines={1}>
          {title}
        </Txt>
      </View>
      {right}
    </Row>
  ) : null; // stack screens already have a native header
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {header}
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      <ScrollView
        contentContainerStyle={[{ padding: 16, paddingTop: 4, paddingBottom: 32, gap: 14 }, contentStyle]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={false} onRefresh={onRefresh} /> : undefined}
      >
        {children}
      </ScrollView>
    </View>
  );
}
