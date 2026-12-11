import { toISODate } from '../format';

export type InsightRange = '7D' | '1M' | '3M' | '1Y' | 'ALL';
export type SeriesPoint = { label: string; value: number };
export type DatedAmount = { date: string; amount: number };

export const RANGES: InsightRange[] = ['7D', '1M', '3M', '1Y', 'ALL'];

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** First day (inclusive) covered by the range, as YYYY-MM-DD; null for ALL. */
export function rangeStartISO(range: InsightRange, today: Date = new Date()): string | null {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  switch (range) {
    case '7D':
      return toISODate(addDays(t, -6));
    case '1M':
      return toISODate(addDays(t, -29));
    case '3M':
      return toISODate(addDays(t, -13 * 7 + 1));
    case '1Y':
      return toISODate(new Date(t.getFullYear(), t.getMonth() - 11, 1));
    default:
      return null;
  }
}

/**
 * Buckets dated amounts for a chart: daily for 7D/1M, weekly for 3M, monthly for 1Y/ALL.
 * Empty buckets are kept (value 0) so the line has a continuous x-axis.
 */
export function bucketSeries(rows: DatedAmount[], range: InsightRange, today: Date = new Date()): SeriesPoint[] {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  if (range === '7D' || range === '1M') {
    const days = range === '7D' ? 7 : 30;
    const totals = new Map<string, number>();
    for (const r of rows) totals.set(r.date, (totals.get(r.date) ?? 0) + r.amount);
    const out: SeriesPoint[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = addDays(t, -i);
      const iso = toISODate(d);
      out.push({ label: `${d.getDate()} ${MON[d.getMonth()]}`, value: totals.get(iso) ?? 0 });
    }
    return out;
  }

  if (range === '3M') {
    const weeks = 13;
    const first = addDays(t, -(weeks * 7 - 1));
    const totals = new Array<number>(weeks).fill(0);
    for (const r of rows) {
      const diff = Math.floor((parseISO(r.date).getTime() - first.getTime()) / 86400000);
      if (diff < 0) continue;
      const idx = Math.floor(diff / 7);
      if (idx < weeks) totals[idx] += r.amount;
    }
    return totals.map((value, i) => {
      const start = addDays(first, i * 7);
      return { label: `${start.getDate()} ${MON[start.getMonth()]}`, value };
    });
  }

  // 1Y and ALL: monthly buckets ending at the current month.
  let months = 12;
  if (range === 'ALL') {
    const earliest = rows.reduce<string | null>((min, r) => (min === null || r.date < min ? r.date : min), null);
    if (earliest) {
      const e = parseISO(earliest);
      months = Math.max(2, (t.getFullYear() - e.getFullYear()) * 12 + (t.getMonth() - e.getMonth()) + 1);
    } else {
      months = 2;
    }
  }
  const startIndex = t.getFullYear() * 12 + t.getMonth() - (months - 1);
  const totals = new Array<number>(months).fill(0);
  for (const r of rows) {
    const d = parseISO(r.date);
    const idx = d.getFullYear() * 12 + d.getMonth() - startIndex;
    if (idx >= 0 && idx < months) totals[idx] += r.amount;
  }
  return totals.map((value, i) => {
    const abs = startIndex + i;
    const y = Math.floor(abs / 12);
    const m = abs % 12;
    return { label: months > 12 ? `${MON[m]} ${String(y).slice(2)}` : MON[m], value };
  });
}
