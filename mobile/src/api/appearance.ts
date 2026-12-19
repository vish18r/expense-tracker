import { apiFetch } from './client';

export type ThemeChoice = 'LIGHT' | 'DARK' | 'SYSTEM';
export type AppearanceDto = { themeMode: ThemeChoice; updatedAt: string };

export function getAppearance(): Promise<AppearanceDto> {
  return apiFetch<AppearanceDto>('/api/me/appearance');
}

export function putAppearance(themeMode: ThemeChoice, updatedAt: string): Promise<AppearanceDto> {
  return apiFetch<AppearanceDto>('/api/me/appearance', { method: 'PUT', body: JSON.stringify({ themeMode, updatedAt }) });
}
