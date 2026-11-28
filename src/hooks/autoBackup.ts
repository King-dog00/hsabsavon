import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { supabase, uploadBackup } from '../auth/supabase';
import { exportBackup } from '../db/backup';
import { getDb } from '../db/client';
import { useApp } from '../store/app';

const MIN_GAP = 30 * 60 * 1000; // at most one automatic upload every 30 minutes

/**
 * Offline first: everything is saved on the phone. When the user is signed in and auto backup is on,
 * a copy is uploaded when the app starts and each time it goes to the background (e.g. end of day).
 * Without internet the upload simply fails silently and is tried again next time.
 */
export function useAutoBackup() {
  const account = useApp((s) => s.account);
  const enabled = useApp((s) => s.settings.autoBackup);
  const running = useRef(false);

  useEffect(() => {
    if (!supabase || !account || !enabled) return;
    const attempt = async () => {
      const { settings, updateSetting } = useApp.getState();
      if (running.current || (settings.lastCloudBackup && Date.now() - settings.lastCloudBackup < MIN_GAP)) return;
      running.current = true;
      try {
        await uploadBackup(await exportBackup(getDb()));
        await updateSetting('lastCloudBackup', Date.now());
      } catch {
        // offline or server error: try again later
      } finally {
        running.current = false;
      }
    };
    attempt();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' || st === 'active') attempt();
    });
    return () => sub.remove();
  }, [account, enabled]);
}
