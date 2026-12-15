/**
 * In-memory copy of the icons the user picked, keyed by category name. Kept apart from db.ts so the
 * icon components can read it without a database query. db.ts refreshes it whenever categories change.
 */
const picked = new Map<string, string>();

export function setPickedCategoryIcons(rows: { name: string; icon: string | null }[]): void {
  picked.clear();
  for (const r of rows) {
    if (r.icon) picked.set(r.name, r.icon);
  }
}

export function getPickedCategoryIcon(name: string): string | null {
  return picked.get(name) ?? null;
}
