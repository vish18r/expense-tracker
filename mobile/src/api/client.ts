import {sessionChanged} from '../sessionExit';
import * as SecureStore from 'expo-secure-store';

const SERVER_ADDRESS_KEY = 'server_address';
const TOKEN_KEY = 'auth_token';
const MUST_CHANGE_KEY = 'must_change_password';
// Hosted backend by default. For local testing, type http://localhost:8080 in the Server address field on the Log in screen.
const DEFAULT_SERVER_ADDRESS = 'https://expense-tracker-backend-7wvj.onrender.com';

export async function getServerAddress(): Promise<string> {
  const stored = await SecureStore.getItemAsync(SERVER_ADDRESS_KEY);
  return stored ?? DEFAULT_SERVER_ADDRESS;
}

export async function setServerAddress(address: string): Promise<void> {
  await SecureStore.setItemAsync(SERVER_ADDRESS_KEY, address.trim());
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

const LOCAL_OWNER_KEY = 'local_data_owner';

/** The account whose local database is in use on this phone (null before any sign-in). */
export function readLocalDataOwner(): Promise<string | null> {
  return SecureStore.getItemAsync(LOCAL_OWNER_KEY);
}

export async function writeLocalDataOwner(owner: string): Promise<void> {
  await SecureStore.setItemAsync(LOCAL_OWNER_KEY, owner);
}

/** The account a JWT was issued to (its subject claim), or null if the token cannot be read. */
function tokenOwner(token: string): string | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const sub = JSON.parse(json).sub;
    return typeof sub === 'string' && sub ? sub.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** True only when the email belongs to the account the stored token was issued to. */
export async function belongsToSignedInAccount(email: string | null | undefined): Promise<boolean> {
  const token = await getToken();
  return !!token && !!email && tokenOwner(token) === email.trim().toLowerCase();
}

export async function setToken(token: string): Promise<void> {
  // Forget the previous account's name and role in memory before the new account loads.
  await (await import('../useRole')).clearWhoAmI();
  // Each account has its own local database. Signing in switches to that account's database; the other
  // accounts' data on this phone is kept and comes back when they sign in again.
  const owner = tokenOwner(token);
  if (owner) await (await import('../db')).switchLocalDataOwner(owner);
  await SecureStore.deleteItemAsync('collection_viewer');
  await SecureStore.deleteItemAsync('profile_cache_v1');
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  reads.clear();
  sessionChanged(true);
}

export async function clearToken(): Promise<void> {
  const cached=await SecureStore.getItemAsync('profile_cache_v1');
  const account=cached?JSON.parse(cached):null;
  if(account?.role==='GENERAL_USER'&&account.id){
    await (await import('../shop')).clearMemberRows(account.id);
  }
  await SecureStore.deleteItemAsync('profile_cache_v1');
  await SecureStore.deleteItemAsync('collection_viewer');
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(MUST_CHANGE_KEY);
  reads.clear();
  sessionChanged(false);
}

/** True when the server said this account must set a new password before anything else (first login of a staff account). */
export async function getMustChangePassword(): Promise<boolean> {
  return (await SecureStore.getItemAsync(MUST_CHANGE_KEY)) === '1';
}

export async function setMustChangePassword(value: boolean): Promise<void> {
  if (value) await SecureStore.setItemAsync(MUST_CHANGE_KEY, '1');
  else await SecureStore.deleteItemAsync(MUST_CHANGE_KEY);
}

export async function isLoggedIn(): Promise<boolean> {
  return (await getToken()) !== null;
}

export class ApiError extends Error {
  /** HTTP status when the server answered; undefined when it could not be reached. */
  status?: number;
}

/** The server rejected our login token (expired or invalid): the user has to log in again. */
export class AuthError extends ApiError {}

/** The request never got an HTTP answer (no connection, DNS failure, timeout). */
export class NetworkError extends ApiError {}

// Share only simultaneous plain reads. A write fences both sides of its request.
const reads = new Map<string, Promise<unknown>>();
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  // Public sign-in requests must work even when an older login has been revoked.
  const publicAuth = /^\/api\/auth\/(signup|request-otp|verify-otp|register|verify-email|login|forgot-password|google|send-email-code|confirm-email-code)$/.test(path);
  const [server, token] = await Promise.all([getServerAddress(), publicAuth ? null : getToken()]);
  if (!token || Object.keys(options).length) return requestJson<T>(server,token,path,options);
  const key = JSON.stringify([server, token, path]);
  const existing = reads.get(key);
  if (existing) return existing as Promise<T>;
  const work = requestJson<T>(server,token,path,options);
  reads.set(key, work);
  try { return await work; }
  finally { if (reads.get(key) === work) reads.delete(key); }
}

