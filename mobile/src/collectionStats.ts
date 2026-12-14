import { IST_OFFSET_MS } from './paytmBusiness';

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export type CollectionRow = {
  id: number;
  eventType: string;
  payerName: string;
  amount: number;
  occurredAt: number;
  /** 0 = waiting to reach the ledger, 1 = sent, 2 = rejected. Absent on older callers. */
  synced?: number;
};

/** Only these count as sales; settlements and refunds are shown but never added to the sales total. */
export const SALE_TYPES = ['UPI_SALE', 'CASH_SALE'];
export const isSale = (r: { eventType: string }) => SALE_TYPES.includes(r.eventType);

/** 'YYYY-MM-DD' of an instant in Asia/Kolkata. */
export function istDateKey(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function istMonthKey(ms: number): string {
  return istDateKey(ms).slice(0, 7);
}

/** Epoch ms of IST midnight at the start of the given day key. */
export function dayStartMs(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) - IST_OFFSET_MS;
}

export function dayRange(key: string): { start: number; end: number } {
  const start = dayStartMs(key);
  return { start, end: start + DAY_MS };
}

export function monthRange(monthKey: string): { start: number; end: number } {
  const [y, m] = monthKey.split('-').map(Number);
  return { start: Date.UTC(y, m - 1, 1) - IST_OFFSET_MS, end: Date.UTC(y, m, 1) - IST_OFFSET_MS };
}

export function shiftDay(key: string, delta: number): string {
  return istDateKey(dayStartMs(key) + delta * DAY_MS + DAY_MS / 2);
}

export function salesTotal(rows: CollectionRow[]): number {
  return rows.filter(isSale).reduce((s, r) => s + r.amount, 0);
}

export function summarizeDay(rows: CollectionRow[]): { total: number; count: number; average: number } {
  const sales = rows.filter(isSale);
  const total = sales.reduce((s, r) => s + r.amount, 0);
  return { total, count: sales.length, average: sales.length ? total / sales.length : 0 };
}

/** Sales per IST hour (0..23) for the rows of one day. */
export function hourlyTotals(rows: CollectionRow[]): number[] {
  const out = new Array<number>(24).fill(0);
  for (const r of rows) {
    if (!isSale(r)) continue;
    const hour = Math.floor((((r.occurredAt + IST_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS / 3_600_000);
    out[hour] += r.amount;
  }
  return out;
}

/** The day with the highest sales total among the given rows (null when there are no sales). */
export function bestDay(rows: CollectionRow[]): { key: string; total: number } | null {
  const byDay = new Map<string, number>();
  for (const r of rows) {
    if (!isSale(r)) continue;
    const k = istDateKey(r.occurredAt);
    byDay.set(k, (byDay.get(k) ?? 0) + r.amount);
  }
  let best: { key: string; total: number } | null = null;
  for (const [key, total] of byDay) if (!best || total > best.total) best = { key, total };
  return best;
}

/** '2:09 PM' in Asia/Kolkata. */
export function formatTimeIST(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV of one day's entries (parsed fields only): time, payer, amount, type. */
export function dayCsv(key: string, rows: CollectionRow[]): string {
  const lines = ['date,time,payer,amount,type'];
  for (const r of [...rows].sort((a, b) => a.occurredAt - b.occurredAt)) {
    lines.push([key, formatTimeIST(r.occurredAt), csvCell(r.payerName), r.amount.toFixed(2), r.eventType].join(','));
  }
  return lines.join('\n') + '\n';
}
