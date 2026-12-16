import * as Crypto from 'expo-crypto';
import { addNotificationCandidate, insertCollectionEntry } from './db';
import { parseNotification, type RawNotification } from './notificationParser';
import { PAYTM_BUSINESS_PACKAGE, PERSONAL_APP_PACKAGES } from './captureApps';
import {
  collectionFingerprint,
  isPaytmBusinessCandidate,
  paytmFailureReason,
  paytmFieldsOf,
  parsePaytmBusinessFromFields,
} from './paytmBusiness';
import { isCaptureDebugOn, pushCaptureDebug } from './captureDebug';
import { notifyCollectionChanged } from './collectionEvents';
import { ledgerSyncNow } from './ledgerSync';
import { markHeadlessRun, recordCapture, recordPackageSeen } from './captureHealthStore';
import { traceStep } from './captureTrace';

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
  const fields = paytmFieldsOf(raw);
  const parsed = parsePaytmBusinessFromFields(fields, Number.isFinite(posted) ? posted : undefined);
  if (!parsed) {
    // Any other wording (settlement, transfer, offer) is dropped: never counted as a sale, never guessed.
    // Only the reason code is stored, never the text.
    const reason = paytmFailureReason(fields);
    void traceStep('paytm:parseFailed', reason);
    await recordCapture('parseFailed', at, reason);
    return;
  }
  void traceStep('paytm:parsed');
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
  void traceStep(isNew ? 'paytm:saved' : 'paytm:duplicate');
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
  const pkg = String(raw.app ?? 'none');
  void traceStep('task', `pkg=${pkg}`);
  // Field names only (never values) so we can see what the listener actually sends.
  void traceStep('keys', Object.keys(raw).slice(0, 15).join(','));
  try {
    await markHeadlessRun(Date.now());
    await recordCapture('seen', at);
    if (raw.app) await recordPackageSeen(String(raw.app), at);

    if (isPaytmBusinessCandidate(raw)) {
      void traceStep('paytm:candidate');
      await recordCapture('seenPaytm', at);
      await handlePaytmBusiness(raw, at);
      void traceStep('paytm:done');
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
  } catch (e) {
    // Only the error's type is kept: its message could contain notification text.
    void traceStep('error', e instanceof Error ? e.name : 'unknown');
    throw e;
  }
}
