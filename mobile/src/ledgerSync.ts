import {isExiting} from './sessionExit';
import * as SecureStore from 'expo-secure-store';
import { ApiError, AuthError, NetworkError, apiFetch, isLoggedIn } from './api/client';
import {
  bumpCollectionAttempt,
  countCollectionOutbox,
  listPendingCollection,
  markCollectionRejected,
  markCollectionSynced,
} from './db';
import { classifyFailure, runLedgerSync, type LedgerEngineDeps, type PostOutcome } from './ledgerSyncEngine';
import {
  markLedgerDone,
  markLedgerLocalOnly,
  markLedgerSyncing,
  markLedgerWaiting,
  setLedgerCounts,
} from './ledgerStatus';
import { normalizeRole, type Role } from './menuItems';
import { backoffDelayMs } from './syncStatus';
import { refreshWhoAmI } from './useRole';

const PROFILE_CACHE_KEY = 'profile_cache_v1';

async function readCachedRole(): Promise<Role | undefined> {
  try {
    const raw = await SecureStore.getItemAsync(PROFILE_CACHE_KEY);
    return raw ? normalizeRole((JSON.parse(raw) as { role?: unknown }).role) : undefined;
  } catch {
    return undefined;
  }
}

/** Only STAFF and SUPER_ADMIN may use the shop ledger; a normal member (or an unknown role) keeps entries on the phone. */
async function canSendToLedger(): Promise<boolean> {
  let role = await readCachedRole();
  if (!role) {
    await refreshWhoAmI();
    role = await readCachedRole();
  }
  return role === 'STAFF' || role === 'SUPER_ADMIN';
}

async function postEntry(req: Parameters<LedgerEngineDeps['post']>[0]): Promise<PostOutcome> {
  try {
    // The response is the saved ledger entry; its id lets the phone reverse or correct it later.
    const saved = await apiFetch<{ id?: string }>('/api/ledger', { method: 'POST', body: JSON.stringify(req) });
    return { ok: true, serverId: saved?.id ?? null };
  } catch (e) {
    return classifyFailure({
      network: e instanceof NetworkError,
      auth: e instanceof AuthError,
      status: e instanceof ApiError ? e.status : undefined,
      message: e instanceof Error ? e.message : 'failed',
    });
  }
}

const realDeps: LedgerEngineDeps = {
  canSend: canSendToLedger,
  readPending: listPendingCollection,
  post: postEntry,
  markSynced: markCollectionSynced,
  markRejected: markCollectionRejected,
  bumpAttempt: bumpCollectionAttempt,
};

let running = false;
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRetry(delayMs: number) {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void ledgerSyncNow();
  }, delayMs);
}

/** Refreshes the "N entries waiting" counters without sending anything. */
export async function refreshLedgerCounts(): Promise<void> {
  try {
    const c = await countCollectionOutbox();
    setLedgerCounts(c.pending, c.rejected);
  } catch {
    // db not ready yet
  }
}

/**
 * Sends waiting collection entries to POST /api/ledger. Safe to call any time: it does nothing when
 * logged out or already running, never throws, and keeps entries pending (retrying after 30 s,
 * 2 min, then 10 min) when the phone is offline or the server is not ready.
 */
let sessionWork: Promise<void>|undefined;
export async function stopLedgerForLogout(){
  // Wait for an in-flight sync, but never longer than 1.5 s, so logout cannot hang on a slow network.
  await Promise.race([sessionWork?.catch(()=>{}),new Promise<void>(r=>setTimeout(r,50))]);
  if(retryTimer)clearTimeout(retryTimer);
  retryTimer=null;
}
export async function ledgerSyncNow(): Promise<void> {
  if(isExiting()||sessionWork)return;
  sessionWork=runForSession();
  try{await sessionWork}finally{sessionWork=undefined}
}
async function runForSession(): Promise<void> {
  if (running) return;
  try {
    if (!(await isLoggedIn())) return;
  } catch {
    return;
  }
  running = true;
  markLedgerSyncing();
  try {
    const result = await runLedgerSync(realDeps);
    const c = await countCollectionOutbox().catch(() => ({ pending: 0, rejected: 0 }));
    if (result.skipped === 'role') {
      markLedgerLocalOnly(c.pending);
      return;
    }
    if (result.stoppedBy) {
      failures++;
      markLedgerWaiting(c.pending, c.rejected, result.stopMessage ?? 'waiting for the server');
      // A rejected login cannot be fixed by retrying on a timer; the user has to log in again.
      if (result.stopMessage && /session has expired/i.test(result.stopMessage)) return;
      scheduleRetry(backoffDelayMs(failures));
      return;
    }
    failures = 0;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    markLedgerDone(c.pending, c.rejected);
  } catch {
    failures++;
    const c = await countCollectionOutbox().catch(() => ({ pending: 0, rejected: 0 }));
    markLedgerWaiting(c.pending, c.rejected, 'unexpected error');
    scheduleRetry(backoffDelayMs(failures));
  } finally {
    running = false;
  }
}
