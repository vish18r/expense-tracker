// Pure, dependency-injected push loop for the shop ledger outbox (the collection_entries table).
// No React Native, SQLite or network imports, so it can be unit-tested with fakes.

export type PendingCollectionRow = {
  id: number;
  idempotencyKey: string;
  source: string; // 'paytm_business' | 'manual'
  eventType: string;
  payerName: string;
  amount: number;
  occurredAt: number;
};

export type LedgerRequest = {
  eventType: string;
  amount: number;
  payerName: string;
  occurredAt: string;
  source: 'PAYTM_BUSINESS' | 'MANUAL' | 'SMS';
  idempotencyKey: string;
  direction?: 'CREDIT' | 'DEBIT';
};

export type PostOutcome =
  | { ok: true; serverId?: string | null }
  | { ok: false; kind: 'duplicate' | 'rejected' | 'fatal' | 'retry'; message: string };

export type LedgerEngineDeps = {
  /** True only for STAFF and SUPER_ADMIN. */
  canSend: () => Promise<boolean>;
  readPending: (limit: number) => Promise<PendingCollectionRow[]>;
  /** Sends one entry. Must classify the failure: see PostOutcome. */
  post: (req: LedgerRequest) => Promise<PostOutcome>;
  markSynced: (id: number, serverId?: string | null) => Promise<void>;
  markRejected: (id: number, message: string) => Promise<void>;
  bumpAttempt: (id: number) => Promise<void>;
};

export type LedgerRunResult = {
  sent: number;
  rejected: number;
  skipped: 'role' | null;
  /** Why the loop stopped early with rows still waiting, if it did. */
  stoppedBy: 'fatal' | 'retry' | null;
  stopMessage: string | null;
};

const BATCH = 50;

export function toLedgerRequest(row: PendingCollectionRow): LedgerRequest {
  const req: LedgerRequest = {
    eventType: row.eventType,
    amount: row.amount,
    payerName: row.payerName || 'Shop sale',
    occurredAt: new Date(row.occurredAt).toISOString(),
    source: row.source === 'paytm_business' ? 'PAYTM_BUSINESS' : 'MANUAL',
    idempotencyKey: row.idempotencyKey,
  };
  if (row.eventType === 'UPI_SALE' || row.eventType === 'CASH_SALE') req.direction = 'CREDIT';
  return req;
}

/**
 * Pushes pending rows oldest first, one request each, with the row's idempotency key.
 * - success or "already saved" (duplicate) => marked synced
 * - the server rejected this one row (validation) => marked rejected, the queue moves on
 * - no connection, login rejected, endpoint missing or a server error => stop and keep the rest pending
 */
export async function runLedgerSync(deps: LedgerEngineDeps): Promise<LedgerRunResult> {
  if (!(await deps.canSend())) {
    return { sent: 0, rejected: 0, skipped: 'role', stoppedBy: null, stopMessage: null };
  }
  let sent = 0;
  let rejected = 0;
  // Rows rejected during this run are never returned again, so a full batch of bad rows cannot loop forever.
  const seen = new Set<number>();

  for (;;) {
    const batch = (await deps.readPending(BATCH)).filter((r) => !seen.has(r.id));
    if (batch.length === 0) break;
    for (const row of batch) {
      seen.add(row.id);
      const outcome = await deps.post(toLedgerRequest(row));
      if (outcome.ok || outcome.kind === 'duplicate') {
        await deps.markSynced(row.id, outcome.ok ? (outcome.serverId ?? null) : null);
        sent++;
        continue;
      }
      if (outcome.kind === 'rejected') {
        await deps.markRejected(row.id, outcome.message);
        rejected++;
        continue;
      }
      await deps.bumpAttempt(row.id);
      return { sent, rejected, skipped: null, stoppedBy: outcome.kind, stopMessage: outcome.message };
    }
  }
  return { sent, rejected, skipped: null, stoppedBy: null, stopMessage: null };
}

/** Turns an HTTP/network failure into what the loop should do next. Pure, so it can be tested. */
export function classifyFailure(f: { network?: boolean; auth?: boolean; status?: number; message?: string }): Extract<PostOutcome, { ok: false }> {
  const message = f.message ?? 'failed';
  if (f.network || f.auth) return { ok: false, kind: 'fatal', message };
  const s = f.status;
  if (s === 409) return { ok: false, kind: 'duplicate', message };
  // The endpoint is not deployed yet (404/405/501) or the server is struggling: keep everything pending.
  if (s === undefined || s === 404 || s === 405 || s === 501 || s >= 500) return { ok: false, kind: 'retry', message };
  // Any other 4xx means this one row is invalid; it must not block the rest.
  if (s >= 400) return { ok: false, kind: 'rejected', message };
  return { ok: false, kind: 'retry', message };
}
