// Pure menu logic (no React Native imports) so it can be unit-tested with node:test.

export type Role = 'SUPER_ADMIN' | 'STAFF' | 'USER';
export type MenuKey = 'daily-income' | 'search' | 'home' | 'dashboard' | 'categories' | 'import-sms' | 'profile' | 'settings' | 'admin' | 'daily-collection';

export type MenuItem = {
  key: MenuKey;
  label: string;
  icon: string; // an Ionicons glyph name
  href: string;
  separatorAbove?: boolean;
};

export const MENU_ITEMS: MenuItem[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', href: '/home' },
  { key: 'dashboard', label: 'Dashboard', icon: 'stats-chart-outline', href: '/dashboard' },
  { key: 'categories', label: 'Categories', icon: 'pricetags-outline', href: '/categories' },
  { key: 'import-sms', label: 'Messages', icon: 'chatbubble-ellipses-outline', href: '/import-sms' },
  { key: 'profile', label: 'Profile', icon: 'person-outline', href: '/profile' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline', href: '/settings' },
  { key: 'daily-collection', label: 'Daily collection', icon: 'storefront-outline', href: '/daily-collection', separatorAbove: true },
  { key: 'daily-income', label: 'Daily income', icon: 'wallet-outline', href: '/daily-income' },
];

export const drawerActions:MenuItem[] = [
  { key: 'search', label: 'Search', icon: 'search-outline', href: '/search' },
  { key: 'admin', label: 'Admin', icon: 'shield-checkmark-outline', href: '/admin-daily' },
];

const STAFF_KEYS: MenuKey[] = ['home', 'profile', 'daily-collection', 'daily-income'];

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

/** The drawer header handles Search and the owner-only admin shortcut separately. */
export function visibleMenuItems(role: unknown): MenuItem[] {
  const r = normalizeRole(role);
  return MENU_ITEMS.filter((item) => {
    return r !== 'STAFF' || STAFF_KEYS.includes(item.key);
  });
}

/** Whether a role may open a route (used by the on-screen guards, so a hidden screen cannot be opened by a link). */
export function canOpenRoute(role: unknown, href: string): boolean {
  const r = normalizeRole(role);
  if (href.startsWith('/admin')) return r === 'SUPER_ADMIN';
  if (href === '/search' || href === '/daily-collection-all') return true;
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
