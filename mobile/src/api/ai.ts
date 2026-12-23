import { apiFetch } from './client';

export type ChatRole = 'user' | 'assistant';
export type ReplyType = 'SMALL_TALK' | 'ANSWER' | 'CLARIFY' | 'HELP';

export type ChatCardRow = Record<string, unknown>;
export type ChatCard = { type: string; rows: ChatCardRow[] };

export type ChatMessage = {
  id: string;
  role: ChatRole;
  text: string;
  error?: boolean;
  replyType?: ReplyType;
  suggestions?: string[];
  cards?: ChatCard[];
};

type RawMsg = {
  id?: string;
  message?: string;
  text?: string;
  content?: string;
  role?: string;
  createdAt?: string;
  replyType?: string;
  suggestions?: unknown;
  cards?: unknown;
};

export type ChatReply = { text: string; replyType?: ReplyType; suggestions: string[]; cards: ChatCard[] };

const REPLY_TYPES: ReplyType[] = ['SMALL_TALK', 'ANSWER', 'CLARIFY', 'HELP'];

const toRole = (r?: string): ChatRole => (r?.toLowerCase() === 'user' ? 'user' : 'assistant');
let counter = 0;
export const newMessageId = () => `m${Date.now()}-${counter++}`;

function toReplyType(v?: string): ReplyType | undefined {
  const upper = v?.toUpperCase() as ReplyType | undefined;
  return upper && REPLY_TYPES.includes(upper) ? upper : undefined;
}

function toSuggestions(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 3) : [];
}

function toCards(v: unknown): ChatCard[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((c): c is { type: string; rows: ChatCardRow[] } => !!c && typeof c === 'object' && Array.isArray((c as { rows?: unknown }).rows))
    .map((c) => ({ type: String(c.type), rows: c.rows }));
}

const textOf = (m: RawMsg) => m.text ?? m.content ?? m.message ?? '';

export async function sendChat(message: string): Promise<ChatReply> {
  const res = await apiFetch<RawMsg>('/api/ai/chat', { method: 'POST', body: JSON.stringify({ message }) });
  return { text: textOf(res), replyType: toReplyType(res.replyType), suggestions: toSuggestions(res.suggestions), cards: toCards(res.cards) };
}

/** Returns messages oldest-first. Older servers return the most recent N, newest first, without timestamps. */
export async function fetchHistory(limit = 50): Promise<ChatMessage[]> {
  const raw = await apiFetch<RawMsg[]>(`/api/ai/history?limit=${limit}`);
  const list = Array.isArray(raw) ? raw : [];
  const hasTimes = list.length > 0 && list.every((m) => m.createdAt);
  const ordered = hasTimes
    ? [...list].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    : [...list].reverse();
  return ordered.map((m) => ({
    id: m.id ?? newMessageId(),
    role: toRole(m.role),
    text: textOf(m),
    replyType: toReplyType(m.replyType),
    suggestions: toSuggestions(m.suggestions),
    cards: toCards(m.cards),
  }));
}
