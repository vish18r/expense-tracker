import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import TextField from '../components/TextField';
import FadeSlideIn from '../components/FadeSlideIn';
import PasswordField from '../components/PasswordField';
import Button from '../components/Button';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { ApiError, getServerAddress, getToken, login, loginWithGoogle, setServerAddress } from '../api/client';
import { getGoogleIdToken } from '../googleSignIn';
import { nextRouteAfterLogin } from '../afterLogin';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { useFontFamily } from '../theme/FontContext';

export default function LoginScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverAddress, setServerAddressInput] = useState('');
  const [hasSavedSession, setHasSavedSession] = useState(false);
  const [bioHint, setBioHint] = useState<string | null>(null);

  const titleFont = useFontFamily('Poppins_700Bold');
  const regularFont = useFontFamily('Poppins_400Regular');

  // Shakes the form when sign-in fails, so the error is noticed.
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!error) return;
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 50, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [error, shake]);

  // A gentle pulse on the fingerprint button, only when a saved session can be unlocked.
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!hasSavedSession) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.08, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [hasSavedSession, pulse]);

  useFocusEffect(
    useCallback(() => {
      getServerAddress().then(setServerAddressInput);
      getToken().then((t) => setHasSavedSession(t !== null));
    }, []),
  );

  const saveServerAddress = async (value: string) => {
    setServerAddressInput(value);
    await setServerAddress(value);
  };

  // Biometrics only unlock a session that is already saved on this device.
  const handleFingerprint = async () => {
    setError(null);
    if (!hasSavedSession) {
      setBioHint('Log in with your password once first, then you can use your fingerprint.');
      return;
    }
    const hardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = hardware && (await LocalAuthentication.isEnrolledAsync());
    if (!enrolled) {
      setBioHint('No fingerprint or face unlock is set up on this phone.');
      return;
    }
    const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Expense Tracker' });
    if (result.success) {
      haptic.success();
      router.replace(await nextRouteAfterLogin());
    } else {
      setBioHint('Fingerprint not recognised. Try again or use your password.');
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const idToken = await getGoogleIdToken();
      if (!idToken) return;
      await loginWithGoogle(idToken);
      haptic.success();
      router.replace(await nextRouteAfterLogin());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError('User not found. Choose your registered Google account or sign up first.');
      } else {
        setError(e instanceof ApiError ? e.message : 'Google sign-in failed. Try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const canSubmit = identifier.trim().length > 0 && password.length > 0;

  const handleLogin = async () => {
    if (!canSubmit) return;
    setError(null);
    setLoading(true);
    try {
      await login(identifier.trim(), password);
      router.replace(await nextRouteAfterLogin());
    } catch (e: any) {
      setError(e.message ?? 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
          </View>

          <Animated.View style={[styles.column, { transform: [{ translateX: shake }] }]}>
            <FadeSlideIn>
              <Text style={[styles.title, { fontFamily: titleFont }]}>Welcome back 👋</Text>
              <Text style={[styles.subtitle, { fontFamily: regularFont }]}>
                Sign in to continue managing your money.
              </Text>
            </FadeSlideIn>

            <FadeSlideIn delay={120}>
              <View style={styles.fieldSpacer}>
                <TextField
                  label="Mobile Number/Email Id"
                  value={identifier}
                  onChangeText={setIdentifier}
                  placeholder="Enter your mobile number/email id"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  leftIcon={<Ionicons name="mail-outline" size={20} color={colors.textSecondary} />}
                />
              </View>

              <PasswordField
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password"
                leftIcon={<Ionicons name="lock-closed-outline" size={20} color={colors.textSecondary} />}
              />

              <View style={styles.forgotRow}>
                <Text style={[styles.forgotText, { fontFamily: regularFont }]} onPress={() => router.push('/forgot')}>
                  Forgot Password?
                </Text>
              </View>

              <View style={styles.signInRow}>
                <View style={styles.signInFlex}>
                  <Button label="Sign In" onPress={handleLogin} disabled={!canSubmit} loading={loading} variant="solid" />
                </View>
                <Animated.View style={{ transform: [{ scale: hasSavedSession ? pulse : 1 }] }}>
                  <PressableScale
                    onPress={handleFingerprint}
                    accessibilityRole="button"
                    accessibilityLabel="Unlock with fingerprint"
                    style={[styles.bioBtn, !hasSavedSession && styles.bioBtnDim]}
                  >
                    <Ionicons name="finger-print" size={26} color={colors.primary} />
                  </PressableScale>
                </Animated.View>
              </View>
              {bioHint ? <Text style={[styles.hintBio, { fontFamily: regularFont }]}>{bioHint}</Text> : null}

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={[styles.dividerText, { fontFamily: regularFont }]}>or continue with</Text>
                <View style={styles.dividerLine} />
              </View>
              <PressableScale
                onPress={handleGoogle}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                style={styles.googleBtn}
              >
                <Ionicons name="logo-google" size={20} color={colors.textPrimary} />
                <Text style={[styles.googleText, { fontFamily: regularFont }]}>Continue with Google</Text>
              </PressableScale>

              {error ? <Text style={[styles.errorText, { fontFamily: regularFont }]}>{error}</Text> : null}

              <View style={styles.footer}>
                <Text style={[styles.footerText, { fontFamily: regularFont }]}>
                  Don&apos;t have an account?{' '}
                  <Text style={styles.signupLink} onPress={() => router.replace('/signup')}>
                    Sign up
                  </Text>
                </Text>
              </View>
            </FadeSlideIn>

            {__DEV__ ? (
              <FadeSlideIn delay={220}>
                <View style={styles.devServerBlock}>
                  <TextField
                    label="Server address"
                    value={serverAddress}
                    onChangeText={saveServerAddress}
                    placeholder="http://10.0.2.2:8080"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
                <Text style={[styles.hint, { fontFamily: regularFont }]}>
                  Use http://10.0.2.2:8080 for the Android emulator, or your computer's local IP (e.g.
                  http://192.168.1.23:8080) for a real phone on the same WiFi.
                </Text>
              </FadeSlideIn>
            ) : null}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', paddingBottom: 32 },
  header: { width: '100%', height: 0 },
  column: { width: '100%', maxWidth: 420, paddingHorizontal: 24, paddingTop: 32 },
  signInRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  signInFlex: { flex: 1 },
  bioBtn: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  bioBtnDim: { opacity: 0.55 },
  hintBio: { fontSize: 12, color: colors.textSecondary, marginTop: 8 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 12, color: colors.textSecondary },
  googleBtn: { marginTop: 16, height: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  googleText: { fontSize: 15, color: colors.textPrimary },
  title: { fontSize: 24, color: colors.textPrimary, marginBottom: 4 },
  subtitle: { fontSize: 15, color: colors.textSecondary, marginBottom: 32, lineHeight: 22 },
  fieldSpacer: { marginBottom: 0 },
  input: { height: 52, borderRadius: 16, paddingHorizontal: 16, fontSize: 16 },
  forgotRow: { alignItems: 'flex-end', marginTop: -8, marginBottom: 24 },
  forgotText: { fontSize: 14, color: colors.primary },
  errorText: { fontSize: 13, color: colors.expense, textAlign: 'center', marginTop: 12 },
  footer: { marginTop: 32, alignItems: 'center' },
  hint: { fontSize: 12, color: colors.textSecondary, marginTop: -6 },
  footerText: { fontSize: 14, color: colors.textSecondary },
  signupLink: { color: colors.primary, textDecorationLine: 'underline' },
  devServerBlock: { marginTop: 24 },
});
