import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import Animated from 'react-native-reanimated';
import { useShake } from '../ui/useMotion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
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
import { APP_NAME } from '../brand';

/** A mobile number is typed as digits only (optionally with +, spaces or dashes); anything else is treated as email. */
function looksLikeMobile(value: string): boolean {
  const v = value.trim();
  return v.length > 0 && /^\+?[0-9][0-9\s-]*$/.test(v);
}

function LoginScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverAddress, setServerAddressInput] = useState('');
  const [hasSavedSession, setHasSavedSession] = useState(false);
  const [bioHint, setBioHint] = useState<string | null>(null);

  const titleFont = '700' as const;
  const regularFont = '400' as const;

  const shake = useShake(error);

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
    const result = await LocalAuthentication.authenticateAsync({ promptMessage: `Unlock ${APP_NAME}` });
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
        // Show the real reason (server message, Google error code, or network problem) so it can be fixed.
        const code = typeof (e as { code?: unknown })?.code === 'string' ? (e as { code: string }).code : '';
        const reason = e instanceof Error && e.message ? e.message : '';
        setError(`Google sign-in failed${code ? ` (${code})` : ''}. ${reason || 'Try again.'}`);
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

          <Animated.View style={[styles.column, shake]}>
            <FadeSlideIn>
              <Text style={[styles.title, { fontWeight: titleFont }]}>Welcome back 👋</Text>
              <Text style={[styles.subtitle, { fontWeight: regularFont }]}>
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
                  keyboardType={looksLikeMobile(identifier) ? 'phone-pad' : 'email-address'}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  leftIcon={
                    <Ionicons
                      name={looksLikeMobile(identifier) ? 'call-outline' : 'mail-outline'}
                      size={20}
                      color={colors.textSecondary}
                    />
                  }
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
                <Text style={[styles.forgotText, { fontWeight: regularFont }]} onPress={() => router.push('/forgot')}>
                  Forgot Password?
                </Text>
              </View>

              <View style={styles.signInRow}>
                <View style={styles.signInFlex}>
                  <Button label="Sign In" onPress={handleLogin} disabled={!canSubmit} loading={loading} variant="solid" />
                </View>
                <Animated.View >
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
              {bioHint ? <Text style={[styles.hintBio, { fontWeight: regularFont }]}>{bioHint}</Text> : null}

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={[styles.dividerText, { fontWeight: regularFont }]}>or continue with</Text>
                <View style={styles.dividerLine} />
              </View>
              <PressableScale
                onPress={handleGoogle}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                style={styles.googleBtn}
              >
                <Ionicons name="logo-google" size={20} color={colors.textPrimary} />
                <Text style={[styles.googleText, { fontWeight: regularFont }]}>Continue with Google</Text>
              </PressableScale>

              {error ? <Text style={[styles.errorText, { fontWeight: regularFont }]}>{error}</Text> : null}

              <View style={styles.footer}>
                <Text style={[styles.footerText, { fontWeight: regularFont }]}>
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
                <Text style={[styles.hint, { fontWeight: regularFont }]}>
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
  content: { flexGrow: 1, alignItems: 'center', paddingBottom: space.lg },
  header: { width: '100%', height: 0 },
  column: { width: '100%', maxWidth: 420, paddingHorizontal: 20, paddingTop: space.lg },
  signInRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  signInFlex: { flex: 1 },
  bioBtn: { width: 52, minHeight: 52, borderRadius: 16, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  bioBtnDim: { opacity: 0.55 },
  hintBio: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xs },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: space.md },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: typeScale.caption, color: colors.textSecondary },
  googleBtn: { marginTop: space.sm, minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  googleText: { fontSize: typeScale.body, color: colors.textPrimary },
  title: { fontSize: typeScale.title, color: colors.textPrimary, marginBottom: space.xxs },
  subtitle: { fontSize: typeScale.body, color: colors.textSecondary, marginBottom: space.lg, lineHeight: 22 },
  fieldSpacer: { marginBottom: 0 },
  input: { minHeight: 52, borderRadius: 16, paddingHorizontal: 20, fontSize: typeScale.body },
  forgotRow: { alignItems: 'flex-end', marginTop: -8, marginBottom: space.md },
  forgotText: { fontSize: typeScale.body, color: colors.primary },
  errorText: { fontSize: typeScale.caption, color: colors.expense, textAlign: 'center', marginTop: 12 },
  footer: { marginTop: space.lg, alignItems: 'center' },
  hint: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: -6 },
  footerText: { fontSize: typeScale.body, color: colors.textSecondary },
  signupLink: { color: colors.primary, textDecorationLine: 'underline' },
  devServerBlock: { marginTop: space.md },
});

export default withScreen(LoginScreen);
