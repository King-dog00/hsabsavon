import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import Storage from 'expo-sqlite/kv-store';
import * as WebBrowser from 'expo-web-browser';
import { AppError } from '../db/types';

// Optional online account. The app works fully offline without it.
// To enable it, create a free Supabase project and put its URL and anon key in a .env file:
//   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
//   EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

WebBrowser.maybeCompleteAuthSession();

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: {
          storage: Storage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          flowType: 'pkce',
        },
      })
    : null;

export const authEnabled = supabase !== null;

function client(): SupabaseClient {
  if (!supabase) throw new AppError('err_auth_disabled');
  return supabase;
}

function authError(e: { message?: string } | null): never {
  const msg = e?.message?.toLowerCase() ?? '';
  if (msg.includes('invalid login')) throw new AppError('err_auth_credentials');
  if (msg.includes('already registered')) throw new AppError('err_auth_exists');
  if (msg.includes('password')) throw new AppError('err_auth_password');
  if (msg.includes('network') || msg.includes('fetch')) throw new AppError('err_auth_network');
  throw new AppError('err_auth_failed');
}

export async function signInWithEmail(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) authError(error);
}

/** Returns true when the account still has to be confirmed from the email. */
export async function signUpWithEmail(email: string, password: string): Promise<boolean> {
  const { data, error } = await client().auth.signUp({ email: email.trim(), password });
  if (error) authError(error);
  return !data.session;
}

export async function signInWithProvider(provider: 'google' | 'facebook'): Promise<boolean> {
  const sb = client();
  const redirectTo = makeRedirectUri({ scheme: 'hanouti', path: 'auth' });
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data?.url) authError(error);
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return false;
  const params = new URL(res.url).searchParams;
  const code = params.get('code');
  if (!code) authError({ message: params.get('error_description') ?? 'failed' });
  const { error: exErr } = await sb.auth.exchangeCodeForSession(code);
  if (exErr) authError(exErr);
  return true;
}

export async function signOut() {
  await client().auth.signOut();
}

// ---------- Cloud backup (one row per user in the "backups" table, see README) ----------

export async function uploadBackup(data: unknown) {
  const sb = client();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new AppError('err_auth_failed');
  const { error } = await sb.from('backups').upsert({ user_id: u.user.id, data, updated_at: new Date().toISOString() });
  if (error) authError(error);
}

export async function downloadBackup(): Promise<string | null> {
  const sb = client();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new AppError('err_auth_failed');
  const { data, error } = await sb.from('backups').select('data').eq('user_id', u.user.id).maybeSingle();
  if (error) authError(error);
  return data ? JSON.stringify(data.data) : null;
}
