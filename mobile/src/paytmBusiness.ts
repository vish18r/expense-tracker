import { PAYTM_BUSINESS_PACKAGE, PERSONAL_APP_PACKAGES } from './captureApps';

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
// "Received on 13 Dec 2026 02:09 PM" and "Received on 15 Dec 2026, 05:07:05 PM" (comma and seconds seen on the phone)
const BODY_RE = /(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)/i;
const RECEIVED_ON_RE = /Received on/i;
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
  const second = m[6] === undefined ? 0 : Number(m[6]);
  if (month < 0 || hour < 1 || hour > 12 || minute > 59 || second > 59 || day < 1 || day > 31) return null;
  // A year outside this range is a garbled notification (for example "1227"), never a real payment date.
  if (year < 2000 || year > 2100) return null;
  const pm = m[7].toUpperCase() === 'PM';
  if (hour === 12) hour = 0;
  if (pm) hour += 12;
  const ms = Date.UTC(year, month, day, hour, minute, second) - IST_OFFSET_MS;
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
  summaryText?: string;
  extraInfoText?: string;
  /** Lines of a grouped/inbox-style notification, when the listener sends them. */
  groupedLines?: string[];
};

/** The fields the listener sends for one notification (any may be missing). */
export type RawLike = {
  app?: unknown;
  title?: unknown;
  titleBig?: unknown;
  text?: unknown;
  bigText?: unknown;
  subText?: unknown;
  summaryText?: unknown;
  extraInfoText?: unknown;
};

const asText = (v: unknown): string | undefined => (v === undefined || v === null ? undefined : String(v));

export function paytmFieldsOf(raw: RawLike): PaytmFields {
  return {
    title: asText(raw.title),
    titleBig: asText(raw.titleBig),
    text: asText(raw.text),
    bigText: asText(raw.bigText),
    subText: asText(raw.subText),
    summaryText: asText(raw.summaryText),
    extraInfoText: asText(raw.extraInfoText),
  };
}

/**
 * A notification is a Paytm for Business candidate when it is the known package, carries a Paytm name
 * (the listener sends the package, not the app label), or has the "Received from" wording. Personal payment
 * apps are never candidates, so a personal UPI payment cannot land in the shop's Daily collection.
 */
export function isPaytmBusinessCandidate(raw: RawLike): boolean {
  const pkg = String(raw.app ?? '');
  if (PERSONAL_APP_PACKAGES.includes(pkg)) return false;
  if (pkg === PAYTM_BUSINESS_PACKAGE) return true;
  if (pkg.toLowerCase().includes('paytm')) return true;
  return parsePaytmBusinessFromFields(paytmFieldsOf(raw)) !== null;
}

/** Every text field joined with newlines, so no field is skipped. */
export function joinPaytmFields(f: PaytmFields): string {
  return [
    f.title,
    f.titleBig,
    f.text,
    f.bigText,
    f.subText,
    f.summaryText,
    f.extraInfoText,
    ...(f.groupedLines ?? []),
  ]
    .map((s) => clean(s).trim())
    .filter((s) => s.length > 0)
    .join('\n');
}

function matchReceived(combined: string): { amount: number; payerName: string } | null {
  for (const line of combined.split(/\r?\n/)) {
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
 * Reads a Paytm for Business credit from all text fields together. The amount, payer and "Received from"
 * come from the combined text; the time comes from a "Received on" date when present, otherwise from the
 * notification's posted time. A missing date never drops a payment.
 */
export function parsePaytmBusinessFromFields(f: PaytmFields, postedAtMs?: number): ParsedPaytmBusiness | null {
  const combined = joinPaytmFields(f);
  const found = matchReceived(combined);
  if (!found) return null;
  const fromBody = parseBodyDate(combined);
  // "Received on" with a date we cannot read is rejected, not replaced by the posted time: the same payment
  // usually arrives again with the right date, and a guessed time would store it twice.
  if (fromBody === null && RECEIVED_ON_RE.test(combined)) return null;
  const time = fromBody ?? (postedAtMs !== undefined && Number.isFinite(postedAtMs) ? postedAtMs : Date.now());
  return { amount: found.amount, payerName: found.payerName, occurredAt: time, eventType: 'UPI_SALE' };
}

/**
 * Why a notification that looked like a Paytm payment did not parse. Returns a code only (never the text),
 * so Capture health can show which step breaks.
 */
export function paytmFailureReason(f: PaytmFields): 'no_received_line' | 'bad_amount_or_payer' | 'bad_date' {
  const combined = joinPaytmFields(f);
  const hasLine = combined.split(/\r?\n/).some((line) => TITLE_RE.test(line));
  if (!hasLine) return 'no_received_line';
  if (RECEIVED_ON_RE.test(combined) && parseBodyDate(combined) === null) return 'bad_date';
  return 'bad_amount_or_payer';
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
