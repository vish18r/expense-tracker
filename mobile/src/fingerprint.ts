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
