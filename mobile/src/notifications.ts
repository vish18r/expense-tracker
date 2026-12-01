// eslint-disable-next-line @typescript-eslint/no-var-requires
const RNAndroidNotificationListener = require('react-native-android-notification-listener').default;

export type NotificationPermissionStatus = 'unknown' | 'authorized' | 'denied';

export function getNotificationPermissionStatus(): Promise<NotificationPermissionStatus> {
  return RNAndroidNotificationListener.getPermissionStatus();
}

/** Opens the Android "Notification access" settings screen for the user to enable this app. */
export function requestNotificationPermission(): void {
  RNAndroidNotificationListener.requestPermission();
}
