import { apiFetch } from './client';
import { saveOfflineCache } from '../offlineCache';

export type ThemeChoice = 'LIGHT' | 'DARK' | 'SYSTEM';
export type AppearanceDto = { themeMode: ThemeChoice; updatedAt: string };

export async function getAppearance(): Promise<AppearanceDto> {
  const a = await apiFetch<AppearanceDto>('/api/me/appearance');
  void saveOfflineCache('appearance', a).catch(() => {});
  return a;
}

export function putAppearance(themeMode: ThemeChoice, updatedAt: string): Promise<AppearanceDto> {
  return apiFetch<AppearanceDto>('/api/me/appearance', { method: 'PUT', body: JSON.stringify({ themeMode, updatedAt }) });
}
