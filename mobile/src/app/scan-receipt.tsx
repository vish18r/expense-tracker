import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {DURATION as timings} from '../motion';
import {cancelAnimation} from 'react-native-reanimated';
import {useAnimationsOn} from '../ui/useMotionOn';
import { withScreen } from '../ui/Screen';
import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import TextRecognition from '@react-native-ml-kit/text-recognition';
import Animated, { useAnimatedStyle,  useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseReceiptText, type ParsedReceipt } from '../api/receipts';
import { extractAmountFromText, extractMerchantFromText } from '../receiptOcr';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';

const FRAME = 270;
const CORNER = 34;

function Brackets() {
  const reduce = !useAnimationsOn();
  const styles = useStyles(makeStyles);
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    pulse.value = withRepeat(withSequence(withTiming(1.05, { duration: timings.pulse }), withTiming(1, { duration: timings.pulse })), -1);
    return ()=>cancelAnimation(pulse);
  }, [reduce, pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }], opacity: 0.6 + (pulse.value - 1) * 8 }));
  return (
    <Animated.View style={[styles.frame, style]} pointerEvents="none">
      <View style={[styles.corner, styles.tl]} />
      <View style={[styles.corner, styles.tr]} />
      <View style={[styles.corner, styles.bl]} />
      <View style={[styles.corner, styles.br]} />
    </Animated.View>
  );
}

function ScanReceiptScreen() {
  const insets = useSafeAreaInsets();
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);

  const goToAdd = (r: Partial<ParsedReceipt>) => {
    const params: Record<string, string> = {};
    if (r.amount !== null && r.amount !== undefined) params.amount = String(r.amount);
    if (r.merchant) params.merchant = r.merchant;
    if (r.date) params.date = r.date;
    router.replace({ pathname: '/add', params });
  };

  const capture = async () => {
    if (busy || !camera.current) return;
    setBusy(true);
    setMessage(null);
    haptic.light();
    try {
      // The photo stays in the app's cache only long enough to read the text; it is never uploaded or kept.
      const photo = await camera.current.takePictureAsync({ quality: 0.7, skipProcessing: true });
      const recognised = await TextRecognition.recognize(photo.uri);
      const text = recognised.text?.trim() ?? '';
      if (!text) {
        setMessage('No text found. Hold the receipt flat, in good light, and try again.');
        return;
      }
      try {
        goToAdd(await parseReceiptText(text));
      } catch {
        // Offline or server error: fall back to the on-device guess so the scan isn't wasted.
        const amount = extractAmountFromText(text);
        const merchant = extractMerchantFromText(text);
        if (amount === null && !merchant) {
          setMessage("You're offline and the receipt couldn't be read on this phone. Check your connection or enter it manually.");
        } else {
          goToAdd({ amount, merchant });
        }
      }
    } catch {
      setMessage('Could not read that photo. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!permission) return <View style={styles.screen} />;

  if (!permission.granted) {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top }]}>
        <StatusBar style="light" />
        <Ionicons name="camera-outline" size={48} color={colors.cameraMuted} />
        <Text style={styles.permTitle}>Camera access needed</Text>
        <Text style={styles.permBody}>Allow the camera to scan receipts. Photos are read on your phone and never stored.</Text>
        <PressableScale
          accessibilityRole="button"
          onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
          style={styles.permBtn}
        >
          <Text style={styles.permBtnText}>{permission.canAskAgain ? 'Allow camera' : 'Open settings'}</Text>
        </PressableScale>
        <PressableScale accessibilityRole="button" onPress={() => router.replace('/add')} style={styles.linkBtn}>
          <Text style={styles.linkText}>Enter manually</Text>
        </PressableScale>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={[styles.roundBtn, { position: 'absolute', top: insets.top + 8, left: 16 }]}>
          <Ionicons name="close" size={22} color={colors.cameraText} />
        </PressableScale>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} />
      <View style={styles.dim} pointerEvents="none" />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.roundBtn}>
          <Ionicons name="close" size={22} color={colors.cameraText} />
        </PressableScale>
        <Text style={styles.title} accessibilityRole="header">Scan Receipt</Text>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={torch ? 'Turn flash off' : 'Turn flash on'}
          accessibilityState={{ selected: torch }}
          onPress={() => setTorch((t) => !t)}
          style={[styles.roundBtn, torch && { backgroundColor: colors.cameraPanel }]}
        >
          <Ionicons name={torch ? 'flash' : 'flash-outline'} size={20} color={colors.cameraText} />
        </PressableScale>
      </View>

      <View style={styles.center} pointerEvents="none">
        <Brackets />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
        {message ? (
          <View style={styles.messageBox} accessibilityRole="alert">
            <Text style={styles.messageText}>{message}</Text>
            <PressableScale accessibilityRole="button" onPress={() => router.replace('/add')} style={styles.linkBtn}>
              <Text style={styles.linkText}>Enter manually</Text>
            </PressableScale>
          </View>
        ) : (
          <Text style={styles.hint}>Align the receipt inside the frame</Text>
        )}
        <PressableScale accessibilityRole="button" accessibilityLabel="Capture receipt" onPress={capture} disabled={busy} style={styles.captureOuter}>
          {busy ? <ActivityIndicator color={colors.cameraBackground} /> : <View style={styles.captureInner} />}
        </PressableScale>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cameraBackground },
  center: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center', padding: space.md },
  dim: { ...(StyleSheet.absoluteFill as object), backgroundColor: colors.overlay },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  roundBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.onDarkFaint, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.cameraText, fontSize: typeScale.heading, fontWeight: fonts.semiBold },
  frame: { width: FRAME, height: FRAME * 1.25 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: colors.cameraText, borderWidth: 3 },
  tl: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 14 },
  br: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 14 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: space.sm, paddingHorizontal: 20 },
  hint: { color: colors.cameraText, fontWeight: fonts.regular, fontSize: typeScale.caption, opacity: 0.85 },
  messageBox: { backgroundColor: colors.cameraPanel, borderRadius: 20, padding: space.sm, alignItems: 'center', gap: space.xxs },
  messageText: { color: colors.cameraText, fontWeight: fonts.regular, fontSize: typeScale.body, textAlign: 'center' },
  captureOuter: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.cameraText, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.onPrimaryMuted },
  captureInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.cameraText },
  permTitle: { color: colors.cameraText, fontSize: typeScale.heading, fontWeight: fonts.bold, marginTop: space.sm },
  permBody: { color: colors.cameraMuted, fontSize: typeScale.body, fontWeight: fonts.regular, textAlign: 'center', marginTop: space.xs },
  permBtn: { minHeight: 52, paddingHorizontal: space.lg, borderRadius: 16, backgroundColor: colors.cameraText, alignItems: 'center', justifyContent: 'center', marginTop: space.md },
  permBtnText: { color: colors.cameraBackground, fontWeight: fonts.semiBold, fontSize: typeScale.body },
  linkBtn: { minHeight: 44, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  linkText: { color: colors.cameraText, fontWeight: fonts.semiBold, fontSize: typeScale.body },
});

export default withScreen(ScanReceiptScreen);
