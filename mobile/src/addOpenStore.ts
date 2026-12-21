// Whether the Add screen is open. The tab bar's "+" rotates while it is.
import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

export function setAddOpen(value: boolean): void {
  if (open === value) return;
  open = value;
  listeners.forEach((l) => l());
}

export function useAddOpen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => open,
    () => open,
  );
}