type TextResponse = Pick<Response, 'ok' | 'status' | 'text'>;

// Include body download in the deadline, even on native transports that ignore abort.
export async function fetchText(url: string, options: RequestInit, timeoutMs = 45000): Promise<TextResponse> {
  const controller = new AbortController();
  const write = (options.method ?? 'GET').toUpperCase() !== 'GET';
  if (write) reads.clear();
  let cancel!: () => void;
  const deadline = new Promise<never>((_, reject) => {
    cancel = () => {
      reject(new NetworkError('Request interrupted. Check your connection.'));
      controller.abort();
    };
  });
  const timer = setTimeout(cancel, timeoutMs);
  options.signal?.addEventListener('abort', cancel);
  try {
    if (options.signal?.aborted) { cancel(); return await deadline; }
    const download = async () => {
      const response = await fetch(url, {...options, signal: controller.signal});
      const body = await response.text();
      return {ok: response.ok, status: response.status, text: async () => body};
    };
    return await Promise.race([download(), deadline]);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
    if (write) reads.clear();
  }
}

async function requestJson<T>(serverAddress:string,token:string|null,path:string,options:RequestInit):Promise<T>{
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: TextResponse;
  try {
    response = await fetchText(`${serverAddress}${path}`, { ...options, headers }, path === '/api/auth/me' ? 10000 : 45000);
  } catch {
    throw new NetworkError(`Could not reach the server at ${serverAddress}. Check the address and your network.`);
  }

  const text = await response.text();
  let body: any = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    // A proxy error page (e.g. while the server restarts) is not JSON; keep going with an empty body.
  }

  if (!response.ok) {
    // A role restriction (403) never invalidates a session. A late reply from
    // a previous session must not sign out a newly authenticated account.
    if (token && response.status === 401 &&
        (token !== await getToken() || serverAddress !== await getServerAddress())) {
      throw new ApiError('Session changed. Please retry.');
    }
    if (token && response.status === 401 &&
        (path !== '/api/auth/change-password' || body?.sessionInvalid === true)) {
      const err = new AuthError('Your session has expired. Please log in again.');
      err.status = response.status;
      throw err;
    }
    // Validation failures: show the first invalid field's own message (e.g. "password must be ...") over the generic one.
    const fieldMessage = body?.errors && typeof body.errors === 'object'
      ? Object.values(body.errors).find((v): v is string => typeof v === 'string' && v.length > 0)
      : undefined;
    const err = new ApiError(fieldMessage ?? body?.message ?? (response.status===403
      ? 'You do not have permission for this action.' : `Request failed (${response.status}).`));
    err.status = response.status;
    throw err;
  }

  return body as T;
}

export async function signup(
  firstName: string,
  lastName: string,
  email: string,
  phoneNumber: string,
): Promise<string> {
  const body = await apiFetch<{ message: string }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ firstName, lastName, email, phoneNumber }),
  });
  return body.message;
}

export async function requestOtp(email: string): Promise<string> {
  const body = await apiFetch<{ message: string }>('/api/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return body.message;
}

export async function verifyOtp(email: string, code: string): Promise<string> {
  const body = await apiFetch<{ token: string }>('/api/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });
  await setToken(body.token);
  return body.token;
}

export async function sendEmailVerificationCode(email: string): Promise<string> {
  const body = await apiFetch<{ message: string }>('/api/auth/send-email-code', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return body.message;
}

export async function confirmEmailVerificationCode(email: string, code: string): Promise<string> {
  const body = await apiFetch<{ message: string }>('/api/auth/confirm-email-code', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });
  return body.message;
}

export type RegisterOutcome =
  | { verified: true }
  | { verified: false; message: string };

export async function register(
  firstName: string,
  lastName: string,
  email: string,
  mobile: string,
  password: string, shopName?: string,
  skipEmailVerification = false,
): Promise<RegisterOutcome> {
  const body = await apiFetch<{ message?: string; token?: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ firstName, lastName, email, mobile, password, shopName, skipEmailVerification }),
  });
  if (body.token) {
    await setToken(body.token);
    return { verified: true };
  }
  return { verified: false, message: body.message ?? 'A verification code has been sent to your email.' };
}

