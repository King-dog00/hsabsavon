import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from '@/components/ui';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const { c } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const icon =
    (name: IconName, active: IconName) =>
    ({ color, focused }: { color: ColorValue; focused: boolean }) => <Ionicons name={focused ? active : name} size={24} color={color as string} />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.green,
        tabBarInactiveTintColor: c.faint,
        tabBarStyle: {
          backgroundColor: c.tabBar,
          borderTopColor: c.border,
          height: 68 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 10),
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', lineHeight: 18 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tab_dashboard'), tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="products" options={{ title: t('tab_products'), tabBarIcon: icon('grid-outline', 'grid') }} />
      <Tabs.Screen name="sales" options={{ title: t('tab_sales'), tabBarIcon: icon('receipt-outline', 'receipt') }} />
      <Tabs.Screen name="stats" options={{ title: t('tab_stats'), tabBarIcon: icon('bar-chart-outline', 'bar-chart') }} />
      <Tabs.Screen name="settings" options={{ title: t('tab_settings'), tabBarIcon: icon('settings-outline', 'settings') }} />
    </Tabs>
  );
}
