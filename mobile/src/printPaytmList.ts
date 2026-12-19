import * as Print from 'expo-print';
import { formatMoney } from './format';
import { lightPalette as colors } from './theme';
import { dayLabel, formatDateIST, formatTimeIST, isSale, type CollectionRow } from './collectionStats';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Printable page of the Paytm for Business payments for one day: time, date, payer, amount, and the total. */
export function buildPaytmListHtml(dayKey: string, rows: CollectionRow[]): string {
  const paytm = rows
    .filter((r) => r.source === 'paytm_business')
    .sort((a, b) => a.occurredAt - b.occurredAt);
  const total = paytm.filter(isSale).reduce((sum, r) => sum + r.amount, 0);
  const lines = paytm
    .map(
      (r) => `<tr>
        <td>${esc(formatTimeIST(r.occurredAt))}</td>
        <td>${esc(formatDateIST(r.occurredAt))}</td>
        <td>${esc(r.payerName)}</td>
        <td class="amt">${esc(formatMoney(r.amount))}</td>
      </tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
<style>
  body { font-family: sans-serif; padding: 16px; color: ${colors.textPrimary}; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .sub { color: ${colors.textSecondary}; font-size: 12px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border-bottom: 1px solid ${colors.border}; padding: 6px 4px; text-align: left; }
  th { background: ${colors.card}; }
  .amt { text-align: right; }
  .total { font-weight: bold; text-align: right; margin-top: 12px; font-size: 14px; }
</style></head><body>
<h1>Paytm for Business payments</h1>
<div class="sub">${esc(dayLabel(dayKey))} · ${paytm.length} ${paytm.length === 1 ? 'payment' : 'payments'}</div>
<table>
  <thead><tr><th>Time</th><th>Date</th><th>From</th><th class="amt">Amount</th></tr></thead>
  <tbody>${lines || '<tr><td colspan="4">No Paytm for Business payments on this day.</td></tr>'}</tbody>
</table>
<div class="total">Total: ${esc(formatMoney(total))}</div>
</body></html>`;
}

export async function printPaytmList(dayKey: string, rows: CollectionRow[]): Promise<void> {
  await Print.printAsync({ html: buildPaytmListHtml(dayKey, rows) });
}
