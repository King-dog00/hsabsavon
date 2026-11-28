import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { authEnabled, downloadBackup, signInWithEmail, signInWithProvider, signOut, signUpWithEmail, uploadBackup } from '@/auth/supabase';
import { InfoNote } from '@/components/widgets';
import { Button, Card, Field, IconBubble, ListRow, Txt } from '@/components/ui';
import { exportBackup, parseBackup, restoreBackup } from '@/db/backup';
import { getDb } from '@/db/client';
import { loadSettings } from '@/db/settings';
import { errorMessage, useT } from '@/i18n';
import { useApp } from '@/store/app';
import { useTheme } from '@/theme';
import { formatDate, formatDateTime } from '@/utils/format';

/** Optional online account: sign in with Google, Facebook or email, and keep an online copy of the data. */
export default function AccountScreen() {
  const t = useT();
  const { c } = useTheme();
  const account = useApp((s) => s.account);
  const settings = useApp((s) => s.settings);
  const lang = settings.language;
  const updateSetting = useApp((s) => s.updateSetting);
  const showToast = useApp((s) => s.showToast);
  const askConfirm = useApp((s) => s.askConfirm);
  const setSettings = useApp((s) => s.setSettings);
  const bump = useApp((s) => s.bump);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      showToast(errorMessage(lang, e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const content = !authEnabled ? (
    <Card style={{ gap: 12, alignItems: 'center' }}>
      <IconBubble icon="cloud-offline-outline" color={c.orange} bg={c.orangeSoft} size={64} />
      <Txt variant="h2" center>
        {t('auth_off_title')}
      </Txt>
      <Txt variant="caption" center style={{ fontSize: 15, lineHeight: 22 }}>
        {t('auth_off_text')}
      </Txt>
    </Card>
  ) : account ? (
    <>
      <Card style={{ gap: 12, alignItems: 'center' }}>
        <IconBubble icon="person-circle-outline" color={c.green} bg={c.greenSoft} size={64} />
        <Txt variant="h2" center>
          {t('signed_in_as', { email: account.email })}
        </Txt>
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        <ListRow
          title={t('auto_backup')}
          subtitle={`${t('auto_backup_hint')}\n${t('last_backup', {
            d: settings.lastCloudBackup ? formatDateTime(settings.lastCloudBackup, settings.language) : t('backup_never'),
          })}`}
          icon="sync-outline"
          iconColor={c.blue}
          iconBg={c.blueSoft}
          chevron={false}
          right={<Switch value={settings.autoBackup} onValueChange={(v) => updateSetting('autoBackup', v)} />}
        />
      </Card>
      <Button
        title={t('cloud_backup')}
        icon="cloud-upload-outline"
        color="blue"
        loading={busy === 'up'}
        onPress={() =>
          run('up', async () => {
            await uploadBackup(await exportBackup(getDb()));
            await updateSetting('lastCloudBackup', Date.now());
            showToast(t('cloud_saved'));
          })
        }
      />
      <Button
        title={t('cloud_restore')}
        icon="cloud-download-outline"
        kind="soft"
        color="blue"
        loading={busy === 'down'}
        onPress={() =>
          run('down', async () => {
            const text = await downloadBackup();
            if (!text) {
              showToast(t('cloud_empty'), 'info');
              return;
            }
            const data = parseBackup(text);
            const ok = await askConfirm({
              title: t('restore_q'),
              message: t('restore_text', { date: formatDate(data.exported_at, lang) }),
              confirmLabel: t('restore'),
              destructive: true,
            });
            if (!ok) return;
            const db = getDb();
            await restoreBackup(db, data);
            setSettings(await loadSettings(db));
            bump();
            showToast(t('restored'));
          })
        }
      />
      <Button
        title={t('sign_out')}
        icon="log-out-outline"
        kind="ghost"
        color="red"
        onPress={() => run('out', async () => {
          await signOut();
          showToast(t('signed_out'));
        })}
      />
    </>
  ) : (
    <>
      <SocialButton
        label={t('continue_google')}
        letter="G"
        color="#EA4335"
        loading={busy === 'google'}
        onPress={() => run('google', async () => {
          if (await signInWithProvider('google')) showToast(t('signed_in'));
        })}
      />
      <SocialButton
        label={t('continue_facebook')}
        letter="f"
        color="#1877F2"
        loading={busy === 'facebook'}
        onPress={() => run('facebook', async () => {
          if (await signInWithProvider('facebook')) showToast(t('signed_in'));
        })}
      />
      <Txt variant="caption" center style={{ marginVertical: 4 }}>
        {t('or_email')}
      </Txt>
      <Card style={{ gap: 12 }}>
        <Field label={t('email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <Button
          title={mode === 'in' ? t('sign_in') : t('sign_up')}
          loading={busy === 'email'}
          disabled={!email.trim() || !password}
          onPress={() =>
            run('email', async () => {
              if (mode === 'in') {
                await signInWithEmail(email, password);
                showToast(t('signed_in'));
              } else if (await signUpWithEmail(email, password)) {
                showToast(t('check_email'), 'info');
                setMode('in');
              } else {
                showToast(t('signed_in'));
              }
            })
          }
        />
        <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')} hitSlop={8}>
          <Text style={{ color: c.blue, fontWeight: '600', textAlign: 'center' }}>
            {mode === 'in' ? t('no_account_yet') : t('have_account')}
          </Text>
        </Pressable>
      </Card>
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {content}
        <InfoNote text={t('account_why')} accent="blue" icon="shield-checkmark-outline" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function SocialButton({ label, letter, color, onPress, loading }: { label: string; letter: string; color: string; onPress: () => void; loading: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={loading ? undefined : onPress}
      style={({ pressed }) => ({
        height: 54,
        borderRadius: 16,
        backgroundColor: c.card,
        borderWidth: 1,
        borderColor: c.border,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        opacity: pressed || loading ? 0.6 : 1,
      })}
    >
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>{letter}</Text>
      </View>
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}
