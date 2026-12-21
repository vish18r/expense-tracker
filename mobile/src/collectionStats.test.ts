import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  breakdown, shopQuestion, bestDay,
  dayCsv,
  dayRange,
  formatTimeIST,
  hourlyTotals,
  istDateKey,
  istMonthKey,
  monthRange,
  salesTotal,
  shiftDay,
  summarizeDay,
  type CollectionRow,
} from './collectionStats';

const at = (iso: string) => Date.parse(iso);
let n = 0;
const row = (iso: string, amount: number, eventType = 'UPI_SALE', payerName = 'ASHA'): CollectionRow => ({
  id: ++n,
  eventType,
  payerName,
  amount,
  occurredAt: at(iso),
});

test('the day rolls over at midnight in Asia/Kolkata, not UTC', () => {
  assert.equal(istDateKey(at('2026-12-13T18:29:59Z')), '2026-12-13'); // 23:59:59 IST
  assert.equal(istDateKey(at('2026-12-13T18:30:00Z')), '2026-12-14'); // 00:00:00 IST
  assert.equal(istDateKey(at('2026-12-13T00:00:00Z')), '2026-12-13'); // 05:30 IST
});

test('day range is [IST midnight, next IST midnight)', () => {
  const { start, end } = dayRange('2026-12-14');
  assert.equal(new Date(start).toISOString(), '2026-12-13T18:30:00.000Z');
  assert.equal(end - start, 86_400_000);
});

test('month boundaries follow IST, including year end', () => {
  assert.equal(istMonthKey(at('2026-12-31T18:29:59Z')), '2026-12');
  assert.equal(istMonthKey(at('2026-12-31T18:30:00Z')), '2027-01');
  const { start, end } = monthRange('2026-12');
  assert.equal(new Date(start).toISOString(), '2026-11-30T18:30:00.000Z');
  assert.equal(new Date(end).toISOString(), '2026-12-31T18:30:00.000Z');
});

test('shiftDay crosses month, year and leap-day boundaries', () => {
  assert.equal(shiftDay('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31');
  assert.equal(shiftDay('2028-03-01', -1), '2028-02-29');
  assert.equal(shiftDay('2026-12-13', 1), '2026-12-14');
});

test('a payment just before and just after IST midnight lands on different days', () => {
  const rows = [row('2026-12-13T18:29:59Z', 100), row('2026-12-13T18:30:00Z', 40)];
  const d13 = dayRange('2026-12-13');
  const d14 = dayRange('2026-12-14');
  const in13 = rows.filter((r) => r.occurredAt >= d13.start && r.occurredAt < d13.end);
  const in14 = rows.filter((r) => r.occurredAt >= d14.start && r.occurredAt < d14.end);
  assert.equal(salesTotal(in13), 100);
  assert.equal(salesTotal(in14), 40);
});

test('sales total, count and average ignore settlements and refunds', () => {
  const rows = [
    row('2026-12-13T05:00:00Z', 100),
    row('2026-12-13T06:00:00Z', 50, 'CASH_SALE'),
    row('2026-12-13T07:00:00Z', 9000, 'SETTLEMENT'),
    row('2026-12-13T08:00:00Z', 30, 'REFUND'),
  ];
  const s = summarizeDay(rows);
  assert.equal(s.total, 150);
  assert.equal(s.count, 2);
  assert.equal(s.average, 75);
  assert.deepEqual(summarizeDay([]), { total: 0, count: 0, average: 0 });
});

test('hourly totals use IST hours', () => {
  const rows = [row('2026-12-13T08:39:00Z', 20), row('2026-12-13T08:45:00Z', 5)]; // 14:09 and 14:15 IST
  const h = hourlyTotals(rows);
  assert.equal(h[14], 25);
  assert.equal(h.reduce((a, b) => a + b, 0), 25);
});

test('best day picks the highest sales day', () => {
  const rows = [row('2026-12-10T05:00:00Z', 10), row('2026-12-11T05:00:00Z', 70), row('2026-12-11T06:00:00Z', 5), row('2026-12-12T05:00:00Z', 40)];
  assert.deepEqual(bestDay(rows), { key: '2026-12-11', total: 75 });
  assert.equal(bestDay([]), null);
});

test('formats times like 2:09 PM and 12:05 AM', () => {
  assert.equal(formatTimeIST(at('2026-12-13T08:39:00Z')), '2:09 PM');
  assert.equal(formatTimeIST(at('2026-12-13T18:35:00Z')), '12:05 AM');
  assert.equal(formatTimeIST(at('2026-12-13T06:30:00Z')), '12:00 PM');
});

test('csv contains only parsed fields and quotes tricky names', () => {
  const csv = dayCsv('2026-12-13', [row('2026-12-13T08:39:00Z', 20, 'UPI_SALE', 'RAVI, "Jr"')]);
  assert.equal(csv.split('\n')[0], 'date,time,payer,amount,type');
  assert.equal(csv.split('\n')[1], '2026-12-13,2:09 PM,"RAVI, ""Jr""",20.00,UPI_SALE');
});

test('same minute sales reconcile by source at IST midnight',()=>{
  const sales=Array.from({length:50},(_,i)=>({...row('2026-01-01T18:29:00Z',100.01),source:i%2?'CASH':'PHONEPE'}));
  const groups=breakdown(sales);
  assert.equal(groups.get('CASH')?.count,25);
  assert.equal([...groups.values()].reduce((n,g)=>n+g.paise,0)/100,salesTotal(sales));
  assert.equal(istDateKey(sales[0].occurredAt),'2026-01-01');
  assert.equal(istDateKey(sales[0].occurredAt+120000),'2026-01-02');
});

test('personal AI prompts never select the shop query',()=>{
  for(const q of ['available balance','my cash today','my personal income','budget','expenses today'])
    assert.equal(shopQuestion(q),null);
  assert.equal(shopQuestion("today's collection"),'total');
  assert.equal(shopQuestion('Cash today?'),'cash');
});
