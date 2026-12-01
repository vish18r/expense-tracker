import TextRecognition from '@react-native-ml-kit/text-recognition';

const AMOUNT_WITH_KEYWORD_RE =
  /(?:grand\s*total|total\s*amount|total|amount\s*paid|amount\s*due|net\s*amount|amount)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)/gi;
const ANY_MONEY_RE = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)|\b(\d{2,6}\.\d{2})\b/gi;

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

  const anyMatches = [...text.matchAll(ANY_MONEY_RE)]
    .map((m) => toNumber(m[1] ?? m[2]))
    .filter((n): n is number => n !== null);
  if (anyMatches.length === 0) return null;

  // Fall back to the largest number on the receipt (usually the total, not a line item).
  return Math.max(...anyMatches);
}

/** Runs on-device OCR on a receipt photo and returns the detected total amount, if any. */
export async function scanReceiptForAmount(imageUri: string): Promise<number | null> {
  const result = await TextRecognition.recognize(imageUri);
  return extractAmountFromText(result.text);
}
