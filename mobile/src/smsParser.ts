import type { TxType } from './db';
import type { RawSms } from './sms';

export type ParsedSmsTransaction = {
  smsId: string;
  type: TxType;
  amount: number;
  merchant: string;
  date: string; // YYYY-MM-DD
  refId: string | null;
  rawBody: string;
};

const AMOUNT_RE = /(?:rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i;
const DEBIT_RE = /\b(debited|paid|spent|sent)\b/i;
const CREDIT_RE = /\b(credited|received)\b/i;
const REF_RE = /\b(?:upi ref(?:erence)?\.?|ref(?:erence)? no\.?|txn id)[:\s]*([a-z0-9]+)/i;
const MERCHANT_TO_RE = /\bto\s+([a-z0-9@.\-_ ]{3,40}?)(?:\s+on|\s+via|\.|\s*$)/i;
const MERCHANT_FROM_RE = /\bfrom\s+([a-z0-9@.\-_ ]{3,40}?)(?:\s+on|\s+via|\.|\s*$)/i;

/** Only consider SMS that look like UPI/bank payment alerts (PhonePe, GPay, bank senders). */
function looksLikePaymentSms(body: string): boolean {
  return /upi|phonepe|debited|credited/i.test(body);
}

export function parseSms(sms: RawSms): ParsedSmsTransaction | null {
  const body = sms.body ?? '';
  if (!looksLikePaymentSms(body)) return null;

  const amountMatch = body.match(AMOUNT_RE);
  if (!amountMatch) return null;
  const amount = Number(amountMatch[1].replace(/,/g, ''));
  if (!amount || Number.isNaN(amount)) return null;

  let type: TxType;
  if (DEBIT_RE.test(body)) {
    type = 'expense';
  } else if (CREDIT_RE.test(body)) {
    type = 'income';
  } else {
    return null;
  }

  const refMatch = body.match(REF_RE);
  const merchantMatch = type === 'expense' ? body.match(MERCHANT_TO_RE) : body.match(MERCHANT_FROM_RE);
  const merchant = merchantMatch ? merchantMatch[1].trim() : sms.address;

  const date = new Date(sms.date);
  const iso = date.toISOString().slice(0, 10);

  return {
    smsId: sms._id,
    type,
    amount,
    merchant,
    date: iso,
    refId: refMatch ? refMatch[1] : null,
    rawBody: body,
  };
}
