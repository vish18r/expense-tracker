import { toISODate } from '../format';

export type DaySection<T> = { title: string; date: string; data: T[] };

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-10-27" -> "27 Oct 2026" */
export function formatDayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${MONTH_SHORT[m - 1]} ${y}`;
}

/** Label for a YYYY-MM-DD date relative to `now`: "Today", "Yesterday", or the formatted date. */
export function dayLabel(isoDate: string, now: Date = new Date()): string {
  const today = toISODate(now);
  const yesterday = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  if (isoDate === today) return 'Today';
  if (isoDate === yesterday) return 'Yesterday';
  return formatDayLabel(isoDate);
}

/** Groups items (already sorted newest-first) into per-day sections, preserving order. */
export function groupByDay<T extends { date: string }>(items: T[], now: Date = new Date()): DaySection<T>[] {
  const sections: DaySection<T>[] = [];
  for (const item of items) {
    const last = sections[sections.length - 1];
    if (last && last.date === item.date) {
      last.data.push(item);
    } else {
      sections.push({ title: dayLabel(item.date, now), date: item.date, data: [item] });
    }
  }
  return sections;
}
