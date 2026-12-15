import * as Crypto from 'expo-crypto';
import { addNotificationCandidate, insertCollectionEntry } from './db';
import { parseNotification, type RawNotification } from './notificationParser';
import { PAYTM_BUSINESS_PACKAGE, PERSONAL_APP_PACKAGES } from './captureApps';
import { collectionFingerprint, parseBodyDate, parsePaytmBusiness, parsePaytmBusinessFromFields } from './paytmBusiness';
import { isCaptureDebugOn, pushCaptureDebug } from './captureDebug';
import { notifyCollectionChanged } from './collectionEvents';
import { ledgerSyncNow } from './ledgerSync';
import { markHeadlessRun, recordCapture, recordPackageSeen } from './captureHealthStore';

const sha256Hex = (input: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);

/** A Paytm for Business "received" payment goes to the shop's Daily collection, never to personal money. */
async function handlePaytmBusiness(raw: RawNotification, at: number): Promise<void> {
  if (isCaptureDebugOn()) {
    // In memory only (see captureDebug.ts): shown on the Capture debug screen, never saved or uploaded.
    pushCaptureDebug({
      at,
      app: PAYTM_BUSINESS_PACKAGE,
      title: String(raw.title ?? ''),
      text: String(raw.text ?? ''),
      titleBig: raw.titleBig ? String(raw.titleBig) : undefined,
      bigText: raw.bigText ? String(raw.bigText) : undefined,
      subText: raw.subText ? String(raw.subText) : undefined,
    });
  }

  const posted = Number(raw.time);
  const parsed = parsePaytmBusinessFromFields(
    { title: raw.title, titleBig: raw.titleBig, text: raw.text, bigText: raw.bigText, subText: raw.subText },
    Number.isFinite(posted) ? posted : undefined,
  );
  if (!parsed) {
    // Any other wording (settlement, transfer, offer) is dropped: never counted as a sale, never guessed.
    await recordCapture('parseFailed', at);
    return;
  }
  await recordCapture('parsedOk', at);

  const fingerprint = await collectionFingerprint(
    sha256Hex,
    PAYTM_BUSINESS_PACKAGE,
    parsed.amount,
    parsed.payerName,
    parsed.occurredAt,
  );
  const isNew = await insertCollectionEntry({
    fingerprint,
    source: 'paytm_business',
    eventType: parsed.eventType,
    payerName: parsed.payerName,
    amount: parsed.amount,
    occurredAt: parsed.occurredAt,
  });
  if (isNew) {
    await recordCapture('saved', at);
    notifyCollectionChanged();
    // Lightweight and best-effort: a missing network must never fail the capture (the entry stays queued).
    void ledgerSyncNow().catch(() => {});
  } else {
    await recordCapture('duplicate', at);
  }
}

/**
 * Paytm for Business wording from any app that is not a personal payment app. Requires the "Received on" date
 * so an ordinary "received from" message is never taken for a shop sale.
 */
function looksLikePaytmBusiness(raw: RawNotification): boolean {
  if (PERSONAL_APP_PACKAGES.includes(String(raw.app ?? ''))) return false;
  const fields = { title: raw.title, titleBig: raw.titleBig, text: raw.text, bigText: raw.bigText, subText: (raw as RawNotification & { subText?: string }).subText };
  if (!parsePaytmBusinessFromFields(fields)) return false;
  return [raw.text, raw.bigText, (raw as RawNotification & { subText?: string }).subText].some((b) => parseBodyDate(String(b ?? '')) !== null);
}

/**
 * Entry point for react-native-android-notification-listener's headless JS task.
 * Runs even while the app is closed/backgrounded, so it must not depend on React UI.
 */
export default async function notificationHeadlessTask({ notification }: { notification?: string }) {
  if (!notification) return;
  let raw: RawNotification;
  try {
    raw = JSON.parse(notification);
  } catch {
    return;
  }

  const posted = Number(raw.time);
  const at = Number.isFinite(posted) ? posted : Date.now();
  await markHeadlessRun(Date.now());
  await recordCapture('seen', at);
  if (raw.app) await recordPackageSeen(String(raw.app), at);

  if (raw.app === PAYTM_BUSINESS_PACKAGE || looksLikePaytmBusiness(raw)) {
    await recordCapture('seenPaytm', at);
    await handlePaytmBusiness(raw, at);
    return;
  }

  const parsed = parseNotification(raw);
  if (!parsed) return;
  await addNotificationCandidate({
    type: parsed.type,
    amount: parsed.amount,
    merchant: parsed.merchant,
    date: parsed.date,
    rawText: parsed.rawText,
  });
}
