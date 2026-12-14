import { Alert } from 'react-native';
import { router } from 'expo-router';
import type { ReqResult } from '../../api/authedRequest';

/**
 * A 403 without a message from an admin endpoint means this account is not allowed here:
 * tell the user and go Home. (A 403 that carries a message, e.g. "Wrong password", is shown inline instead.)
 */
export function handleForbidden(res: ReqResult<unknown>): boolean {
  if (res.kind === 'forbidden' && !res.message) {
    Alert.alert('Not allowed', 'You do not have access to this.');
    router.replace('/home');
    return true;
  }
  return false;
}