export async function verifyEmail(email: string, code: string): Promise<string> {
  const body = await apiFetch<{ token: string }>('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  });
  await setToken(body.token);
  return body.token;
}

export async function login(identifier: string, password: string): Promise<string> {
  const body = await apiFetch<{ token: string; mustChangePassword?: boolean }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
  await setToken(body.token);
  await setMustChangePassword(body.mustChangePassword === true);
  return body.token;
}

export async function loginWithGoogle(idToken: string): Promise<string> {
  const body = await apiFetch<{ token: string }>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  await setToken(body.token);
  return body.token;
}

export async function forgotPassword(identifier: string): Promise<string> {
  const body = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ identifier }),
  });
  return body.message;
}

export type DashboardCategoryItem = { category: string; total: number; percent: number };
export type DashboardTrendItem = { month: string; income: number; expense: number };

export type DashboardResponse = {
  month: string;
  income: number;
  expense: number;
  net: number;
  savingsRatePercent: number | null;
  averageDailySpend: number;
  daysCounted: number;
  byCategory: DashboardCategoryItem[];
  trend: DashboardTrendItem[];
};

export type MeResponse = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  createdAt: string;
  verified: boolean;
  role?: string;
  shopName?: string;
  mustChangePassword?: boolean;
};

export async function fetchMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>('/api/auth/me');
}

export async function fetchDashboard(month: string, months: number): Promise<DashboardResponse> {
  return apiFetch<DashboardResponse>(`/api/dashboard?month=${month}&months=${months}`);
}

export type QuickEntryApiResult = {
  amount: number;
  category: string;
  payment: string;
  date: string;
  note: string;
  type: 'expense' | 'income';
};

export async function quickParseOnServer(text: string): Promise<QuickEntryApiResult> {
  return apiFetch<QuickEntryApiResult>('/api/transactions/quick', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export type SyncCategoryItem = {
  id: string | null;
  name: string;
  type: string;
  deleted: boolean;
  updatedAt: string;
  icon?: string | null;
  color?: string | null;
};

export type SyncTransactionItem = {
  id: string | null;
  categoryId: string | null;
  type: string;
  amount: number;
  note: string;
  payment: string;
  transactionDate: string;
  deleted: boolean;
  updatedAt: string;
  receiptData: string | null;
  receiptMimeType: string | null;
  categoryName?: string | null;
};

export type SyncPushResult = { applied: number; skippedDueToConflict: number };

export async function pushSync(
  categories: SyncCategoryItem[],
  transactions: SyncTransactionItem[],
): Promise<SyncPushResult> {
  return apiFetch<SyncPushResult>('/api/sync/push', {
    method: 'POST',
    body: JSON.stringify({ categories, transactions }),
  });
}

export type ReminderSettingsDto = {
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  updatedAt: string;
};

export async function getReminderSettings(): Promise<ReminderSettingsDto> {
  return apiFetch<ReminderSettingsDto>('/api/me/settings');
}

export async function putReminderSettings(body: ReminderSettingsDto): Promise<ReminderSettingsDto> {
  return apiFetch<ReminderSettingsDto>('/api/me/settings', { method: 'PUT', body: JSON.stringify(body) });
}

export type SyncPullResult = {
  categories: SyncCategoryItem[];
  transactions: SyncTransactionItem[];
  serverTime: string;
  nextCursor?: string | null;
};

export async function pullSync(since: string, cursor?: string | null, limit = 200): Promise<SyncPullResult> {
  const params = `since=${encodeURIComponent(since)}&limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
  return apiFetch<SyncPullResult>(`/api/sync/pull?${params}`);
}

export async function collectionViewer(): Promise<string> {
  const token = await getToken();
  if (!token) return 'local';
  const cached = await SecureStore.getItemAsync('collection_viewer');
  if (cached) return cached;
  const profile = await SecureStore.getItemAsync('profile_cache_v1');
  const id = (profile && JSON.parse(profile).id) || (await fetchMe()).id;
  if (!id || token !== await getToken()) throw new Error('Session changed');
  await SecureStore.setItemAsync('collection_viewer', id);
  return id;
}
