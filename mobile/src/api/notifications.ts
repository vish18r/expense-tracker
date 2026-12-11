import * as FileSystem from 'expo-file-system/legacy';
import { apiFetch } from './client';

export type NotificationType = 'ALERT' | 'AI_INSIGHT' | 'PAYMENT' | 'BILL';
export type NotificationFilter = 'all' | 'alerts' | 'ai' | 'payments';

export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  actionType: string | null;
  createdAt: string;
  readAt: string | null;
  isRead: boolean;
};

const cachePath = (filter: NotificationFilter) => `${FileSystem.documentDirectory}notifications-cache-${filter}.json`;

type Raw = Partial<AppNotification> & { read?: boolean };

function normalize(r: Raw): AppNotification {
  return {
    id: String(r.id),
    type: (r.type ?? 'ALERT') as NotificationType,
    title: r.title ?? '',
    body: r.body ?? '',
    actionType: r.actionType ?? null,
    createdAt: r.createdAt ?? new Date().toISOString(),
    readAt: r.readAt ?? null,
    isRead: r.isRead ?? r.read ?? r.readAt != null,
  };
}

export async function fetchNotifications(filter: NotificationFilter): Promise<AppNotification[]> {
  const raw = await apiFetch<Raw[] | { items?: Raw[] }>(`/api/notifications?filter=${filter}`);
  const rows = Array.isArray(raw) ? raw : (raw.items ?? []);
  const list = rows.map(normalize);
  FileSystem.writeAsStringAsync(cachePath(filter), JSON.stringify(list)).catch(() => {});
  return list;
}

export async function loadCachedNotifications(filter: NotificationFilter): Promise<AppNotification[] | null> {
  try {
    const info = await FileSystem.getInfoAsync(cachePath(filter));
    if (!info.exists) return null;
    return (JSON.parse(await FileSystem.readAsStringAsync(cachePath(filter))) as Raw[]).map(normalize);
  } catch {
    return null;
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiFetch(`/api/notifications/${id}/read`, { method: 'PUT' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/api/notifications/read-all', { method: 'PUT' });
}

export async function fetchUnreadCount(): Promise<number> {
  const list = await fetchNotifications('all');
  return list.filter((n) => !n.isRead).length;
}
