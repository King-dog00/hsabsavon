import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { OptionSheet } from '@/components/overlays';
import { Screen } from '@/components/Screen';
import { Card, Divider, Field, ListRow, SectionHeader, Txt } from '@/components/ui';
import { expensesCsv, exportBackup, movementsCsv, parseBackup, productsCsv, resetAll, restoreBackup, salesCsv } from '@/db/backup';
import { getDb } from '@/db/client';
import { loadSettings, saveSetting, type Language, type SellMode, type ThemeMode } from '@/db/settings';
import { errorMessage, LANGUAGES, useT } from '@/i18n';
import { useApp } from '@/store/app';
import { useCart } from '@/store/cart';
import { useTheme } from '@/theme';
import { CURRENCIES, formatDate } from '@/utils/format';
import { pickTextFile, shareTextFile, stamp } from '@/utils/files';
import { deleteAllImages } from '@/utils/images';

type Picker = 'currency' | 'language' | 'theme' | 'sellMode' | null;

export default function Settings() {
  const t = useT();
  const { c } = useTheme();
  const settings = useApp((s) => s.settings);
  const account = useApp((s) => s.account);
  const updateSetting = useApp((s) => s.updateSetting);
  const setSettings = useApp((s) => s.setSettings);
  const showToast = useApp((s) => s.showToast);
  const askConfirm = useApp((s) => s.askConfirm);
  const bump = useApp((s) => s.bump);
  const [shopName, setShopName] = useState(settings.shopName);
  const [picker, setPicker] = useState<Picker>(null);

  useEffect(() => setShopName(settings.shopName), [settings.shopName]);

  const run = async (fn: () => Promise<void>, success?: string) => {
    try {
      await fn();
      if (success) showToast(success);
    } catch (e) {
      showToast(errorMessage(settings.language, e), 'error');
    }
  };

  const exportCsv = (kind: 'sales' | 'products' | 'movements' | 'expenses') =>
    run(async () => {
      const db = getDb();
      const make = { sales: salesCsv, products: productsCsv, movements: movementsCsv, expenses: expensesCsv }[kind];
      const content = await make(db);
      await shareTextFile(`hanouti-${kind}-${stamp()}.csv`, content, 'text/csv');
    });

  const backup = () =>
    run(async () => {
      const data = await exportBackup(getDb());
      await shareTextFile(`hanouti-backup-${stamp()}.json`, JSON.stringify(data), 'application/json');
    });

  const reset = () =>
    run(async () => {
      const ok = await askConfirm({ title: t('reset_q'), message: t('reset_text'), confirmLabel: t('delete'), destructive: true });
      if (!ok) return;
      const db = getDb();
      const { language, theme } = settings;
      await resetAll(db);
      useCart.getState().clear();
      deleteAllImages();
      // Keep the chosen language and theme so the app stays readable.
      await saveSetting(db, 'language', language);
      await saveSetting(db, 'theme', theme);
      setSettings(await loadSettings(db));
      bump();
      showToast(t('reset_done'));
    });

  const restore = () =>
    run(async () => {
      const text = await pickTextFile();
      if (text === null) return;
      const data = parseBackup(text);
      const ok = await askConfirm({
        title: t('restore_q'),
        message: t('restore_text', { date: formatDate(data.exported_at, settings.language) }),
        confirmLabel: t('restore'),
        destructive: true,
      });
      if (!ok) return;
      const db = getDb();
      await restoreBackup(db, data);
      useCart.getState().clear();
      setSettings(await loadSettings(db));
      bump();
      showToast(t('restored'));
    });

  const themeLabel = (m: ThemeMode) => t(m === 'system' ? 'theme_system' : m === 'light' ? 'theme_light' : 'theme_dark');
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen title={t('settings')}>
      <Card style={{ paddingVertical: 4 }}>
        <ListRow
          title={t('account')}
          subtitle={account ? t('signed_in_as', { email: account.email }) : t('account_sub_off')}
          icon="person-circle-outline"
          iconColor={c.green}
          iconBg={c.greenSoft}
          onPress={() => router.push('/account')}
        />
      </Card>

      <SectionHeader title={t('shop')} />
      <Card style={{ gap: 6 }}>
        <Field
          label={t('shop_name')}
          placeholder={t('shop_name_ph')}
          value={shopName}
          onChangeText={setShopName}
          onEndEditing={() => updateSetting('shopName', shopName.trim())}
          onBlur={() => updateSetting('shopName', shopName.trim())}
          returnKeyType="done"
        />
        <Divider />
        <ListRow
          title={t('currency')}
          subtitle={CURRENCIES.find((x) => x.symbol === settings.currency)?.label ?? settings.currency}
          icon="cash-outline"
          iconColor={c.green}
          iconBg={c.greenSoft}
          onPress={() => setPicker('currency')}
        />
        <Divider />
        <ListRow
          title={t('language')}
          subtitle={LANGUAGES.find((l) => l.code === settings.language)?.label}
          icon="language-outline"
          iconColor={c.blue}
          iconBg={c.blueSoft}
          onPress={() => setPicker('language')}
        />
        <Divider />
        <ListRow
          title={t('sell_mode')}
          subtitle={settings.sellMode === 'cart' ? t('sell_mode_cart') : t('sell_mode_instant')}
          icon="calculator-outline"
          iconColor={c.orange}
          iconBg={c.orangeSoft}
          onPress={() => setPicker('sellMode')}
        />
        <Divider />
        <ListRow
          title={t('theme')}
          subtitle={themeLabel(settings.theme)}
          icon="contrast-outline"
          iconColor={c.purple}
          iconBg={c.purpleSoft}
          onPress={() => setPicker('theme')}
        />
      </Card>

      <SectionHeader title={t('products')} />
      <Card style={{ paddingVertical: 4 }}>
        <ListRow title={t('supplies')} icon="flask-outline" iconColor={c.orange} iconBg={c.orangeSoft} onPress={() => router.push('/supplies')} />
        <Divider />
        <ListRow title={t('expenses')} icon="wallet-outline" iconColor={c.red} iconBg={c.redSoft} onPress={() => router.push('/expenses')} />
        <Divider />
        <ListRow title={t('day_report')} icon="document-text-outline" iconColor={c.teal} iconBg={c.tealSoft} onPress={() => router.push('/report')} />
        <Divider />
        <ListRow
          title={t('manage_categories')}
          icon="folder-open-outline"
          iconColor={c.orange}
          iconBg={c.orangeSoft}
          onPress={() => router.push('/categories')}
        />
        <Divider />
        <ListRow title={t('movements')} icon="swap-vertical" iconColor={c.teal} iconBg={c.tealSoft} onPress={() => router.push('/movements')} />
      </Card>

      <SectionHeader title={t('export_csv')} />
      <Card style={{ paddingVertical: 4 }}>
        <ListRow title={t('export_sales')} icon="receipt-outline" iconColor={c.green} iconBg={c.greenSoft} onPress={() => exportCsv('sales')} />
        <Divider />
        <ListRow title={t('export_products')} icon="pricetags-outline" iconColor={c.blue} iconBg={c.blueSoft} onPress={() => exportCsv('products')} />
        <Divider />
        <ListRow
          title={t('export_movements')}
          icon="swap-vertical"
          iconColor={c.purple}
          iconBg={c.purpleSoft}
          onPress={() => exportCsv('movements')}
        />
        <Divider />
        <ListRow title={t('export_expenses')} icon="wallet-outline" iconColor={c.red} iconBg={c.redSoft} onPress={() => exportCsv('expenses')} />
      </Card>

      <SectionHeader title={t('data')} />
      <Card style={{ paddingVertical: 4 }}>
        <ListRow
          title={t('backup')}
          subtitle={t('backup_text')}
          icon="cloud-upload-outline"
          iconColor={c.blue}
          iconBg={c.blueSoft}
          onPress={backup}
        />
        <Divider />
        <ListRow title={t('restore')} icon="cloud-download-outline" iconColor={c.orange} iconBg={c.orangeSoft} onPress={restore} />
        <Divider />
        <ListRow
          title={t('reset_all')}
          subtitle={t('reset_sub')}
          icon="refresh-circle-outline"
          iconColor={c.red}
          iconBg={c.redSoft}
          onPress={reset}
        />
      </Card>

      <SectionHeader title={t('about')} />
      <Card style={{ gap: 6 }}>
        <Txt variant="h2">{t('app_name')}</Txt>
        <Txt variant="caption">{t('version', { v: version })}</Txt>
        <Txt variant="caption" style={{ lineHeight: 20 }}>
          {t('about_text')}
        </Txt>
      </Card>
      <View style={{ height: 8 }} />

      <OptionSheet
        visible={picker === 'currency'}
        onClose={() => setPicker(null)}
        title={t('currency')}
        value={settings.currency}
        onSelect={(v) => updateSetting('currency', v)}
        options={CURRENCIES.map((x) => ({ value: x.symbol, label: x.label }))}
      />
      <OptionSheet<Language>
        visible={picker === 'language'}
        onClose={() => setPicker(null)}
        title={t('language')}
        value={settings.language}
        onSelect={(v) => updateSetting('language', v)}
        options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
      />
      <OptionSheet<SellMode>
        visible={picker === 'sellMode'}
        onClose={() => setPicker(null)}
        title={t('sell_mode')}
        value={settings.sellMode}
        onSelect={(v) => updateSetting('sellMode', v)}
        options={[
          { value: 'cart', label: t('sell_mode_cart') },
          { value: 'instant', label: t('sell_mode_instant') },
        ]}
      />
      <OptionSheet<ThemeMode>
        visible={picker === 'theme'}
        onClose={() => setPicker(null)}
        title={t('theme')}
        value={settings.theme}
        onSelect={(v) => updateSetting('theme', v)}
        options={(['system', 'light', 'dark'] as ThemeMode[]).map((m) => ({ value: m, label: themeLabel(m) }))}
      />
    </Screen>
  );
}
