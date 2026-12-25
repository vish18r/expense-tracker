import { findSmsTransactionByFingerprint, saveSmsTransaction } from './db';
import { computeSmsFingerprint } from './fingerprint';
import { listSmsInRange, type RawSms } from './sms';
import { parseSms } from './smsParser';
import { categoryForText } from './quickEntry';

const IST_OFFSET_MILLIS = 5.5 * 60 * 60 * 1000;
const DAY_MILLIS = 24 * 60 * 60 * 1000;

/**
 * Returns the UTC epoch milliseconds corresponding to 00:00:00 today in Asia/Kolkata, regardless
 * of the device's own timezone setting.
 */
export function startOfTodayIST(nowEpochMillis: number = Date.now()): number {
  const shifted = nowEpochMillis + IST_OFFSET_MILLIS;
  const shiftedMidnight = Math.floor(shifted / DAY_MILLIS) * DAY_MILLIS;
  return shiftedMidnight - IST_OFFSET_MILLIS;
}

export type ScanTodaySummary = {
  scanned: number;
  added: number;
  skippedAlreadySaved: number;
  notATransaction: number;
};

/** Formats the scan result exactly as shown to the user after a "Scan today" run. */
export function formatScanSummary(summary: ScanTodaySummary): string {
  let message =
    `Scanned ${summary.scanned} messages from today. ` +
    `Added ${summary.added}. ` +
    `Skipped ${summary.skippedAlreadySaved} already saved.`;
  if (summary.notATransaction > 0) {
    message += ` ${summary.notATransaction} not a transaction.`;
  }
  return message;
}

/**
 * Scans every SMS received today (00:00:00 Asia/Kolkata to now), saving each new payment alert
 * as a transaction and skipping any that's already saved (matched by exact SMS fingerprint AND
 * received time). Never updates or deletes an existing row -- a scan can only add new ones, and
 * running it twice in a row adds nothing the second time.
 */
export async function scanTodaySms(): Promise<ScanTodaySummary> {
  const now = Date.now();
  const minDate = startOfTodayIST(now);

  const smsList: RawSms[] = await listSmsInRange(minDate, now);

  let added = 0;
  let skippedAlreadySaved = 0;
  let notATransaction = 0;

  for (const sms of smsList) {
    const parsed = parseSms(sms);
    if (!parsed) {
      notATransaction++;
      continue;
    }

    const fingerprint = await computeSmsFingerprint(sms.address, sms.body ?? '', sms.date);
    const alreadySaved = await findSmsTransactionByFingerprint(fingerprint, sms.date);
    if (alreadySaved) {
      skippedAlreadySaved++;
      continue;
    }

    await saveSmsTransaction({
      type: parsed.type,
      amount: parsed.amount,
      category: categoryForText(parsed.merchant),
      note: parsed.merchant,
      payment: 'UPI',
      date: parsed.date,
      smsFingerprint: fingerprint,
      smsReceivedAt: sms.date,
      smsSender: sms.address,
    });
    added++;
  }

  return { scanned: smsList.length, added, skippedAlreadySaved, notATransaction };
}
