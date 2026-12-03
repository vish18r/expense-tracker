import { toISODate, todayISO } from './format';

export type TxType = 'expense' | 'income';

export type QuickEntryResult =
  | {
      ok: true;
      amount: number;
      category: string;
      payment: string;
      date: string;
      note: string;
      type: TxType;
    }
  | { ok: false; error: string };

const AMOUNT_RE = /(\d+(?:\.\d{1,2})?)/;
const PAYMENT_RE = /\b(cash|upi|card|bank)\b/i;
const INCOME_RE = /\b(salary|received|got|credit|income)\b/i;
const YESTERDAY_RE = /\byesterday\b/i;
const RS_RE = /\brs\.?\b/i;

/** Keyword -> category, checked in order; first match wins. Mirrors the backend's quick-entry parser. */
const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/\b(lunch|dinner|breakfast|food|coffee|restaurant|pizza|snack|cafe)\b/i, 'Food'],
  [/\b(uber|ola|taxi|cab|bus|train|flight|travel|fuel|petrol|diesel)\b/i, 'Travel'],
  [/\b(bill|electricity|water bill|recharge|internet|rent|wifi)\b/i, 'Bills'],
  [/\b(shopping|clothes|amazon|flipkart|mall)\b/i, 'Shopping'],
  [/\b(medicine|doctor|hospital|pharmacy|health)\b/i, 'Health'],
  [/\b(movie|netflix|game|entertainment|party)\b/i, 'Entertainment'],
  [/\bsalary\b/i, 'Salary'],
  [/\bbusiness\b/i, 'Business'],
  [/\bgift\b/i, 'Gift'],
];

function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toISODate(d);
}

function normalizePayment(rawMatch: string | undefined): string {
  if (!rawMatch) return 'UPI';
  const lower = rawMatch.toLowerCase();
  if (lower === 'upi') return 'UPI';
  return lower[0].toUpperCase() + lower.slice(1);
}

/**
 * Parses a short free-text phrase (e.g. "lunch 250 cash") into transaction fields, for the
 * offline/not-logged-in fallback path of the home screen's quick-entry bar. Mirrors the
 * backend's POST /api/transactions/quick parsing rules so results are consistent either way.
 */
export function parseQuickEntry(rawText: string): QuickEntryResult {
  const text = rawText.trim();
  if (!text) {
    return { ok: false, error: "Type something like 'lunch 250 cash'." };
  }

  const amountMatch = text.match(AMOUNT_RE);
  if (!amountMatch) {
    return { ok: false, error: "I couldn't find an amount. Try 'lunch 250'." };
  }
  const amount = Number(amountMatch[1]);

  const type: TxType = INCOME_RE.test(text) ? 'income' : 'expense';
  const payment = normalizePayment(text.match(PAYMENT_RE)?.[1]);
  const date = YESTERDAY_RE.test(text) ? yesterdayISO() : todayISO();

  let category = 'Other';
  for (const [re, cat] of CATEGORY_KEYWORDS) {
    if (re.test(text)) {
      category = cat;
      break;
    }
  }

  const note = text
    .replace(AMOUNT_RE, '')
    .replace(PAYMENT_RE, '')
    .replace(YESTERDAY_RE, '')
    .replace(RS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { ok: true, amount, category, payment, date, note: note || text, type };
}
