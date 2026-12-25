import {useSyncExternalStore} from 'react';

/** The logout confirmation shown in the app's own sheet instead of the system alert. */
let pending: (() => void) | undefined;
const listeners = new Set<() => void>();

function publish(next?: () => void) {
  pending = next;
  listeners.forEach((fn) => fn());
}

/** Opens the confirmation. `onConfirm` runs only when the user taps Log out. */
export function askLogout(onConfirm: () => void) {
  publish(onConfirm);
}

export function closeLogoutPrompt() {
  publish(undefined);
}

/** Runs the pending logout (if any) and closes the sheet. */
export function confirmPendingLogout() {
  const run = pending;
  publish(undefined);
  run?.();
}

export function useLogoutPrompt() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => pending,
    () => pending,
  );
}
