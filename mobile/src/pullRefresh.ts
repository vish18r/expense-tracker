// Pull-to-refresh logic (pure, injectable). Sync runs exactly once, then the screen reloads from local data.

export type SyncStateLike = { state: string; reason: string | null };
export type RefreshResult = { ok: true } | { ok: false; reason: string };

export type PullRefreshDeps = {
  /** The real sync: pushes the outbox, then pulls. Must not throw for expected failures. */
  sync: () => Promise<void>;
  /** Reloads the screen from local data. Called without syncing again. */
  reload: () => Promise<void>;
  /** Reads the sync status after the sync finished. */
  readStatus: () => SyncStateLike;
};

/** Runs sync once, then reload, and reports the real reason when the sync did not succeed. */
export async function pullToRefresh(deps: PullRefreshDeps): Promise<RefreshResult> {
  try {
    await deps.sync();
  } catch {
    await deps.reload().catch(() => {});
    return { ok: false, reason: 'unexpected error' };
  }
  await deps.reload().catch(() => {});
  const status = deps.readStatus();
  switch (status.state) {
    case 'auth':
      return { ok: false, reason: 'session expired, please log in again' };
    case 'offline':
      return { ok: false, reason: status.reason ?? 'no connection' };
    case 'error':
      return { ok: false, reason: status.reason ?? 'unexpected error' };
    default:
      return { ok: true };
  }
}

/** "Updated just now", "Updated 5 min ago", "Updated 3 h ago". Empty when never synced. */
export function formatUpdatedAgo(lastSyncedAt: number | null, now: number): string {
  if (lastSyncedAt === null) return '';
  const diff = Math.max(0, now - lastSyncedAt);
  if (diff < 60_000) return 'Updated just now';
  if (diff < 3_600_000) return `Updated ${Math.floor(diff / 60_000)} min ago`;
  return `Updated ${Math.floor(diff / 3_600_000)} h ago`;
}
