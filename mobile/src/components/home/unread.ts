import { apiFetch } from '../../api/client';

/** True when the user has at least one unread notification. Any error resolves to false. */
export async function hasUnreadNotifications(): Promise<boolean> {
  try {
    const res = await apiFetch<{ unreadCount?: number }>('/api/notifications?filter=all&size=1');
    return (res.unreadCount ?? 0) > 0;
  } catch {
    return false;
  }
}
