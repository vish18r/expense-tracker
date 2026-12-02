import * as FileSystem from 'expo-file-system/legacy';

const OCR_SPACE_ENDPOINT = 'https://api.ocr.space/parse/image';
// Public demo key published by ocr.space for free, keyless testing; rate-limited and shared.
const OCR_SPACE_DEMO_API_KEY = 'helloworld';

const AMOUNT_WITH_KEYWORD_RE =
  /(?:grand\s*total|total\s*amount|total|amount\s*paid|amount\s*due|net\s*amount|amount)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)/gi;
// A ₹/currency symbol is unreliable: OCR commonly mangles it into garbage glyphs, and on
// two-column layouts (label on the left, value on the right) the label and its number can end
// up on separate lines entirely, so a number right next to a keyword/symbol can't be assumed.
const TRAILING_NUMBER_RE = /(\d{1,6})\s*$/;
const LONG_ID_RE = /\d{7,}/; // a phone number, UTR, transaction id, etc. — never the amount itself

function toNumber(raw: string): number | null {
  const value = Number(raw.replace(/,/g, ''));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Picks the most likely total from recognized receipt text. */
export function extractAmountFromText(text: string): number | null {
  const keywordMatches = [...text.matchAll(AMOUNT_WITH_KEYWORD_RE)]
    .map((m) => toNumber(m[1]))
    .filter((n): n is number => n !== null);
  if (keywordMatches.length > 0) {
    // Totals are usually printed last on a receipt; take the last keyworded match.
    return keywordMatches[keywordMatches.length - 1];
  }

  // Fallback for corrupted-symbol / split-column layouts (e.g. UPI app confirmation screenshots):
  // the actual amount is usually repeated in several places (a badge, a breakdown, a "debited
  // from" line), while reference numbers/ids are each printed once — so pick the number that
  // recurs most often among short, line-ending digit runs.
  const counts = new Map<number, number>();
  for (const line of text.split('\n')) {
    if (LONG_ID_RE.test(line)) continue;
    const match = line.match(TRAILING_NUMBER_RE);
    const value = match ? toNumber(match[1]) : null;
    if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  if (counts.size === 0) return null;

  let best: number | null = null;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount || (count === bestCount && value > (best ?? 0))) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

const BOILERPLATE_LINE_RE =
  /\b(invoice|receipt|bill|tax|gst|gstin|cin|tel|phone|mobile|address|date|time|order|table|cashier|thank you|welcome|successful|failed|pending|completed|recharged|recharge|payment|transaction|reference|debited|credited|history|again|split|expense|share|support|contact|utr|details|plan|amount|total|fee|from|id)\b/i;
const MOSTLY_DIGITS_RE = /^[\d\s\-:/.,()+]+$/;

/** Picks the most likely merchant/store name: usually the first clean line on a printed receipt. */
export function extractMerchantFromText(text: string): string | null {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && l.length <= 40);

  for (const line of lines) {
    if (MOSTLY_DIGITS_RE.test(line)) continue;
    if (BOILERPLATE_LINE_RE.test(line)) continue;
    const letters = (line.match(/[a-zA-Z]/g) ?? []).length;
    if (letters < line.length * 0.5) continue;
    return line;
  }
  return null;
}

export type ScannedReceipt = { amount: number | null; merchant: string | null };

function guessFileTypeFromUri(uri: string): { type: string } {
  const ext = uri.split('.').pop()?.split('?')[0]?.toLowerCase();
  if (ext === 'pdf') return { type: 'application/pdf' };
  if (ext === 'png') return { type: 'image/png' };
  return { type: 'image/jpeg' };
}

/**
 * Runs OCR on a receipt file (image or PDF) via the ocr.space cloud API (works in plain Expo
 * Go, since it's just an HTTP call, no native module) and returns the detected total amount
 * and merchant, if any.
 *
 * Uses expo-file-system's uploadAsync (native multipart upload) rather than fetch + FormData:
 * React Native 0.88's FormData no longer accepts the classic {uri, name, type} file-part shape
 * and throws "Unsupported FormDataPart implementation".
 */
export async function scanReceipt(fileUri: string): Promise<ScannedReceipt> {
  const { type } = guessFileTypeFromUri(fileUri);

  const result = await FileSystem.uploadAsync(OCR_SPACE_ENDPOINT, fileUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: 'file',
    mimeType: type,
    parameters: {
      apikey: OCR_SPACE_DEMO_API_KEY,
      OCREngine: '2',
      scale: 'true',
      filetype: type === 'application/pdf' ? 'PDF' : 'AUTO',
    },
  });

  const json = JSON.parse(result.body);
  const text: string = (json?.ParsedResults ?? [])
    .map((r: { ParsedText?: string }) => r.ParsedText ?? '')
    .join('\n');

  return {
    amount: extractAmountFromText(text),
    merchant: extractMerchantFromText(text),
  };
}
