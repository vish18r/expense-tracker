import { apiFetch } from './client';
import { transactionsBetween } from '../db';
import { todayISO } from '../format';
import { bucketSeries, rangeStartISO, type InsightRange, type SeriesPoint } from '../utils/chartBuckets';

export type InsightType = 'EXPENSE' | 'INCOME';
export type CategoryShare = { category: string; amount: number; percent: number };
export type InsightsData = { series: SeriesPoint[]; total: number; categories: CategoryShare[]; source: 'server' | 'local' };

type RawPoint = Record<string, unknown>;
type RawCategory = Record<string, unknown>;

const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);

/** GET /api/insights, normalised so a slightly different field name from the server never breaks the screen. */
export async function fetchInsights(type: InsightType, range: InsightRange): Promise<InsightsData> {
  const raw = await apiFetch<{
    series?: RawPoint[];
    total?: unknown;
    spendingByCategory?: RawCategory[];
  }>(`/api/insights?type=${type}&range=${range}`);

  const series = (raw.series ?? []).map((p) => ({
    label: String(p.label ?? p.date ?? p.period ?? p.bucket ?? ''),
    value: num(p.value ?? p.amount ?? p.total),
  }));
  const merged = new Map<string, { category: string; amount: number; percent: number }>();
  for (const c of raw.spendingByCategory ?? []) {
    const category = String(c.category ?? c.name ?? 'Other');
    const prev = merged.get(category);
    merged.set(category, {
      category,
      amount: (prev?.amount ?? 0) + num(c.amount ?? c.total),
      percent: (prev?.percent ?? 0) + num(c.percent ?? c.percentage),
    });
  }
  const categories = [...merged.values()];
  return { series, total: num(raw.total), categories, source: 'server' };
}

/** Same shape computed from the on-device database; used offline or when the server call fails. */
export async function localInsights(type: InsightType, range: InsightRange, read = transactionsBetween): Promise<InsightsData> {
  const txType = type === 'EXPENSE' ? 'expense' : 'income';
  const rows = await read(rangeStartISO(range), todayISO(), txType);
  const series = bucketSeries(rows.map((r) => ({ date: r.date, amount: r.amount })), range);
  const total = rows.reduce((s, r) => s + r.amount, 0);

  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amount);
  // 'Other' is one bucket: its own spend plus anything beyond the top five, never a second 'Other' row.
  const sorted = [...byCat.entries()].filter(([c]) => c !== 'Other').sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5);
  const other = (byCat.get('Other') ?? 0) + sorted.slice(5).reduce((s, [, v]) => s + v, 0);
  if (other > 0) top.push(['Other', other]);
  const categories = top.map(([category, amount]) => ({
    category,
    amount,
    percent: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
  }));
  return { series, total, categories, source: 'local' };
}

export type DayBreakdown = {
  /** YYYY-MM-DD */
  date: string;
  total: number;
  /** Largest first. */
  categories: { category: string; amount: number }[];
};

/** Days in the range that have activity, newest first, each with its category split. From the phone's own data. */
export async function dailyBreakdown(type: InsightType, range: InsightRange, read = transactionsBetween): Promise<DayBreakdown[]> {
  const txType = type === 'EXPENSE' ? 'expense' : 'income';
  const rows = await read(rangeStartISO(range) ?? '1900-01-01', todayISO(), txType);
  const byDay = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const cats = byDay.get(r.date) ?? new Map<string, number>();
    cats.set(r.category, (cats.get(r.category) ?? 0) + r.amount);
    byDay.set(r.date, cats);
  }
  return [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, cats]) => {
      const categories = [...cats.entries()]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount);
      return { date, total: categories.reduce((s, c) => s + c.amount, 0), categories };
    });
}

/** Days from a YYYY-MM-DD to another, inclusive of both ends' difference (to - from). */
function dayDiff(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

function shiftISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Category totals for this period next to the previous period of the same length, from the phone's data.
 * Top 5 categories by the larger of the two, the rest as "Other". Empty for ALL (no fixed start).
 */
export async function categoryComparison(
  type: InsightType,
  range: InsightRange,
  read = transactionsBetween,
): Promise<{ label: string; current: number; previous: number }[]> {
  const start = rangeStartISO(range);
  if (!start) return [];
  const today = todayISO();
  const days = dayDiff(start, today) + 1;
  const prevStart = shiftISO(start, -days);
  const prevEnd = shiftISO(start, -1);
  const txType = type === 'EXPENSE' ? 'expense' : 'income';
  const [now, before] = await Promise.all([
    read(start, today, txType),
    read(prevStart, prevEnd, txType),
  ]);
  const cur = new Map<string, number>();
  const prev = new Map<string, number>();
  for (const r of now) cur.set(r.category, (cur.get(r.category) ?? 0) + r.amount);
  for (const r of before) prev.set(r.category, (prev.get(r.category) ?? 0) + r.amount);
  const names = new Set([...cur.keys(), ...prev.keys()]);
  const rows = [...names]
    .map((label) => ({ label, current: cur.get(label) ?? 0, previous: prev.get(label) ?? 0 }))
    .sort((a, b) => Math.max(b.current, b.previous) - Math.max(a.current, a.previous));
  // 'Other' is one bucket: its own spend plus anything beyond the top five, never a second 'Other' row.
  const named = rows.filter((r) => r.label !== 'Other');
  const top = named.slice(0, 5);
  const rest = named.slice(5).concat(rows.filter((r) => r.label === 'Other')).reduce((acc, r) => ({ current: acc.current + r.current, previous: acc.previous + r.previous }), { current: 0, previous: 0 });
  if (rest.current > 0 || rest.previous > 0) top.push({ label: 'Other', ...rest });
  return top;
}

export type CategoryBudget = { spent: number; remaining: number; monthlyLimit: number; percentUsed: number };

/** Budget status for one category this month, or null when there is no budget / the request fails. */
export async function fetchCategoryBudget(month: string, category: string): Promise<CategoryBudget | null> {
  try {
    const rows = await apiFetch<RawCategory[]>(`/api/budgets/status?month=${month}`);
    const hit = rows.find((b) => String(b.category).toLowerCase() === category.toLowerCase());
    if (!hit) return null;
    return {
      spent: num(hit.spent),
      remaining: num(hit.remaining),
      monthlyLimit: num(hit.monthlyLimit),
      percentUsed: num(hit.percentUsed),
    };
  } catch {
    return null;
  }
}

/** Scope SQLite reuse to one load. Different time bounds always get separate reads. */
export function insightReader(): typeof transactionsBetween {
  const pending = new Map<string, ReturnType<typeof transactionsBetween>>();
  return (from, to, type) => {
    const key = JSON.stringify([from, to, type]);
    let rows = pending.get(key);
    if (!rows) {
      rows = transactionsBetween(from, to, type);
      pending.set(key, rows);
    }
    return rows;
  };
}
