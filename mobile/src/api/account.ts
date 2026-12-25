import { apiFetch, fetchText, getServerAddress, getToken } from './client';
import type { DeleteOutcome } from '../accountDeletion';

/**
 * DELETE /api/me. Uses its own fetch (not apiFetch) because apiFetch turns every 401/403 into a
 * "session expired" error, while here a rejected request normally means a wrong password.
 */
export async function deleteMyAccount(currentPassword: string): Promise<DeleteOutcome> {
  const [serverAddress,token] = await Promise.all([getServerAddress(),getToken()]);
  let response: Awaited<ReturnType<typeof fetchText>>;
  try {
    response = await fetchText(`${serverAddress}/api/me`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ currentPassword, confirm: 'DELETE' }),
    });
  } catch {
    return { kind: 'unreachable' };
  }
  if (response.ok) return { kind: 'ok' };

  let serverMessage: string | undefined;
  try {
    const text = await response.text();
    const body = text ? JSON.parse(text) : {};
    if (typeof body.message === 'string') serverMessage = body.message;
  } catch {
    // Not JSON: fall back to the generic message for the status.
  }
  return { kind: 'rejected', status: response.status, serverMessage };
}

/** The full data export the server already provides (GET /api/backup), as pretty JSON text. */
export async function fetchBackupJson(): Promise<string> {
  const data = await apiFetch<unknown>('/api/backup');
  return JSON.stringify(data, null, 2);
}
