import { apiFetch } from './client';

export type ParsedReceipt = { merchant: string | null; amount: number | null; date: string | null };

/** Sends text recognised on the phone to the server for guessing merchant/amount/date. The image is never uploaded. */
export async function parseReceiptText(text: string): Promise<ParsedReceipt> {
  const raw = await apiFetch<{ merchant?: string | null; amount?: unknown; date?: string | null }>(
    '/api/receipts/parse',
    { method: 'POST', body: JSON.stringify({ text }) },
  );
  const amount = raw.amount === null || raw.amount === undefined ? null : Number(raw.amount);
  return {
    merchant: raw.merchant ?? null,
    amount: amount !== null && Number.isFinite(amount) ? amount : null,
    date: raw.date ?? null,
  };
}
