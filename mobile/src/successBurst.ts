import {useSyncExternalStore} from 'react';

/** Result shown by the reusable success overlay after a transaction is saved. */
export type SuccessBurstInfo = {title: string; amount?: string; detail?: string; accent: 'income' | 'expense' | 'primary'; onDone?: () => void};

let current: SuccessBurstInfo | undefined;
const listeners = new Set<() => void>();

function publish(next?: SuccessBurstInfo) {
  current = next;
  listeners.forEach((fn) => fn());
}

export function showSuccessBurst(info: SuccessBurstInfo) {
  publish(info);
}

export function closeSuccessBurst() {
  publish(undefined);
}

export function useSuccessBurst() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => current,
    () => current,
  );
}
