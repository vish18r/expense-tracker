/** 'auth' = the server rejected our login token; retrying cannot help until the user logs in again. */
export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'auth';

export type SyncSnapshot = {
  state: SyncState;
  pendingCount: number;
  lastSyncedAt: number | null;
  nextRetryAt: number | null;
  failures: number;
  /** Short human reason for the last failure ('server error', 'no connection', ...), null when healthy. */
  reason: string | null;
};

const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];

/** Delay before retry number `failures` (1-based): 30 s, then 2 min, then 10 min and stays there. */
export function backoffDelayMs(failures: number): number {
  const idx = Math.min(Math.max(failures, 1), RETRY_DELAYS_MS.length) - 1;
  return RETRY_DELAYS_MS[idx];
}

let snapshot: SyncSnapshot = { state: 'idle', pendingCount: 0, lastSyncedAt: null, nextRetryAt: null, failures: 0, reason: null };
const listeners = new Set<() => void>();

function set(patch: Partial<SyncSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((l) => l());
}

export const getSyncSnapshot = (): SyncSnapshot => snapshot;

export function subscribeSyncStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const markSyncing = () => set({ state: 'syncing' });
export const setPendingCount = (pendingCount: number) => {
  if (pendingCount !== snapshot.pendingCount) set({ pendingCount });
};

export function markSyncSuccess(now: number, pendingCount: number) {
  set({ state: 'synced', lastSyncedAt: now, nextRetryAt: null, failures: 0, pendingCount, reason: null });
}

/** Records a failed attempt and returns the delay until the next automatic retry. */
export function markSyncFailure(kind: 'offline' | 'error', now: number, pendingCount: number, reason: string | null = null): number {
  const failures = snapshot.failures + 1;
  const delay = backoffDelayMs(failures);
  set({ state: kind, failures, nextRetryAt: now + delay, pendingCount, reason });
  return delay;
}

/** The login token was rejected: no retry timer, the user has to log in again. */
export function markSyncAuthFailure(pendingCount: number) {
  set({ state: 'auth', nextRetryAt: null, pendingCount, reason: 'session expired' });
}

export const resetSyncStatusForTests = () => {
  snapshot = { state: 'idle', pendingCount: 0, lastSyncedAt: null, nextRetryAt: null, failures: 0, reason: null };
  listeners.clear();
};

/** Back to the initial state while keeping subscribers (used after account deletion). */
export function resetSyncStatus() {
  set({ state: 'idle', pendingCount: 0, lastSyncedAt: null, nextRetryAt: null, failures: 0, reason: null });
}
