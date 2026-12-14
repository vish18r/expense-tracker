import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openSideMenu(): void {
  if (!open) {
    open = true;
    emit();
  }
}

export function closeSideMenu(): void {
  if (open) {
    open = false;
    emit();
  }
}

export function useSideMenuOpen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => open,
    () => false,
  );
}
