import { apiFetch } from './client';
import { saveOfflineCache } from '../offlineCache';

export type Goal = {
  id: string;
  name: string;
  icon: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string | null; // yyyy-MM-dd
  createdAt: string;
};

export type GoalsResponse = {
  goals: Goal[];
  totalSaved: number;
  totalTarget: number;
  percent: number;
};

export type GoalInput = { name: string; icon: string; targetAmount: number; targetDate?: string | null };

/** Loads goals and keeps a copy on the phone for offline viewing (see loadGoalsCache). */
export const GOALS_CACHE_KEY = 'goals:list';
export const fetchGoals = async (): Promise<GoalsResponse> => {
  const r = await apiFetch<GoalsResponse>('/api/goals');
  void saveOfflineCache(GOALS_CACHE_KEY, r).catch(() => {});
  return r;
};

export const createGoal = (input: GoalInput) =>
  apiFetch<Goal>('/api/goals', { method: 'POST', body: JSON.stringify(input) });

export const updateGoal = (id: string, input: GoalInput) =>
  apiFetch<Goal>(`/api/goals/${id}`, { method: 'PUT', body: JSON.stringify(input) });

export const contributeToGoal = (id: string, amount: number) =>
  apiFetch<Goal>(`/api/goals/${id}/contribute`, { method: 'POST', body: JSON.stringify({ amount }) });

export async function deleteGoal(id: string): Promise<void> {
  await apiFetch(`/api/goals/${id}`, { method: 'DELETE' });
}

/** icon key -> emoji */
export const GOAL_ICONS: Record<string, string> = {
  shield: '🛡️',
  airplane: '✈️',
  laptop: '💻',
  home: '🏠',
  car: '🚗',
  gift: '🎁',
};

export const goalEmoji = (key: string) => GOAL_ICONS[key] ?? '🎯';
