// Pure menu logic (no React Native imports) so it can be unit-tested with node:test.

export type Role = 'SUPER_ADMIN' | 'STAFF' | 'USER';
export type MenuKey = 'home' | 'dashboard' | 'categories' | 'import-sms' | 'profile' | 'settings' | 'admin' | 'daily-collection';

export type MenuItem = {
  key: MenuKey;
  label: string;
  icon: string; // an Ionicons glyph name
  href: string;
  separatorAbove?: boolean;
};

/** The /admin hub exists, so the Admin item is shown (to SUPER_ADMIN only). */
export const ADMIN_ROUTE_AVAILABLE = true;

export const MENU_ITEMS: MenuItem[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', href: '/home' },
  { key: 'dashboard', label: 'Dashboard', icon: 'stats-chart-outline', href: '/dashboard' },
  { key: 'categories', label: 'Categories', icon: 'pricetags-outline', href: '/categories' },
  { key: 'import-sms', label: 'Import from message', icon: 'chatbubble-ellipses-outline', href: '/import-sms' },
  { key: 'profile', label: 'Profile', icon: 'person-outline', href: '/profile' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline', href: '/settings' },
  { key: 'admin', label: 'Admin', icon: 'shield-checkmark-outline', href: '/admin' },
  { key: 'daily-collection', label: 'Daily collection', icon: 'storefront-outline', href: '/daily-collection', separatorAbove: true },
];

const STAFF_KEYS: MenuKey[] = ['home', 'profile', 'daily-collection'];

export function normalizeRole(raw: unknown): Role | undefined {
  if (typeof raw !== 'string') return undefined;
  const r = raw.trim().toUpperCase();
  return r === 'SUPER_ADMIN' || r === 'STAFF' || r === 'USER' ? r : undefined;
}

export function roleLabel(role: Role | undefined): string {
  if (role === 'SUPER_ADMIN') return 'Admin';
  if (role === 'STAFF') return 'Staff';
  return 'Member';
}

/** Items the signed-in role may see, in menu order. Unknown/absent role (old server) sees everything except Admin. */
export function visibleMenuItems(role: unknown, opts: { adminAvailable?: boolean } = {}): MenuItem[] {
  const r = normalizeRole(role);
  const adminAvailable = opts.adminAvailable ?? ADMIN_ROUTE_AVAILABLE;
  return MENU_ITEMS.filter((item) => {
    if (item.key === 'admin') return r === 'SUPER_ADMIN' && adminAvailable;
    if (r === 'STAFF') return STAFF_KEYS.includes(item.key);
    return true;
  });
}

/** Whether a role may open a route (used by the on-screen guards, so a hidden screen cannot be opened by a link). */
export function canOpenRoute(role: unknown, href: string): boolean {
  const r = normalizeRole(role);
  if (r !== 'STAFF') return true;
  return MENU_ITEMS.some((i) => i.href === href && STAFF_KEYS.includes(i.key));
}

/** '/(tabs)/dashboard/' and '/dashboard' are the same screen. */
export function normalizePath(pathname: string | null | undefined): string {
  if (!pathname) return '';
  const cleaned = pathname.split('?')[0].replace(/\/\([^/]+\)/g, '').replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

export function isActiveItem(pathname: string | null | undefined, href: string): boolean {
  const p = normalizePath(pathname);
  return p === href || (href === '/home' && p === '/');
}

/** Badge text for the Daily collection item: hidden at zero. */
export function badgeText(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 99 ? '99+' : String(Math.floor(count));
}
