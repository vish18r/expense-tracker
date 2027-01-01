// Read helpers that keep a copy of the server's answer on the phone, and fall back to that copy
// when the server can't be reached. Each helper throws only when there is no saved copy either.
import { getReminderSettings, fetchMe, type ReminderSettingsDto, type MeResponse } from './client';
import { fetchAdminUsers, fetchAudit } from './admin';
import type { ReqResult } from './authedRequest';
import { loadOfflineCache, saveOfflineCache } from '../offlineCache';

export async function readThroughCache<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  try {
    const fresh = await fetcher();
    void saveOfflineCache(key, fresh).catch(() => {});
    return fresh;
  } catch (e) {
    const cached = await loadOfflineCache<T>(key).catch(() => null);
    if (cached) return cached.value;
    throw e;
  }
}

export const reminderSettingsCacheKey = 'settings:reminders';
export const profileCacheKey = 'profile:me';

export function getReminderSettingsCached(): Promise<ReminderSettingsDto> {
  return readThroughCache(reminderSettingsCacheKey, getReminderSettings);
}

export function fetchMeCached(): Promise<MeResponse> {
  return readThroughCache(profileCacheKey, fetchMe);
}

/** Result-style read (ReqResult). Saves good answers; serves the saved copy only when the phone is offline. */
export async function resultThroughCache<T>(key: string, fetcher: () => Promise<ReqResult<T>>): Promise<ReqResult<T>> {
  const res = await fetcher();
  if (res.kind === 'ok') {
    void saveOfflineCache(key, res.data).catch(() => {});
    return res;
  }
  if (res.kind === 'unreachable') {
    const cached = await loadOfflineCache<T>(key).catch(() => null);
    if (cached) return { kind: 'ok', data: cached.value };
  }
  return res;
}

export function fetchAdminUsersCached(page = 0, size = 50, filters: Record<string, string> = {}, signal?: AbortSignal) {
  const key = `admin:users:${page}:${size}:${JSON.stringify(filters)}`;
  return resultThroughCache(key, () => fetchAdminUsers(page, size, filters, signal));
}

export function fetchAuditCached(page = 0, size = 50): Promise<Awaited<ReturnType<typeof fetchAudit>>> {
  return readThroughCache(`admin:audit:${page}:${size}`, () => fetchAudit(page, size));
}
