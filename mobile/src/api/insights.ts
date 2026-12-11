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
  const categories = (raw.spendingByCategory ?? []).map((c) => ({
    category: String(c.category ?? c.name ?? 'Other'),
    amount: num(c.amount ?? c.total),
    percent: num(c.percent ?? c.percentage),
  }));
  return { series, total: num(raw.total), categories, source: 'server' };
}

/** Same shape computed from the on-device database; used offline or when the server call fails. */
export async function localInsights(type: InsightType, range: InsightRange): Promise<InsightsData> {
  const txType = type === 'EXPENSE' ? 'expense' : 'income';
  const rows = await transactionsBetween(rangeStartISO(range), todayISO(), txType);
  const series = bucketSeries(rows.map((r) => ({ date: r.date, amount: r.amount })), range);
  const total = rows.reduce((s, r) => s + r.amount, 0);

  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amount);
  const sorted = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((s, [, v]) => s + v, 0);
  if (rest > 0) top.push(['Other', rest]);
  const categories = top.map(([category, amount]) => ({
    category,
    amount,
    percent: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
  }));
  return { series, total, categories, source: 'local' };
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
