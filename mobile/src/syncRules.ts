/** A row the server keeps skipping is given up after this many tries, and the server's copy wins. */
export const MAX_SKIP_ATTEMPTS = 5;

/** Ids that must stay unsent after a push (the server skipped them and they are still within their tries). */
export function keepUnsentIds(skippedIds: number[], attemptsById: Record<number, number>): Set<number> {
  return new Set(skippedIds.filter((id) => (attemptsById[id] ?? 0) < MAX_SKIP_ATTEMPTS));
}

/** Rows to clear as sent: everything in the batch except the ids that must stay unsent. */
export function rowsToClear<T extends { id: number }>(rows: T[], keepUnsent: Set<number>): T[] {
  return rows.filter((r) => !keepUnsent.has(r.id));
}

/**
 * The server compares the edit time we send with its own clock. The phone's clock can be behind, which makes
 * real edits look older than the server copy and get skipped. The offset is server time minus phone time,
 * taken from the server's serverTime on each pull, and is added to every edit time we send.
 */
export function clockOffsetMs(serverTimeIso: string | null | undefined, phoneNowMs: number): number | null {
  if (!serverTimeIso) return null;
  const server = Date.parse(serverTimeIso);
  return Number.isFinite(server) ? server - phoneNowMs : null;
}

export function serverEditTimeMs(phoneEditMs: number, offsetMs: number): number {
  return phoneEditMs + offsetMs;
}

/** Keeps one row per id, the one with the newest updatedAt (used when restoring pages). */
export function newestPerId<T extends { id: string; updatedAt: number }>(rows: T[]): T[] {
  const best = new Map<string, T>();
  for (const r of rows) {
    const cur = best.get(r.id);
    if (!cur || r.updatedAt > cur.updatedAt) best.set(r.id, r);
  }
  return [...best.values()];
}
