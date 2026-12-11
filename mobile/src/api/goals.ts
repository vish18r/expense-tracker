import { apiFetch } from './client';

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

export const fetchGoals = () => apiFetch<GoalsResponse>('/api/goals');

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
