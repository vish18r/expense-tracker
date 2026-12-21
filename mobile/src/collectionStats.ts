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
  /** The ledger id the server gave this entry; needed to change or delete it later. */
  serverId?: string | null;
  /** 'paytm_business' or 'manual'. */
  source?: string;
  note?: string;
  addedBy?: string;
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
  return rows.filter(isSale).reduce((s, r) => s + Math.round(r.amount*100), 0)/100;
}

export function summarizeDay(rows: CollectionRow[]): { total: number; count: number; average: number } {
  const sales = rows.filter(isSale);
  const total = salesTotal(sales);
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

/** '16 Dec 2026' in Asia/Kolkata. */
export function formatDateIST(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS);
  return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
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

/** Two entries with the same payer and amount this close together are probably the same payment twice. */
export const DUPLICATE_WINDOW_MS = 120_000;

/**
 * Ids of entries that look like a double entry: same payer (ignoring case and extra spaces) and same amount
 * within DUPLICATE_WINDOW_MS of another entry. Only flags them; never removes anything.
 */
export function findPossibleDuplicates(rows: CollectionRow[]): Set<number> {
  const groups = new Map<string, CollectionRow[]>();
  for (const r of rows) {
    const name = r.payerName.trim().toLowerCase().replace(/\s+/g, ' ');
    const key = `${name}|${r.amount.toFixed(2)}`;
    const g = groups.get(key);
    if (g) g.push(r);
    else groups.set(key, [r]);
  }
  const flagged = new Set<number>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const sorted = [...g].sort((a, b) => a.occurredAt - b.occurredAt);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].occurredAt - sorted[i - 1].occurredAt <= DUPLICATE_WINDOW_MS) {
        flagged.add(sorted[i - 1].id);
        flagged.add(sorted[i].id);
      }
    }
  }
  return flagged;
}

/** Plain-text receipt for one entry, for sharing. */
export function receiptText(r: CollectionRow, money: (n: number) => string, channel?:string): string {
  const ref = r.serverId ? r.serverId.slice(0, 8) : r.synced === 0 ? 'not sent yet' : 'this phone';
  const type = r.eventType === 'UPI_SALE' ? 'UPI' : r.eventType === 'CASH_SALE' ? 'Cash' : r.eventType;
  return [
    'Payment receipt',
    `Amount: ${money(r.amount)}`,
    `From: ${r.payerName}`,
    `Date: ${formatDateIST(r.occurredAt)}`,
    `Time: ${formatTimeIST(r.occurredAt)}`,
    `Type: ${channel ?? type}`,
    `Ref: ${ref}`,
  ].join('\n');
}

export function sourceKey(row: CollectionRow) {
  return row.source === 'paytm_business' ? 'PAYTM' : !row.source || row.source === 'manual' ? 'CASH' : row.source;
}

export function breakdown(rows: CollectionRow[]) {
  const groups = new Map<string,{paise:number;count:number}>();
  for (const row of rows.filter(isSale)) {
    const key = sourceKey(row);
    const group = groups.get(key) ?? {paise:0,count:0};
    group.paise += Math.round(row.amount * 100);
    group.count++;
    groups.set(key,group);
  }
  return groups;
}

export function shopQuestion(text:string) {
  const q = text.trim().toLowerCase().replace(/[?.!]+$/, '');
  if (/^(?:shop )?cash today$/.test(q)) return 'cash';
  if (/^(?:today['’]?s (?:shop )?collection|(?:shop )?collection today)$/.test(q)) return 'total';
  return null;
}
