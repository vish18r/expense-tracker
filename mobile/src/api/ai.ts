import { apiFetch } from './client';

export type ChatRole = 'user' | 'assistant';
export type ChatMessage = { id: string; role: ChatRole; text: string; error?: boolean };

type RawMsg = { message?: string; content?: string; role?: string; createdAt?: string };

const toRole = (r?: string): ChatRole => (r?.toLowerCase() === 'user' ? 'user' : 'assistant');
let counter = 0;
export const newMessageId = () => `m${Date.now()}-${counter++}`;

export async function sendChat(message: string): Promise<string> {
  const res = await apiFetch<RawMsg>('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message }) });
  return res.message ?? res.content ?? '';
}

/** Returns messages oldest-first. The backend returns the most recent N, newest first, without timestamps. */
export async function fetchHistory(limit = 50): Promise<ChatMessage[]> {
  const raw = await apiFetch<RawMsg[]>(`/api/ai/history?limit=${limit}`);
  const list = Array.isArray(raw) ? raw : [];
  const hasTimes = list.length > 0 && list.every((m) => m.createdAt);
  const ordered = hasTimes
    ? [...list].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    : [...list].reverse();
  return ordered.map((m) => ({ id: newMessageId(), role: toRole(m.role), text: m.message ?? m.content ?? '' }));
}
