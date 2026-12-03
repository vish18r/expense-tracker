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

const LIST_IN_RANGE_PAGE_SIZE = 200;

/**
 * Reads every inbox SMS with `minDate <= date <= maxDate`, paginating through the native SMS
 * content provider so a day with 100+ messages is read in full rather than being capped by a
 * single page's maxCount.
 */
export function listSmsInRange(minDate: number, maxDate: number): Promise<RawSms[]> {
  return new Promise((resolve, reject) => {
    const all: RawSms[] = [];

    function fetchPage(indexFrom: number) {
      const filter = JSON.stringify({
        box: 'inbox',
        minDate,
        maxDate,
        indexFrom,
        maxCount: LIST_IN_RANGE_PAGE_SIZE,
      });
      SmsAndroid.list(
        filter,
        (fail: string) => reject(new Error(fail)),
        (_count: number, smsList: string) => {
          const page: RawSms[] = JSON.parse(smsList);
          all.push(...page);
          if (page.length === LIST_IN_RANGE_PAGE_SIZE) {
            fetchPage(indexFrom + LIST_IN_RANGE_PAGE_SIZE);
          } else {
            resolve(all);
          }
        },
      );
    }

    fetchPage(0);
  });
}
