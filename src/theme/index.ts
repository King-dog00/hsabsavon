import { useColorScheme } from 'react-native';
import { useApp } from '../store/app';

const light = {
  bg: '#F4F6FB',
  card: '#FFFFFF',
  cardAlt: '#F8FAFC',
  text: '#0F172A',
  muted: '#64748B',
  faint: '#94A3B8',
  border: '#E2E8F0',
  input: '#F1F5F9',
  overlay: 'rgba(15, 23, 42, 0.45)',
  green: '#16A34A',
  blue: '#2563EB',
  orange: '#EA580C',
  purple: '#9333EA',
  red: '#DC2626',
  pink: '#DB2777',
  teal: '#0D9488',
  greenSoft: '#DCFCE7',
  blueSoft: '#DBEAFE',
  orangeSoft: '#FFEDD5',
  purpleSoft: '#F3E8FF',
  redSoft: '#FEE2E2',
  pinkSoft: '#FCE7F3',
  tealSoft: '#CCFBF1',
  onColor: '#FFFFFF',
  tabBar: '#FFFFFF',
};

export type Colors = typeof light;

const dark: Colors = {
  bg: '#0B1120',
  card: '#151E2E',
  cardAlt: '#1B2638',
  text: '#F1F5F9',
  muted: '#94A3B8',
  faint: '#64748B',
  border: '#243044',
  input: '#1E293B',
  overlay: 'rgba(0, 0, 0, 0.6)',
  green: '#22C55E',
  blue: '#60A5FA',
  orange: '#FB923C',
  purple: '#C084FC',
  red: '#F87171',
  pink: '#F472B6',
  teal: '#2DD4BF',
  greenSoft: '#11291C',
  blueSoft: '#132544',
  orangeSoft: '#36210F',
  purpleSoft: '#271A3D',
  redSoft: '#3A1517',
  pinkSoft: '#361527',
  tealSoft: '#0E2B2A',
  onColor: '#FFFFFF',
  tabBar: '#111827',
};

export type Accent = 'green' | 'blue' | 'orange' | 'purple' | 'pink' | 'teal' | 'red';
export const PRODUCT_ACCENTS: Accent[] = ['green', 'blue', 'orange', 'purple', 'pink', 'teal'];

export function soft(c: Colors, a: Accent): string {
  return c[`${a}Soft` as keyof Colors];
}

export function useTheme() {
  const mode = useApp((s) => s.settings.theme);
  const system = useColorScheme();
  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  return { c: isDark ? dark : light, isDark };
}

export const radius = { sm: 10, md: 16, lg: 22, xl: 28 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
