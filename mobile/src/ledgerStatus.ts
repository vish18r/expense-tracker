// Tiny store for the shop-ledger outbox label ("N entries waiting to sync"), like syncStatus.ts.

export type LedgerState = 'idle' | 'syncing' | 'synced' | 'waiting' | 'local-only';

export type LedgerSnapshot = {
  state: LedgerState;
  pending: number;
  rejected: number;
  reason: string | null;
};

let snapshot: LedgerSnapshot = { state: 'idle', pending: 0, rejected: 0, reason: null };
const listeners = new Set<() => void>();

function set(next: Partial<LedgerSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

export const getLedgerSnapshot = (): LedgerSnapshot => snapshot;

export function subscribeLedgerStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const markLedgerSyncing = () => set({ state: 'syncing' });
/** Entries stay on this phone only (a normal member account cannot use the shop ledger). */
export const markLedgerLocalOnly = (pending: number) => set({ state: 'local-only', pending, reason: null });
export const markLedgerDone = (pending: number, rejected: number) =>
  set({ state: pending > 0 ? 'waiting' : 'synced', pending, rejected, reason: null });
export const markLedgerWaiting = (pending: number, rejected: number, reason: string) =>
  set({ state: 'waiting', pending, rejected, reason });
export const setLedgerCounts = (pending: number, rejected: number) => set({ pending, rejected });

export function resetLedgerStatus() {
  snapshot = { state: 'idle', pending: 0, rejected: 0, reason: null };
  listeners.forEach((l) => l());
}
