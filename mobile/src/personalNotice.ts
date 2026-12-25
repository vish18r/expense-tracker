import {useSyncExternalStore} from 'react';

/** A single message shown in the app's own sheet instead of the system alert. */
export type PersonalNotice = {title: string; body?: string; onClose?: () => void};

let current: PersonalNotice | undefined;
const listeners = new Set<() => void>();

function publish(next?: PersonalNotice) {
  current = next;
  listeners.forEach((fn) => fn());
}

export function showPersonalNotice(title: string, body?: string, onClose?: () => void) {
  publish({title, body, onClose});
}

export function closePersonalNotice() {
  const done = current?.onClose;
  publish(undefined);
  done?.();
}

export function usePersonalNotice() {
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
