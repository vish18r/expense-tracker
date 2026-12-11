import { apiFetch } from './client';

export type ServerPayee = { raw: string; displayName: string; updatedAt: string };

export const fetchPayees = () => apiFetch<ServerPayee[]>('/api/payees');

export const putPayee = (raw: string, displayName: string) =>
  apiFetch<unknown>('/api/payees', { method: 'PUT', body: JSON.stringify({ raw, displayName }) });

export const mergeTransactionsOnServer = (keepId: string, removeIds: string[]) =>
  apiFetch<{ removed: number }>('/api/transactions/merge', {
    method: 'POST',
    body: JSON.stringify({ keepId, removeIds }),
  });
