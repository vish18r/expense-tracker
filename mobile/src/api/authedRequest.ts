import { fetchText, getServerAddress, getToken } from './client';

/**
 * Result of an authenticated call that distinguishes "not allowed" from "session expired".
 * Password checks may return 401 for a wrong current password while the session is valid.
 */
export type ReqResult<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'expired' }
  | { kind: 'forbidden'; message?: string }
  | { kind: 'rejected'; status: number; message?: string }
  | { kind: 'unreachable' };

export async function authedRequest<T>(
  path: string,
  init: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; signal?:AbortSignal } = {},
): Promise<ReqResult<T>> {
  const [serverAddress,token] = await Promise.all([getServerAddress(),getToken()]);
  let response: Awaited<ReturnType<typeof fetchText>>;
  try {
    response = await fetchText(`${serverAddress}${path}`, {
      signal:init.signal,
      method: init.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    return { kind: 'unreachable' };
  }

  let body: any = {};
  try {
    const text = await response.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    // Not JSON (e.g. a proxy page): treat as an empty body.
  }
  const message = typeof body?.message === 'string' && body.message.length > 0 ? body.message : undefined;

  if (response.ok) return { kind: 'ok', data: body as T };
  if (response.status === 403) return { kind: 'forbidden', message };
  if (response.status === 401) {
    if(token!==await getToken() || serverAddress!==await getServerAddress())return {kind:'unreachable'};
    return message && !body?.sessionInvalid ? { kind: 'rejected', status: 401, message } : { kind: 'expired' };
  }
  return { kind: 'rejected', status: response.status, message };
}

/** A short user-facing sentence for a failed result. */
export function failureText<T>(res: ReqResult<T>, fallback = 'Something went wrong. Try again.'): string {
  switch (res.kind) {
    case 'ok':
      return '';
    case 'expired':
      return 'Your session has expired. Please log in again.';
    case 'forbidden':
      return res.message ?? 'Not allowed.';
    case 'unreachable':
      return 'Could not reach the server. Check your connection and try again.';
    case 'rejected':
      return res.message ?? fallback;
  }
}
