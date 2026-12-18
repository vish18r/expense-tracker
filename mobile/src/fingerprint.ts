import * as Crypto from 'expo-crypto';

/**
 * Computes the SHA-256 fingerprint of an SMS, hex-encoded: sender + "|" + exact body + "|" +
 * received time in epoch milliseconds. The same input always produces the same output. Mirrors
 * the backend's FingerprintUtil exactly, so the same SMS fingerprints identically on-device and
 * server-side.
 */
export async function computeSmsFingerprint(
  sender: string,
  body: string,
  receivedAtEpochMillis: number,
): Promise<string> {
  const input = `${sender}|${body}|${receivedAtEpochMillis}`;
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}

/**
 * Fingerprint of a captured payment from its parsed fields only (type, amount, payee, date). Raw
 * notification text is never stored, so this is what identifies a candidate and stops re-queuing it.
 */
export async function computeCandidateFingerprint(
  type: string,
  amount: number,
  merchant: string,
  date: string,
): Promise<string> {
  const input = `candidate|${type}|${amount.toFixed(2)}|${merchant.trim().toLowerCase()}|${date}`;
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}
