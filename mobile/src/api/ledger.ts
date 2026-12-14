import { authedRequest } from './authedRequest';
import { buildLedgerQuery, type LedgerFilters } from '../adminQuery';
import type { LedgerEntry, LedgerSummary, Page, ReverseResult } from '../adminTypes';

/** GET /api/ledger (SUPER_ADMIN only). */
export const fetchLedger = (filters: LedgerFilters) => authedRequest<Page<LedgerEntry>>(`/api/ledger${buildLedgerQuery(filters)}`);

/** GET /api/ledger/summary?date=YYYY-MM-DD. */
export const fetchLedgerSummary = (date: string) =>
  authedRequest<LedgerSummary>(`/api/ledger/summary?date=${encodeURIComponent(date)}`);

/** POST /api/ledger/{id}/reverse: cancels one entry; the reason is required. */
export const reverseLedgerEntry = (id: string, reason: string) =>
  authedRequest<ReverseResult>(`/api/ledger/${id}/reverse`, { method: 'POST', body: { reason } });
