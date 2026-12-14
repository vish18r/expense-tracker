// Pure helpers for the admin screens (no React Native imports) so they can be unit-tested with node:test.
import { formatMoney } from './format';
import { dayLabel, formatTimeIST, istDateKey } from './collectionStats';
import type { LedgerDirection, LedgerEntry, LedgerEventType, LedgerTotals } from './adminTypes';

export const LEDGER_EVENT_TYPES: LedgerEventType[] = ['UPI_SALE', 'CASH_SALE', 'SETTLEMENT', 'REFUND', 'EXPENSE', 'OTHER', 'REVERSAL'];

const EVENT_LABELS: Record<string, string> = {
  UPI_SALE: 'UPI sale',
  CASH_SALE: 'Cash sale',
  SETTLEMENT: 'Settlement',
  REFUND: 'Refund',
  EXPENSE: 'Expense',
  OTHER: 'Other',
  REVERSAL: 'Reversal',
};

export const eventLabel = (type: string): string => EVENT_LABELS[type] ?? type;

export type LedgerFilters = {
  from?: string | null;
  to?: string | null;
  user?: string | null;
  eventType?: string | null;
  page?: number;
  size?: number;
};

/** YYYY-MM-DD that is also a real calendar date. */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** "?from=..&to=.." for GET /api/ledger; empty or invalid filters are left out. */
export function buildLedgerQuery(f: LedgerFilters): string {
  const parts: string[] = [];
  const add = (key: string, value: string | number | null | undefined) => {
    if (value === null || value === undefined || value === '') return;
    parts.push(`${key}=${encodeURIComponent(String(value))}`);
  };
  if (f.from && isDateKey(f.from)) add('from', f.from);
  if (f.to && isDateKey(f.to)) add('to', f.to);
  add('user', f.user);
  add('eventType', f.eventType);
  add('page', f.page ?? 0);
  add('size', f.size ?? 30);
  return parts.length ? `?${parts.join('&')}` : '';
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Credits, debits and net of a list of entries (a reversal carries the opposite direction, so pairs net out). */
export function entryTotals(entries: Pick<LedgerEntry, 'amount' | 'direction'>[]): {
  credits: number;
  debits: number;
  net: number;
  count: number;
} {
  let credits = 0;
  let debits = 0;
  for (const e of entries) {
    if (e.direction === 'CREDIT') credits += e.amount;
    else debits += e.amount;
  }
  return { credits: round2(credits), debits: round2(debits), net: round2(credits - debits), count: entries.length };
}

/** Adds several per-day summaries into one (used for the month view). */
export function mergeTotals(list: LedgerTotals[]): LedgerTotals {
  const byEvent = new Map<string, { eventType: string; credits: number; debits: number; count: number }>();
  const byUser = new Map<string, { userId: string | null; name: string | null; credits: number; debits: number; net: number; sales: number; count: number }>();
  let credits = 0;
  let debits = 0;
  let sales = 0;
  let paymentCount = 0;

  for (const t of list) {
    credits += t.credits;
    debits += t.debits;
    sales += t.sales;
    paymentCount += t.paymentCount;
    for (const e of t.byEventType ?? []) {
      const cur = byEvent.get(e.eventType) ?? { eventType: e.eventType, credits: 0, debits: 0, count: 0 };
      cur.credits += e.credits;
      cur.debits += e.debits;
      cur.count += e.count;
      byEvent.set(e.eventType, cur);
    }
    for (const u of t.byUser ?? []) {
      const key = u.userId ?? 'unknown';
      const cur = byUser.get(key) ?? { userId: u.userId, name: u.name, credits: 0, debits: 0, net: 0, sales: 0, count: 0 };
      cur.credits += u.credits;
      cur.debits += u.debits;
      cur.net += u.net;
      cur.sales += u.sales;
      cur.count += u.count;
      byUser.set(key, cur);
    }
  }

  return {
    credits: round2(credits),
    debits: round2(debits),
    net: round2(credits - debits),
    sales: round2(sales),
    paymentCount,
    byEventType: [...byEvent.values()].map((e) => ({ ...e, credits: round2(e.credits), debits: round2(e.debits) })),
    byUser: [...byUser.values()].map((u) => ({
      ...u,
      credits: round2(u.credits),
      debits: round2(u.debits),
      net: round2(u.net),
      sales: round2(u.sales),
    })),
  };
}

/** Every date key of a month (YYYY-MM) up to and including `todayKey` when the month is the current one. */
export function monthDayKeys(monthKey: string, todayKey: string): string[] {
  const [y, m] = monthKey.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const keys: string[] = [];
  for (let d = 1; d <= last; d++) {
    const key = `${monthKey}-${String(d).padStart(2, '0')}`;
    if (key > todayKey) break;
    keys.push(key);
  }
  return keys;
}

/** "+₹1,250.5" for a credit and "-₹300" for a debit. */
export function signedAmountText(amount: number, direction: LedgerDirection): string {
  return `${direction === 'CREDIT' ? '+' : '-'}${formatMoney(amount)}`;
}

/** Summary money text: always unsigned except a negative net, e.g. "₹1,200" or "-₹50". */
export function netText(net: number): string {
  return net < 0 ? `-${formatMoney(Math.abs(net))}` : formatMoney(net);
}

export const shortId = (id: string | null | undefined): string => (id ? id.slice(0, 8) : '-');

/** "13 Dec 2026, 2:09 PM" in Asia/Kolkata, from an ISO instant. */
export function formatDateTimeIST(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return `${dayLabel(istDateKey(ms))}, ${formatTimeIST(ms)}`;
}

/** Only these rows can still be reversed: not already reversed, and not themselves a reversal. */
export const canReverse = (e: Pick<LedgerEntry, 'reversed' | 'reversesEntryId' | 'eventType'>): boolean =>
  !e.reversed && !e.reversesEntryId && e.eventType !== 'REVERSAL';
