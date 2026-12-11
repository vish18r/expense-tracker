import type { TxType } from './db';

export type RawNotification = {
  time: string;
  app: string;
  title: string;
  titleBig?: string;
  text: string;
  bigText?: string;
};

export type ParsedNotificationTransaction = {
  type: TxType;
  amount: number;
  merchant: string;
  date: string; // YYYY-MM-DD
  rawText: string;
};

/** Apps we treat as payment sources: PhonePe plus common bank/UPI apps. */
const PAYMENT_APP_PACKAGES = [
  'com.phonepe.app',
  'com.google.android.apps.nbu.paisa.user', // Google Pay
  'net.one97.paytm', // Paytm
  'in.org.npci.upiapp', // BHIM
  'com.dreamplug.androidapp', // CRED
  'com.snapwork.hdfc', // HDFC Bank
  'com.csam.icici.bank.imobile', // ICICI iMobile
  'com.sbi.lotusintouch', // SBI YONO
  'com.axis.mobile', // Axis Mobile
  'com.mobikwik_new', // MobiKwik
];

/** Messaging apps: bank SMS is handled by the SMS import, so don't double-capture it here. */
const IGNORED_APP_PACKAGES = [
  'com.google.android.apps.messaging',
  'com.android.mms',
  'com.samsung.android.messaging',
  'com.whatsapp',
];

/** Any other app is accepted only when the text clearly looks like a UPI/bank debit or credit alert. */
const BANK_ALERT_RE = /\b(upi|a\/c|acct|account|debited|credited)\b/i;

const AMOUNT_RE = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i;
const DEBIT_RE = /\b(debited|paid|sent|payment (?:of|successful))\b/i;
const CREDIT_RE = /\b(credited|received)\b/i;
const MERCHANT_TO_RE = /\bto\s+([a-z0-9@.\-_ ]{3,40}?)(?:\s+on|\s+via|\.|\s*$)/i;
const MERCHANT_FROM_RE = /\bfrom\s+([a-z0-9@.\-_ ]{3,40}?)(?:\s+on|\s+via|\.|\s*$)/i;

export function isPaymentNotification(app: string): boolean {
  return PAYMENT_APP_PACKAGES.includes(app);
}

function isIgnoredApp(app: string): boolean {
  return IGNORED_APP_PACKAGES.includes(app);
}

export function parseNotification(n: RawNotification): ParsedNotificationTransaction | null {
  if (isIgnoredApp(n.app)) return null;

  const combined = `${n.title ?? ''} ${n.titleBig ?? ''} ${n.text ?? ''} ${n.bigText ?? ''}`;
  if (!isPaymentNotification(n.app) && !BANK_ALERT_RE.test(combined)) return null;
  const amountMatch = combined.match(AMOUNT_RE);
  if (!amountMatch) return null;
  const amount = Number(amountMatch[1].replace(/,/g, ''));
  if (!amount || Number.isNaN(amount)) return null;

  let type: TxType;
  if (DEBIT_RE.test(combined)) {
    type = 'expense';
  } else if (CREDIT_RE.test(combined)) {
    type = 'income';
  } else {
    return null;
  }

  const merchantMatch = type === 'expense' ? combined.match(MERCHANT_TO_RE) : combined.match(MERCHANT_FROM_RE);
  const merchant = merchantMatch ? merchantMatch[1].trim() : n.title || 'Unknown';

  const parsedTime = Number(n.time);
  const date = new Date(Number.isFinite(parsedTime) ? parsedTime : Date.now()).toISOString().slice(0, 10);

  return { type, amount, merchant, date, rawText: combined.trim() };
}
