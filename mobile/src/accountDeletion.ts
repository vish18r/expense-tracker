// Pure logic for the "Delete account" flow. No Expo imports here so it can be unit-tested with node:test;
// the real implementations are wired in accountWipe.ts.

export const CONFIRM_WORD = 'DELETE';

/** The button is enabled only with a non-empty password and the exact, case-sensitive word DELETE. */
export function canDeleteAccount(password: string, typed: string): boolean {
  return password.length > 0 && typed === CONFIRM_WORD;
}

export const OFFLINE_MESSAGE = 'Connect to the internet to delete your account.';

export type DeleteOutcome =
  | { kind: 'ok' }
  | { kind: 'rejected'; status: number; serverMessage?: string }
  | { kind: 'unreachable' };

/** Maps a failed server answer to what the user should read. */
export function deleteErrorMessage(status: number, serverMessage?: string): string {
  if (status === 400) return serverMessage || 'Type DELETE exactly to confirm.';
  if (status === 401 || status === 403) return 'Wrong password.';
  if (status === 409) return serverMessage || 'Create another super admin first.';
  if (status === 429) return 'Too many attempts. Try again later.';
  return serverMessage || 'Something went wrong on the server. Please try again.';
}

/** Network problems and server errors can be retried as-is; wrong password / confirm text need a change first. */
export function isRetryable(outcome: DeleteOutcome): boolean {
  if (outcome.kind === 'unreachable') return true;
  if (outcome.kind === 'rejected') return outcome.status >= 500 || outcome.status === 429;
  return false;
}

export type DeleteFlowDeps = {
  isOnline: () => Promise<boolean>;
  deleteOnServer: (currentPassword: string) => Promise<DeleteOutcome>;
  wipeLocal: () => Promise<void>;
};

export type DeleteFlowResult =
  | { status: 'offline'; message: string }
  | { status: 'deleted' }
  | { status: 'failed'; message: string; retryable: boolean };

/**
 * Offline: nothing is sent. Server refuses or cannot be reached: the phone is NOT wiped.
 * Only after the server confirms the deletion is the local data removed.
 */
export async function runAccountDeletion(password: string, deps: DeleteFlowDeps): Promise<DeleteFlowResult> {
  if (!(await deps.isOnline())) {
    return { status: 'offline', message: OFFLINE_MESSAGE };
  }
  const outcome = await deps.deleteOnServer(password);
  if (outcome.kind === 'ok') {
    await deps.wipeLocal();
    return { status: 'deleted' };
  }
  if (outcome.kind === 'unreachable') {
    return {
      status: 'failed',
      message: 'Could not reach the server, so nothing was deleted. Check your connection and try again.',
      retryable: true,
    };
  }
  return {
    status: 'failed',
    message: deleteErrorMessage(outcome.status, outcome.serverMessage),
    retryable: isRetryable(outcome),
  };
}

/** Everything removed from the phone after the server deleted the account, in this order. */
export type WipeSteps = {
  cancelScheduledNotifications: () => Promise<void>;
  wipeDatabase: () => Promise<void>;
  clearSecureStore: () => Promise<void>;
  deleteLocalFiles: () => Promise<void>;
  clearMemoryState: () => void;
};

export const WIPE_ORDER = [
  'cancelScheduledNotifications',
  'wipeDatabase',
  'clearSecureStore',
  'deleteLocalFiles',
  'clearMemoryState',
] as const;

/** Runs every step even if one fails (the account is already gone on the server), then reports failures. */
export async function wipeLocalData(steps: WipeSteps): Promise<string[]> {
  const failed: string[] = [];
  for (const name of WIPE_ORDER) {
    try {
      await steps[name]();
    } catch {
      failed.push(name);
    }
  }
  return failed;
}

/** Secure-store keys written by the app. server_address is removed too so the phone returns to its defaults. */
export const SECURE_STORE_KEYS = [
  'auth_token',
  'server_address',
  'onboarding_seen',
  'profile_cache_v1',
  'pref_biometric_lock',
  'pref_ai_suggestions',
  'permissions_prompted_v1',
  'reminder_enabled',
  'reminder_hour',
  'reminder_minute',
  'reminderDismissedDate',
] as const;

/** Files in the document directory that belong to the user (the receipts folder is removed separately). */
export function isUserFileName(name: string): boolean {
  return name === 'profile-photo.jpg' || /^notifications-cache-.*\.json$/.test(name);
}
