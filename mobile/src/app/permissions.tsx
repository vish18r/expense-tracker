import { useCallback, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Camera } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requestSmsPermission } from '../sms';
import { getNotificationPermissionStatus, requestNotificationPermission } from '../notifications';
import { markPermissionsPrompted } from '../permissionsSetup';
import { colors } from '../theme/colors';
import { CoinMark } from '../ui/Logo';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';

type Status = 'unknown' | 'granted' | 'denied';

export default function PermissionsScreen() {
  const insets = useSafeAreaInsets();
  const [push, setPush] = useState<Status>('unknown');
  const [sms, setSms] = useState<Status>('unknown');
  const [camera, setCamera] = useState<Status>('unknown');
  const [listener, setListener] = useState<Status>('unknown');

  const refresh = useCallback(async () => {
    const n = await Notifications.getPermissionsAsync().catch(() => null);
    setPush(n?.granted ? 'granted' : 'unknown');
    const c = await Camera.getCameraPermissionsAsync().catch(() => null);
    setCamera(c?.granted ? 'granted' : 'unknown');
    const l = await getNotificationPermissionStatus().catch(() => 'unknown' as const);
    setListener(l === 'authorized' ? 'granted' : 'unknown');
  }, []);

  // Re-check when returning from the Android settings screen.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const askPush = async () => {
    const r = await Notifications.requestPermissionsAsync();
    setPush(r.granted ? 'granted' : 'denied');
  };
  const askSms = async () => setSms((await requestSmsPermission()) ? 'granted' : 'denied');
  const askCamera = async () => {
    const r = await Camera.requestCameraPermissionsAsync();
    setCamera(r.granted ? 'granted' : 'denied');
  };
  const askListener = () => requestNotificationPermission();
  const askBattery = () => {
    if (Platform.OS === 'android') {
      Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => Linking.openSettings());
    }
  };

  const allowAll = async () => {
    haptic.light();
    await askPush();
    await askSms();
    await askCamera();
    // Notification access can only be switched on by the user in Android settings, so open it last.
    askListener();
  };

  const finish = async () => {
    await markPermissionsPrompted();
    router.back();
  };

  const rows: { icon: keyof typeof Ionicons.glyphMap; title: string; why: string; status: Status; onPress: () => void }[] = [
    { icon: 'notifications-outline', title: 'Notifications', why: 'Daily reminders and budget alerts.', status: push, onPress: askPush },
    { icon: 'chatbubble-ellipses-outline', title: 'Read SMS', why: 'Import bank and UPI payment messages.', status: sms, onPress: askSms },
    { icon: 'flash-outline', title: 'Payment notification access', why: 'Capture PhonePe, Google Pay and bank alerts. Opens Android settings: switch on Expense Tracker.', status: listener, onPress: askListener },
    { icon: 'camera-outline', title: 'Camera', why: 'Scan receipts.', status: camera, onPress: askCamera },
    { icon: 'battery-charging-outline', title: 'Run in background', why: 'Set battery usage to Unrestricted so payment capture keeps working.', status: 'unknown', onPress: askBattery },
  ];

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <CoinMark size={56} />
        <Text style={styles.title} accessibilityRole="header">Allow permissions</Text>
        <Text style={styles.sub}>Turn these on once so reminders, SMS import, payment capture and receipt scanning work.</Text>
        {rows.map((r) => (
          <View key={r.title} style={styles.card}>
            <Ionicons name={r.icon} size={22} color={colors.primaryLight} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{r.title}</Text>
              <Text style={styles.cardWhy}>{r.why}</Text>
            </View>
            {r.status === 'granted' ? (
              <Ionicons name="checkmark-circle" size={26} color={colors.incomeGreen} accessibilityLabel={`${r.title} allowed`} />
            ) : (
              <PressableScale accessibilityRole="button" accessibilityLabel={`Allow ${r.title}`} onPress={r.onPress} style={styles.allowBtn}>
                <Text style={styles.allowText}>{r.status === 'denied' ? 'Retry' : 'Allow'}</Text>
              </PressableScale>
            )}
          </View>
        ))}
      </ScrollView>
      <PressableScale accessibilityRole="button" onPress={allowAll} style={styles.primary}>
        <Text style={styles.primaryText}>Allow all</Text>
      </PressableScale>
      <PressableScale accessibilityRole="button" onPress={finish} style={styles.later}>
        <Text style={styles.laterText}>Done</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink, paddingHorizontal: 20 },
  content: { alignItems: 'center', paddingBottom: 16, gap: 12 },
  title: { color: colors.white, fontSize: 22, fontWeight: '700', marginTop: 8 },
  sub: { color: colors.inkMuted, fontSize: 13, textAlign: 'center', marginBottom: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.inkSoft, borderRadius: 16, padding: 14, alignSelf: 'stretch' },
  cardTitle: { color: colors.white, fontWeight: '600', fontSize: 14 },
  cardWhy: { color: colors.inkMuted, fontSize: 12, marginTop: 2 },
  allowBtn: { minHeight: 44, minWidth: 64, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  allowText: { color: colors.white, fontWeight: '700' },
  primary: { minHeight: 52, borderRadius: 26, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  later: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  laterText: { color: colors.inkMuted, fontSize: 14 },
});
