import { apiFetch, isLoggedIn } from './api/client';
import {
  applyCaptureFromServer,
  applyDailyFromServer,
  getSyncMeta,
  listCaptureOutbox,
  listDailyOutbox,
  localCollectionTotals,
  localPersonalTotals,
  markCaptureUploaded,
  markDailyUploaded,
  setSyncMeta,
  type CaptureOutboxRow,
  type DailyOutboxRow,
} from './db';

/**
 * Uploads Daily collection and captured payments to the server, and merges the server's copies back.
 * Rows are marked uploaded only after the server accepts them. Logs never include amounts or names.
 */

const BATCH = 500;

type DailyItem = {
  clientId: string;
  fingerprint: string;
  source: 'PAYTM' | 'CASH' | 'MANUAL';
  amountPaise: number;
  payerName: string;
  eventType: string;
  occurredAt: string;
  updatedAt: string;
  deleted: boolean;
};

type CaptureItem = {
  clientId: string;
  fingerprint: string;
  type: string;
  amountPaise: number;
  merchant: string;
  occurredAt: string;
  imported: boolean;
  updatedAt: string;
  deleted: boolean;
};

type DailyPage = { items: DailyItem[]; nextCursor: string | null };
type CapturePage = { items: CaptureItem[]; nextCursor: string | null };

function toDailyItem(r: DailyOutboxRow): DailyItem {
  return {
    clientId: r.client_id,
    fingerprint: r.fingerprint,
    source: r.source === 'paytm_business' ? 'PAYTM' : 'MANUAL',
    amountPaise: Math.round(r.amount * 100),
    payerName: r.payer_name.slice(0, 200),
    eventType: r.event_type.slice(0, 40),
    occurredAt: new Date(r.occurred_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    deleted: r.reversed === 1,
  };
}

function toCaptureItem(r: CaptureOutboxRow): CaptureItem {
  return {
    clientId: r.client_id,
    fingerprint: r.fingerprint,
    type: r.type.slice(0, 20),
    amountPaise: Math.round(r.amount * 100),
    merchant: r.merchant.slice(0, 200),
    occurredAt: new Date(`${r.date}T00:00:00.000Z`).toISOString(),
    imported: r.imported === 1,
    updatedAt: new Date(r.updated_at).toISOString(),
    deleted: r.deleted === 1,
  };
}

async function pushDaily(): Promise<void> {
  for (;;) {
    const rows = await listDailyOutbox(BATCH);
    if (rows.length === 0) return;
    await apiFetch('/api/daily-collection/push', {
      method: 'POST',
      body: JSON.stringify({ items: rows.map(toDailyItem) }),
    });
    for (const r of rows) await markDailyUploaded(r.id, r.updated_at);
    if (rows.length < BATCH) return;
  }
}

async function pushCaptures(): Promise<void> {
  for (;;) {
    const rows = await listCaptureOutbox(BATCH);
    if (rows.length === 0) return;
    await apiFetch('/api/captured-payments/push', {
      method: 'POST',
      body: JSON.stringify({ items: rows.map(toCaptureItem) }),
    });
    for (const r of rows) await markCaptureUploaded(r.id, r.updated_at);
    if (rows.length < BATCH) return;
  }
}

/**
 * Full pull, page by page. The cursor of an unfinished pull is saved, so an interrupted pull resumes
 * where it stopped. Rows already applied are skipped by the latest-updatedAt rule, so repeats are harmless.
 */
async function pullPaged<T extends { clientId: string }>(
  path: string,
  resumeKey: string,
  apply: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = (await getSyncMeta(resumeKey)) || null;
  for (;;) {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const page = await apiFetch<{ items: T[]; nextCursor: string | null }>(`${path}${query}`);
    for (const item of page.items) await apply(item);
    if (!page.nextCursor) {
      await setSyncMeta(resumeKey, '');
      return;
    }
    cursor = page.nextCursor;
    await setSyncMeta(resumeKey, cursor);
  }
}

async function pullDaily(): Promise<void> {
  await pullPaged<DailyItem>('/api/daily-collection/pull', 'daily_pull_resume', (i) =>
    applyDailyFromServer({
      clientId: i.clientId,
      fingerprint: i.fingerprint,
      source: i.source === 'PAYTM' ? 'paytm_business' : 'manual',
      eventType: i.eventType,
      payerName: i.payerName,
      amount: i.amountPaise / 100,
      occurredAt: Date.parse(i.occurredAt),
      updatedAt: Date.parse(i.updatedAt),
      deleted: i.deleted,
    }),
  );
}

async function pullCaptures(): Promise<void> {
  await pullPaged<CaptureItem>('/api/captured-payments/pull', 'capture_pull_resume', (i) =>
    applyCaptureFromServer({
      clientId: i.clientId,
      fingerprint: i.fingerprint,
      type: i.type as 'income' | 'expense',
      amount: i.amountPaise / 100,
      merchant: i.merchant,
      date: i.occurredAt.slice(0, 10),
      imported: i.imported,
      updatedAt: Date.parse(i.updatedAt),
      deleted: i.deleted,
    }),
  );
}

/** Best effort: upload then pull. Never throws; the next sync retries whatever did not finish. */
export async function syncDailyCloudBestEffort(): Promise<void> {
  try {
    if (!(await isLoggedIn())) return;
    await pushDaily();
    await pushCaptures();
    await pullDaily();
    await pullCaptures();
  } catch {
    // Left pending; retried on the next sync. The error text may contain personal data, so it is not logged.
  }
}

export type VerifyRow = {
  table: string;
  phoneCount: number;
  serverCount: number;
  phoneSum: number | null;
  serverSum: number | null;
  /** "Matches" when counts and sums agree, otherwise a short description of the difference. */
  status: string;
};

type ServerSummary = {
  transactions: { count: number; sum: number };
  categories: { count: number };
  dailyCollection: { count: number; sum: number };
  capturedPayments?: { count: number };
};

function compare(table: string, phoneCount: number, serverCount: number, phoneSum: number | null, serverSum: number | null): VerifyRow {
  const parts: string[] = [];
  if (phoneCount !== serverCount) parts.push(`${phoneCount - serverCount > 0 ? '+' : ''}${phoneCount - serverCount} rows`);
  if (phoneSum !== null && serverSum !== null && Math.abs(phoneSum - serverSum) > 0.005) {
    parts.push(`amount differs by ${(phoneSum - serverSum).toFixed(2)}`);
  }
  return {
    table,
    phoneCount,
    serverCount,
    phoneSum,
    serverSum,
    status: parts.length === 0 ? 'Matches' : `Differs: ${parts.join(', ')}`,
  };
}

/** Compares this phone's totals with the server's per-table summary. */
export async function verifyCloudBackup(
  personal: Awaited<ReturnType<typeof localPersonalTotals>>,
  collection: Awaited<ReturnType<typeof localCollectionTotals>>,
): Promise<VerifyRow[]> {
  const server = await apiFetch<ServerSummary>('/api/sync/summary');
  return [
    compare('Transactions', personal.transactions.count, server.transactions.count, personal.transactions.sum, server.transactions.sum),
    compare('Categories', personal.categories.count, server.categories.count, null, null),
    compare('Daily collection', collection.dailyCollection.count, server.dailyCollection.count, collection.dailyCollection.sum, server.dailyCollection.sum),
    compare('Captured payments', collection.capturedPayments.count, server.capturedPayments?.count ?? 0, null, null),
  ];
}
