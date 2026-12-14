import * as Crypto from 'expo-crypto';
import { addNotificationCandidate, insertCollectionEntry } from './db';
import { parseNotification, type RawNotification } from './notificationParser';
import { PAYTM_BUSINESS_PACKAGE } from './captureApps';
import { collectionFingerprint, parsePaytmBusiness } from './paytmBusiness';
import { isCaptureDebugOn, pushCaptureDebug } from './captureDebug';
import { notifyCollectionChanged } from './collectionEvents';
import { ledgerSyncNow } from './ledgerSync';

const sha256Hex = (input: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);

/** A Paytm for Business "received" payment goes to the shop's Daily collection, never to personal money. */
async function handlePaytmBusiness(raw: RawNotification): Promise<void> {
  const titles = [raw.title, raw.titleBig];
  const texts = [raw.text, raw.bigText];

  if (isCaptureDebugOn()) {
    // In memory only (see captureDebug.ts): shown on the Capture debug screen, never saved or uploaded.
    pushCaptureDebug({
      at: Date.now(),
      app: PAYTM_BUSINESS_PACKAGE,
      title: String(raw.title ?? raw.titleBig ?? ''),
      text: String(raw.text ?? raw.bigText ?? ''),
    });
  }

  const posted = Number(raw.time);
  for (const title of titles) {
    for (const text of texts) {
      const parsed = parsePaytmBusiness(title, text, Number.isFinite(posted) ? posted : undefined);
      if (!parsed) continue;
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
        notifyCollectionChanged();
        // Lightweight and best-effort: a missing network must never fail the capture (the entry stays queued).
        void ledgerSyncNow().catch(() => {});
      }
      return;
    }
  }
  // Any other wording (settlement, transfer, offer) is dropped: never counted as a sale, never guessed.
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

  if (raw.app === PAYTM_BUSINESS_PACKAGE) {
    await handlePaytmBusiness(raw);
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
