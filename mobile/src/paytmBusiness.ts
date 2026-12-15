export const IST_OFFSET_MS = 330 * 60 * 1000;

export type ParsedPaytmBusiness = {
  amount: number;
  payerName: string;
  /** Epoch ms of the payment. */
  occurredAt: number;
  eventType: 'UPI_SALE';
};

// "₹20.00 Received from VISHAL", "Rs 1,250.50 Received from RAVI"
const TITLE_RE = /^\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)\s+Received\s+from\s+(.+?)\s*$/i;
// "Received on 13 Dec 2026 02:09 PM"
const BODY_RE = /(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const clean = (s: string | undefined | null) => (s ?? '').replace(/[  ]/g, ' ');

/** Parses the date line of a Paytm for Business notification as Asia/Kolkata time (UTC+5:30, no DST). */
export function parseBodyDate(text: string): number | null {
  const m = clean(text).match(BODY_RE);
  if (!m) return null;
  const day = Number(m[1]);
  const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
  const year = Number(m[3]);
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  if (month < 0 || hour < 1 || hour > 12 || minute > 59 || day < 1 || day > 31) return null;
  const pm = m[6].toUpperCase() === 'PM';
  if (hour === 12) hour = 0;
  if (pm) hour += 12;
  const ms = Date.UTC(year, month, day, hour, minute, 0) - IST_OFFSET_MS;
  // Reject impossible dates such as 31 Feb that Date.UTC would silently roll over.
  const check = new Date(ms + IST_OFFSET_MS);
  if (check.getUTCDate() !== day || check.getUTCMonth() !== month) return null;
  return ms;
}

/**
 * Parses a Paytm for Business "received" notification. Returns null for any other wording
 * (settlements, transfers, offers): those are never counted as sales and never guessed.
 */
export function parsePaytmBusiness(
  title: string | undefined | null,
  text: string | undefined | null,
  postedAtMs?: number,
): ParsedPaytmBusiness | null {
  const m = clean(title).match(TITLE_RE);
  if (!m) return null;
  const amount = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const payerName = m[2].trim();
  if (!payerName) return null;
  const fromBody = parseBodyDate(clean(text));
  const occurredAt = fromBody ?? (postedAtMs !== undefined && Number.isFinite(postedAtMs) ? postedAtMs : Date.now());
  return { amount, payerName, occurredAt, eventType: 'UPI_SALE' };
}

export type PaytmFields = {
  title?: string;
  titleBig?: string;
  text?: string;
  bigText?: string;
  subText?: string;
};

function matchReceived(s: string | undefined | null): { amount: number; payerName: string } | null {
  for (const line of clean(s).split(/\r?\n/)) {
    const m = line.match(TITLE_RE);
    if (!m) continue;
    const amount = Number(m[1].replace(/,/g, ''));
    const payerName = m[2].trim();
    if (!Number.isFinite(amount) || amount <= 0 || !payerName) continue;
    return { amount, payerName };
  }
  return null;
}

/**
 * Reads a Paytm for Business notification from any of its text fields. The amount, "Received from"
 * and payer must come from one field, and the date from any field. Anything else returns null.
 */
export function parsePaytmBusinessFromFields(f: PaytmFields, postedAtMs?: number): ParsedPaytmBusiness | null {
  const found = [f.title, f.titleBig, f.text, f.bigText, f.subText].map(matchReceived).find((x) => x !== null);
  if (!found) return null;
  let occurredAt: number | null = null;
  for (const body of [f.text, f.bigText, f.subText, f.titleBig, f.title]) {
    occurredAt = parseBodyDate(clean(body));
    if (occurredAt !== null) break;
  }
  const time = occurredAt ?? (postedAtMs !== undefined && Number.isFinite(postedAtMs) ? postedAtMs : Date.now());
  return { amount: found.amount, payerName: found.payerName, occurredAt: time, eventType: 'UPI_SALE' };
}

/** The exact string that is hashed: package|amount|payerName|occurredAt (to the second). */
export function fingerprintInput(pkg: string, amount: number, payerName: string, occurredAtMs: number): string {
  return [pkg, amount.toFixed(2), payerName, Math.floor(occurredAtMs / 1000)].join('|');
}

/** SHA-256 hex fingerprint; the hash function is injected so this stays testable without Expo. */
export async function collectionFingerprint(
  sha256Hex: (input: string) => Promise<string>,
  pkg: string,
  amount: number,
  payerName: string,
  occurredAtMs: number,
): Promise<string> {
  return sha256Hex(fingerprintInput(pkg, amount, payerName, occurredAtMs));
}
