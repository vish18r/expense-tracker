import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFLINE_MESSAGE,
  SECURE_STORE_KEYS,
  WIPE_ORDER,
  canDeleteAccount,
  deleteErrorMessage,
  isRetryable,
  isUserFileName,
  runAccountDeletion,
  wipeLocalData,
  type DeleteOutcome,
  type WipeSteps,
} from './accountDeletion';

test('the delete button stays disabled until DELETE is typed exactly and a password is present', () => {
  assert.equal(canDeleteAccount('', ''), false);
  assert.equal(canDeleteAccount('secret', ''), false);
  assert.equal(canDeleteAccount('', 'DELETE'), false);
  assert.equal(canDeleteAccount('secret', 'delete'), false);
  assert.equal(canDeleteAccount('secret', 'Delete'), false);
  assert.equal(canDeleteAccount('secret', 'DELETE '), false);
  assert.equal(canDeleteAccount('secret', 'DELET'), false);
  assert.equal(canDeleteAccount('secret', 'DELETE'), true);
});

function fakes(outcome: DeleteOutcome, online = true) {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      isOnline: async () => {
        calls.push('isOnline');
        return online;
      },
      deleteOnServer: async (password: string) => {
        calls.push(`server:${password}`);
        return outcome;
      },
      wipeLocal: async () => {
        calls.push('wipe');
      },
    },
  };
}

test('offline: the server is never called and nothing is wiped', async () => {
  const f = fakes({ kind: 'ok' }, false);
  const result = await runAccountDeletion('pw', f.deps);
  assert.deepEqual(result, { status: 'offline', message: 'Connect to the internet to delete your account.' });
  assert.equal(OFFLINE_MESSAGE, 'Connect to the internet to delete your account.');
  assert.deepEqual(f.calls, ['isOnline']);
});

test('server confirms: the phone is wiped after the server call', async () => {
  const f = fakes({ kind: 'ok' });
  const result = await runAccountDeletion('pw', f.deps);
  assert.deepEqual(result, { status: 'deleted' });
  assert.deepEqual(f.calls, ['isOnline', 'server:pw', 'wipe']);
});

test('server unreachable: no wipe, a retry is offered', async () => {
  const f = fakes({ kind: 'unreachable' });
  const result = await runAccountDeletion('pw', f.deps);
  assert.equal(result.status, 'failed');
  assert.equal(result.status === 'failed' && result.retryable, true);
  assert.ok(!f.calls.includes('wipe'));
});

test('server 500: no wipe and retryable; wrong password: no wipe and not retryable', async () => {
  const serverError = fakes({ kind: 'rejected', status: 500 });
  const a = await runAccountDeletion('pw', serverError.deps);
  assert.equal(a.status === 'failed' && a.retryable, true);
  assert.ok(!serverError.calls.includes('wipe'));

  const wrong = fakes({ kind: 'rejected', status: 403 });
  const b = await runAccountDeletion('pw', wrong.deps);
  assert.deepEqual(b, { status: 'failed', message: 'Wrong password.', retryable: false });
  assert.ok(!wrong.calls.includes('wipe'));
});

test('server messages: last super admin, rate limit, confirm text', () => {
  assert.equal(deleteErrorMessage(409), 'Create another super admin first.');
  assert.equal(deleteErrorMessage(409, 'Create another super admin first.'), 'Create another super admin first.');
  assert.equal(deleteErrorMessage(429), 'Too many attempts. Try again later.');
  assert.equal(deleteErrorMessage(401), 'Wrong password.');
  assert.equal(deleteErrorMessage(400), 'Type DELETE exactly to confirm.');
  assert.equal(isRetryable({ kind: 'rejected', status: 429 }), true);
  assert.equal(isRetryable({ kind: 'rejected', status: 409 }), false);
});

function stepRecorder(failing: string[] = []): { steps: WipeSteps; order: string[] } {
  const order: string[] = [];
  const make = (name: string) => async () => {
    order.push(name);
    if (failing.includes(name)) throw new Error('boom');
  };
  return {
    order,
    steps: {
      cancelScheduledNotifications: make('cancelScheduledNotifications'),
      wipeDatabase: make('wipeDatabase'),
      clearSecureStore: make('clearSecureStore'),
      deleteLocalFiles: make('deleteLocalFiles'),
      clearMemoryState: () => {
        order.push('clearMemoryState');
        if (failing.includes('clearMemoryState')) throw new Error('boom');
      },
    },
  };
}

test('the local wipe runs every step in order', async () => {
  const r = stepRecorder();
  const failed = await wipeLocalData(r.steps);
  assert.deepEqual(r.order, [...WIPE_ORDER]);
  assert.deepEqual(failed, []);
});

test('one failing wipe step does not stop the others and is reported', async () => {
  const r = stepRecorder(['wipeDatabase']);
  const failed = await wipeLocalData(r.steps);
  assert.deepEqual(r.order, [...WIPE_ORDER]);
  assert.deepEqual(failed, ['wipeDatabase']);
});

test('the wipe list covers the login, onboarding, reminders and cached profile', () => {
  for (const key of ['auth_token', 'onboarding_seen', 'profile_cache_v1', 'reminder_enabled', 'reminderDismissedDate', 'permissions_prompted_v1']) {
    assert.ok((SECURE_STORE_KEYS as readonly string[]).includes(key), key);
  }
  assert.equal(isUserFileName('profile-photo.jpg'), true);
  assert.equal(isUserFileName('notifications-cache-all.json'), true);
  assert.equal(isUserFileName('ExponentExperienceData'), false);
});
