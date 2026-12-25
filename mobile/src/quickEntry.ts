import { toISODate, todayISO } from './format';

export type TxType = 'expense' | 'income';

export type QuickEntryResult =
  | {
      ok: true;
      amount: number;
      category: string;
      payment: string;
      date: string;
      note: string;
      type: TxType;
    }
  | { ok: false; error: string };

const AMOUNT_RE = /(\d+(?:\.\d{1,2})?)/;
const PAYMENT_RE = /\b(cash|upi|card|bank)\b/i;
const INCOME_RE = /\b(salary|received|got|credit|income)\b/i;
const YESTERDAY_RE = /\byesterday\b/i;
const RS_RE = /\brs\.?\b/i;

/** Keyword -> category, checked in order; first match wins. Mirrors the backend's quick-entry parser. */
/** The category a piece of text points to (merchant, note or typed entry); 'Other' when nothing matches. */
export function categoryForText(text: string): string {
  for (const [re, cat] of CATEGORY_KEYWORDS) {
    if (re.test(text)) return cat;
  }
  return 'Other';
}

const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/\b(water bill)\b/i, 'Water bill'],
  [/\b(gas bill|lpg|indane|hp gas|bharat gas)\b/i, 'Gas bill'],
  [/\b(electricity|bescom|msedcl|power bill|electric)\b/i, 'Electricity'],
  [/\b(recharge|prepaid|postpaid|jio|airtel|vodafone)\b/i, 'Mobile recharge'],
  [/\b(internet|wifi|wi-fi|broadband|fiber|fibre)\b/i, 'Internet'],
  [/\b(rent|landlord)\b/i, 'Rent'],
  [/\b(insurance|premium|policy)\b/i, 'Insurance'],
  [/\b(emi|loan)\b/i, 'Loan EMI'],
  [/\b(irctc|train|railway|rail)\b/i, 'Train'],
  [/\b(flight|flights|indigo|airline|air india|spicejet|vistara)\b/i, 'Flights'],
  [/\b(hotel|oyo|resort|booking\.com)\b/i, 'Hotel'],
  [/\b(fuel|petrol|diesel|indian oil|bharat petroleum|hpcl|bpcl|iocl)\b/i, 'Fuel'],
  [/\b(uber|ola|rapido|taxi|cab|bus|metro|public transport)\b/i, 'Public transport'],
  [/\b(snack|snacks|chips|samosa|namkeen|biscuit)\b/i, 'Snacks'],
  [/\b(tea|chai|coffee|cafe)\b/i, 'Tea & coffee'],
  [/\b(lunch|dinner|breakfast|restaurant|pizza|burger|biryani|food|swiggy|zomato|dhaba)\b/i, 'Restaurant'],
  [/\b(drink|drinks|juice|cold drink|soda|beer|wine)\b/i, 'Drinks'],
  [/\b(grocery|groceries|kirana|supermarket|bigbasket|blinkit|zepto|instamart|dmart)\b/i, 'Groceries'],
  [/\b(vegetable|vegetables|sabzi|fruit|fruits)\b/i, 'Vegetables'],
  [/\b(milk|dairy|paneer|curd|amul)\b/i, 'Dairy'],
  [/\b(clothes|clothing|myntra|ajio|fashion|shirt|jeans)\b/i, 'Clothing'],
  [/\b(shoe|shoes|footwear|bata)\b/i, 'Footwear'],
  [/\b(salon|haircut|parlour|parlor)\b/i, 'Salon'],
  [/\b(medicine|medicines|pharmacy|medical|medplus|apollo|chemist)\b/i, 'Medicine'],
  [/\b(doctor|hospital|clinic|consultation|diagnostic|lab test)\b/i, 'Doctor'],
  [/\b(gym|fitness)\b/i, 'Gym'],
  [/\b(movie|movies|cinema|bookmyshow|pvr|inox)\b/i, 'Movies'],
  [/\b(netflix|spotify|prime|hotstar|subscription|youtube premium)\b/i, 'Subscriptions'],
  [/\b(game|games|playstore|steam)\b/i, 'Games'],
  [/\b(book|books|bookstore)\b/i, 'Books'],
  [/\b(school|college fees|fees|tuition)\b/i, 'School fees'],
  [/\b(donation|charity|temple)\b/i, 'Donations'],
  [/\b(bank charge|bank charges|service charge)\b/i, 'Bank charges'],
];

function yesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toISODate(d);
}

function normalizePayment(rawMatch: string | undefined): string {
  if (!rawMatch) return 'UPI';
  const lower = rawMatch.toLowerCase();
  if (lower === 'upi') return 'UPI';
  return lower[0].toUpperCase() + lower.slice(1);
}

/**
 * Parses a short free-text phrase (e.g. "lunch 250 cash") into transaction fields, for the
 * offline/not-logged-in fallback path of the home screen's quick-entry bar. Mirrors the
 * backend's POST /api/transactions/quick parsing rules so results are consistent either way.
 */
export function parseQuickEntry(rawText: string): QuickEntryResult {
  const text = rawText.trim();
  if (!text) {
    return { ok: false, error: "Type something like 'lunch 250 cash'." };
  }

  const amountMatch = text.match(AMOUNT_RE);
  if (!amountMatch) {
    return { ok: false, error: "I couldn't find an amount. Try 'lunch 250'." };
  }
  const amount = Number(amountMatch[1]);

  const type: TxType = INCOME_RE.test(text) ? 'income' : 'expense';
  const payment = normalizePayment(text.match(PAYMENT_RE)?.[1]);
  const date = YESTERDAY_RE.test(text) ? yesterdayISO() : todayISO();

  const category = categoryForText(text);

  const note = text
    .replace(AMOUNT_RE, '')
    .replace(PAYMENT_RE, '')
    .replace(YESTERDAY_RE, '')
    .replace(RS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { ok: true, amount, category, payment, date, note: note || text, type };
}
