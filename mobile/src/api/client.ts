import * as SecureStore from 'expo-secure-store';

const SERVER_ADDRESS_KEY = 'server_address';
const TOKEN_KEY = 'auth_token';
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

export async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function isLoggedIn(): Promise<boolean> {
  return (await getToken()) !== null;
}

class ApiError extends Error {}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const serverAddress = await getServerAddress();
  const token = await getToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${serverAddress}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(`Could not reach the server at ${serverAddress}. Check the address and your network.`);
  }

  const text = await response.text();
  const body = text ? JSON.parse(text) : {};

  if (!response.ok) {
    throw new ApiError(body.message ?? `Request failed (${response.status}).`);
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
  password: string,
): Promise<RegisterOutcome> {
  const body = await apiFetch<{ message?: string; token?: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ firstName, lastName, email, mobile, password }),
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
  const body = await apiFetch<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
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

export type AccountResponse = {
  id: string;
  name: string;
  openingBalance: number;
  balance: number;
};

export type TransferResponse = {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  transferDate: string;
  note: string;
};

export async function fetchAccounts(): Promise<AccountResponse[]> {
  return apiFetch<AccountResponse[]>('/api/accounts');
}

export async function createAccount(name: string, openingBalance: number): Promise<AccountResponse> {
  return apiFetch<AccountResponse>('/api/accounts', {
    method: 'POST',
    body: JSON.stringify({ name, openingBalance }),
  });
}

export async function updateAccount(id: string, name: string, openingBalance: number): Promise<AccountResponse> {
  return apiFetch<AccountResponse>(`/api/accounts/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name, openingBalance }),
  });
}

export async function deleteAccount(id: string): Promise<void> {
  await apiFetch<void>(`/api/accounts/${id}`, { method: 'DELETE' });
}

export async function fetchTransfers(): Promise<TransferResponse[]> {
  return apiFetch<TransferResponse[]>('/api/transfers');
}

export async function createTransfer(
  fromAccountId: string,
  toAccountId: string,
  amount: number,
  transferDate: string,
  note: string,
): Promise<TransferResponse> {
  return apiFetch<TransferResponse>('/api/transfers', {
    method: 'POST',
    body: JSON.stringify({ fromAccountId, toAccountId, amount, transferDate, note }),
  });
}

export type SyncCategoryItem = {
  id: string | null;
  name: string;
  type: string;
  deleted: boolean;
  updatedAt: string;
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

export type SyncPullResult = {
  categories: SyncCategoryItem[];
  transactions: SyncTransactionItem[];
  serverTime: string;
};

export async function pullSync(since: string): Promise<SyncPullResult> {
  return apiFetch<SyncPullResult>(`/api/sync/pull?since=${encodeURIComponent(since)}`);
}
