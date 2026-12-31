import {actionSurface} from '../theme';
import {scale as typeScale} from '../typography';
import { space } from '../ui/designTokens';
import { AppText as Text } from '../ui/AppText';
import { withScreen } from '../ui/Screen';
import {Highlight} from '../components/SearchBar';
import { useCallback, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { MOTION } from '../motion';
import { useAnimationsOn } from '../ui/useMotionOn';
import * as Notifications from 'expo-notifications';
import { Camera } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requestSmsPermission } from '../sms';
import { getNotificationPermissionStatus, requestNotificationPermission } from '../notifications';
import { markPermissionsPrompted } from '../permissionsSetup';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';
import Button from '../components/Button';
import { CoinMark } from '../ui/Logo';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { APP_NAME } from '../brand';

type Status = 'unknown' | 'granted' | 'denied';

function PermissionsScreen() {
  const query = '';
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
    { icon: 'flash-outline', title: 'Payment notification access', why: `Capture PhonePe, Google Pay and bank alerts. Opens Android settings: switch on ${APP_NAME}.`, status: listener, onPress: askListener },
    { icon: 'camera-outline', title: 'Camera', why: 'Scan receipts.', status: camera, onPress: askCamera },
    { icon: 'battery-charging-outline', title: 'Run in background', why: 'Set battery usage to Unrestricted so payment capture keeps working.', status: 'unknown', onPress: askBattery },
  ];
  const motionOn = useAnimationsOn();

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style={colors.blackTheme ? "light" : "dark"} />
      <Animated.ScrollView entering={motionOn ? FadeInUp.duration(MOTION.base) : undefined} contentContainerStyle={styles.content}>
        <CoinMark size={56} />
        <Text style={styles.title} accessibilityRole="header">Allow permissions</Text>
        <Text style={styles.sub}>Turn these on once so reminders, SMS import, payment capture and receipt scanning work.</Text>
        {rows.map((r) => (
          <View key={r.title} style={styles.card}>
            <View style={[styles.iconBadge, { backgroundColor: colors.primaryPale }]}>
              <Ionicons name={r.icon} size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}><Highlight text={r.title} query={query}/></Text>
              <Text style={styles.cardWhy}>{r.why}</Text>
            </View>
            {r.status === 'granted' ? (
              <Ionicons name="checkmark-circle" size={24} color={colors.income} accessibilityLabel={`${r.title} allowed`} />
            ) : (
              <PressableScale accessibilityRole="button" accessibilityLabel={`Allow ${r.title}`} onPress={r.onPress} style={styles.allowBtn}>
                <Text style={styles.allowText}>{r.status === 'denied' ? 'Retry' : 'Allow'}</Text>
              </PressableScale>
            )}
          </View>
        ))}
      </Animated.ScrollView>
      <Button label="Allow all" onPress={allowAll} variant="solid" />
      <Button label="Done" onPress={finish} variant="ghost" />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20 },
  content: { alignItems: 'center', paddingBottom: space.sm, gap: 12 },
  title: { color: colors.textPrimary, fontSize: typeScale.title, fontWeight: fonts.semiBold, marginTop: space.sm },
  sub: { color: colors.textSecondary, fontSize: typeScale.body, lineHeight: 22, textAlign: 'center', marginBottom: space.xs },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, alignSelf: 'stretch' },
  cardTitle: { color: colors.textPrimary, fontWeight: fonts.medium, fontSize: typeScale.body },
  cardWhy: { color: colors.textSecondary, fontSize: typeScale.caption, marginTop: 2, lineHeight: 18 },
  allowBtn: { minHeight: 40, minWidth: 72, borderRadius: 999, ...actionSurface(colors), alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  allowText: { color: colors.blackTheme ? colors.textPrimary : colors.onButton, fontWeight: fonts.semiBold, fontSize: typeScale.caption },
  iconBadge: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

export default withScreen(PermissionsScreen);
