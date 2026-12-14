import { ReactNode, useEffect } from 'react';
import { router, usePathname } from 'expo-router';
import { canOpenRoute, normalizePath } from '../menuItems';
import { useRole } from '../useRole';

/** Server-trusted role check on the screen itself: a STAFF user who opens a hidden screen by link is sent Home. */
export default function RoleGuard({ children }: { children: ReactNode }) {
  const role = useRole();
  const path = normalizePath(usePathname());
  const allowed = canOpenRoute(role, path);

  useEffect(() => {
    if (!allowed) router.replace('/home');
  }, [allowed]);

  return allowed ? <>{children}</> : null;
}
