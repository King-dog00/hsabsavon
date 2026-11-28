import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from '@/auth/supabase';
import { ConfirmHost, ToastHost } from '@/components/overlays';
import { Button, Txt } from '@/components/ui';
import { initDb } from '@/db/client';
import { loadSettings } from '@/db/settings';
import { useAutoBackup } from '@/hooks/autoBackup';
import { translate, useT } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';

// Layout direction is handled in JS (see useDirection) so the language can change instantly.
I18nManager.allowRTL(false);

export default function RootLayout() {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const setSettings = useApp((s) => s.setSettings);

  const boot = useCallback(async () => {
    setState('loading');
    try {
      const db = await initDb();
      setSettings(await loadSettings(db));
      setState('ready');
    } catch (e) {
      console.error(e);
      setState('error');
    }
  }, [setSettings]);

  useEffect(() => {
    boot();
  }, [boot]);

  // Keep the signed-in account (optional) in the store.
  const setAccount = useApp((s) => s.setAccount);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setAccount(data.session?.user.email ? { email: data.session.user.email } : null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) =>
      setAccount(session?.user.email ? { email: session.user.email } : null),
    );
    return () => data.subscription.unsubscribe();
  }, [setAccount]);

  return (
    <SafeAreaProvider>
      {state === 'ready' ? <AppStack /> : <Splash error={state === 'error'} onRetry={boot} />}
    </SafeAreaProvider>
  );
}

function Splash({ error, onRetry }: { error: boolean; onRetry: () => void }) {
  const { c } = useTheme();
  const lang = useApp((s) => s.settings.language);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
      {error ? (
        <>
          <Txt variant="h2" center>
            {translate(lang, 'err_init')}
          </Txt>
          <Button title={translate(lang, 'retry')} onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator size="large" color={c.green} />
      )}
    </View>
  );
}

function AppStack() {
  const { c, isDark } = useTheme();
  const t = useT();
  useAutoBackup();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('tab_dashboard') }} />
        <Stack.Screen name="product/form" options={{ title: t('add_product'), presentation: 'modal' }} />
        <Stack.Screen name="product/[id]" options={{ title: t('product_details') }} />
        <Stack.Screen name="sale/[id]" options={{ title: t('sale_details') }} />
        <Stack.Screen name="movements" options={{ title: t('movements') }} />
        <Stack.Screen name="categories" options={{ title: t('categories') }} />
        <Stack.Screen name="account" options={{ title: t('account') }} />
        <Stack.Screen name="supplies" options={{ title: t('supplies') }} />
        <Stack.Screen name="expenses" options={{ title: t('expenses') }} />
        <Stack.Screen name="report" options={{ title: t('day_report') }} />
      </Stack>
      <ToastHost />
      <ConfirmHost />
    </>
  );
}
