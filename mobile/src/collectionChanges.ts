import * as Crypto from 'expo-crypto';
import { ApiError, apiFetch } from './api/client';
import { addSyncedCollectionEntry, markCollectionReversed, updatePendingCollectionEntry } from './db';
import { isSale, type CollectionRow } from './collectionStats';

/** A message that can be shown to the user as it is. */
export class ChangeError extends Error {}

type ReverseResponse = { corrected?: { id?: string } | null };

/** Why this entry cannot be changed from the phone, or null when it can. */
export function changeBlockReason(row: CollectionRow): string | null {
  if (row.synced === 0) return null;
  if (row.synced === 2) return 'The server rejected this entry, so it cannot be changed. You can delete it and add it again.';
  if (!row.serverId) return 'This entry was sent before the phone kept its server id, so it cannot be changed here.';
  return null;
}

function explain(e: unknown): never {
  if (e instanceof ApiError && e.status === 403) {
    throw new ChangeError('Only the owner can change or delete entries that have reached the ledger.');
  }
  if (e instanceof ApiError && e.status === 404) {
    throw new ChangeError('The server no longer has this entry. Refresh and check the list.');
  }
  throw new ChangeError(e instanceof Error && e.message ? e.message : 'Could not change the entry. Try again.');
}

/**
 * Deletes an entry. An entry that never reached the ledger is simply hidden; a sent entry is reversed on the
 * server (the server keeps the record) and then hidden on the phone.
 */
export async function deleteCollectionEntry(row: CollectionRow): Promise<void> {
  if (row.synced === 0 || row.synced === 2) {
    await markCollectionReversed(row.id);
    return;
  }
  const blocked = changeBlockReason(row);
  if (blocked) throw new ChangeError(blocked);
  try {
    await apiFetch(`/api/ledger/${encodeURIComponent(row.serverId!)}/reverse`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Deleted from the phone' }),
    });
  } catch (e) {
    explain(e);
  }
  await markCollectionReversed(row.id);
}

/**
 * Changes the payer name and amount. A waiting entry is changed in place. A sent entry is reversed on the
 * server with a corrected copy, and the phone swaps its row for the corrected one (same time, new server id).
 */
export async function editCollectionEntry(row: CollectionRow, payerName: string, amount: number): Promise<void> {
  if (row.synced === 0) {
    await updatePendingCollectionEntry(row.id, payerName, amount);
    return;
  }
  const blocked = changeBlockReason(row);
  if (blocked) throw new ChangeError(blocked);

  const eventType = row.eventType;
  const source = row.source === 'paytm_business' ? 'paytm_business' : 'manual';
  const correction = {
    eventType,
    amount,
    payerName,
    occurredAt: new Date(row.occurredAt).toISOString(),
    source: source === 'paytm_business' ? 'PAYTM_BUSINESS' : 'MANUAL',
    idempotencyKey: Crypto.randomUUID(),
    ...(isSale(row) ? { direction: 'CREDIT' } : {}),
  };

  let correctedId: string | null = null;
  try {
    const res = await apiFetch<ReverseResponse>(`/api/ledger/${encodeURIComponent(row.serverId!)}/reverse`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Corrected from the phone', correction }),
    });
    correctedId = res?.corrected?.id ?? null;
  } catch (e) {
    explain(e);
  }

  await markCollectionReversed(row.id);
  if (correctedId) {
    await addSyncedCollectionEntry({
      fingerprint: `edit:${correctedId}`,
      source,
      eventType,
      payerName,
      amount,
      occurredAt: row.occurredAt,
      serverId: correctedId,
    });
  }
}
