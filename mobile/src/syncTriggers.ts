import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { setLocalChangeListener } from './db';
import { refreshPendingCount, syncNow } from './sync';
import { ledgerSyncNow, refreshLedgerCounts } from './ledgerSync';

let started = false;
let stop: (()=>void)|undefined;
export function stopSessionTriggers(){stop?.()}
let debounce: ReturnType<typeof setTimeout> | null = null;

/** Sync on app start, when the app returns to the foreground, when connectivity comes back, and shortly after local edits. */
export function startSyncTriggers(): () => void {
  if (started) return () => {};
  started = true;

  void refreshPendingCount();
  void refreshLedgerCounts();
  void syncNow();
  void ledgerSyncNow();

  setLocalChangeListener(() => {
    void refreshPendingCount();
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void syncNow(), 2000);
  });

  const appSub = AppState.addEventListener('change', (s) => {
    if (s === 'active') {
      void syncNow();
      void ledgerSyncNow();
    }
  });

  let wasOnline: boolean | null = null;
  const netUnsub = NetInfo.addEventListener((state) => {
    const online = state.isConnected === true && state.isInternetReachable !== false;
    if (online && wasOnline === false) {
      void syncNow();
      void ledgerSyncNow();
    }
    wasOnline = online;
  });

  const cleanup = () => {
    if(stop!==cleanup)return;
    stop=undefined;
    started = false;
    appSub.remove();
    netUnsub();
    setLocalChangeListener(null);
    if (debounce) clearTimeout(debounce);
  };
  stop=cleanup;
  return cleanup;
}
