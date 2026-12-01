import { PermissionsAndroid, Platform } from 'react-native';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const SmsAndroid = require('react-native-get-sms-android');

export type RawSms = {
  _id: string;
  address: string;
  body: string;
  date: number; // epoch millis
};

export async function requestSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_SMS, {
    title: 'Read SMS',
    message: 'Allow access to your SMS inbox to auto-import PhonePe/UPI transactions.',
    buttonPositive: 'Allow',
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

/** Reads inbox SMS from the last `days` days, newest first. */
export function listRecentSms(days: number): Promise<RawSms[]> {
  return new Promise((resolve, reject) => {
    const minDate = Date.now() - days * 24 * 60 * 60 * 1000;
    const filter = JSON.stringify({
      box: 'inbox',
      minDate,
      maxCount: 500,
    });
    SmsAndroid.list(
      filter,
      (fail: string) => reject(new Error(fail)),
      (_count: number, smsList: string) => resolve(JSON.parse(smsList)),
    );
  });
}
