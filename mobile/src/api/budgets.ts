import { apiFetch } from './client';
import { saveOfflineCache } from '../offlineCache';

export type BudgetStatus = {
  id: string;
  category: string;
  monthlyLimit: number;
  spent: number;
  remaining: number;
  percentUsed: number;
  atRisk: boolean;
  month?: string;
};

/** Key for the phone copy of one month's budget status. */
export const budgetCacheKey = (month: string) => `budgets:status:${month}`;
export async function fetchBudgetStatus(month: string): Promise<BudgetStatus[]> {
  const r = await apiFetch<BudgetStatus[]>(`/api/budgets/status?month=${month}`);
  void saveOfflineCache(budgetCacheKey(month), r).catch(() => {});
  return r;
}

/** The budget closest to (or over) its limit, or null when there are none. */
export function mostAtRisk(budgets: BudgetStatus[]): BudgetStatus | null {
  if (budgets.length === 0) return null;
  return budgets.reduce((a, b) => (b.percentUsed > a.percentUsed ? b : a));
}

export async function createBudget(category: string, monthlyLimit: number): Promise<void> {
  await apiFetch('/api/budgets', { method: 'POST', body: JSON.stringify({ category, monthlyLimit }) });
}

export async function updateBudget(id: string, category: string, monthlyLimit: number): Promise<void> {
  await apiFetch(`/api/budgets/${id}`, { method: 'PUT', body: JSON.stringify({ category, monthlyLimit }) });
}
