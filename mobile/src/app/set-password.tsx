import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import {confirmLogout} from '../components/confirmLogout';
import {nextRouteAfterLogin} from '../afterLogin';
import { useCallback, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { MOTION } from '../motion';
import { useAnimationsOn } from '../ui/useMotionOn';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import PasswordField from '../components/PasswordField';
import Button from '../components/Button';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { clearToken, setMustChangePassword } from '../api/client';
import { authedRequest, failureText } from '../api/authedRequest';
import { clearWhoAmI, refreshWhoAmI } from '../useRole';
import { MIN_PASSWORD_LENGTH, validateNewPasswordForm, validatePasswordRules } from '../passwordRules';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';

/** First login of an account created by an admin: a new password is required before anything else. */
function SetPasswordScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The screen cannot be left until a new password is saved (no hardware back, no swipe back).
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
      return () => sub.remove();
    }, []),
  );

  const rules = validatePasswordRules(next);
  const formError = validateNewPasswordForm(current, next, confirm);

  const submit = async () => {
    if (formError || busy) return;
    setBusy(true);
    setError(null);
    const res = await authedRequest<{ message?: string }>('/api/auth/change-password', {
      method: 'POST',
      body: { currentPassword: current, newPassword: next },
    });
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      await setMustChangePassword(false);
      await refreshWhoAmI();
      router.replace(await nextRouteAfterLogin());
      return;
    }
    setError(failureText(res, 'Could not change the password. Try again.'));
  };

  const logOut = () => confirmLogout();
  const motionOn = useAnimationsOn();

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Animated.ScrollView entering={motionOn ? FadeInUp.duration(MOTION.base) : undefined} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.badge}>
            <Ionicons name="lock-closed" size={28} color={colors.primaryDark} />
          </View>
          <Text style={styles.title} accessibilityRole="header">Set a new password</Text>
          <Text style={styles.sub}>
            You are signing in with a temporary password. Choose your own password to continue.
          </Text>

          <PasswordField label="Current (temporary) password" value={current} onChangeText={setCurrent} placeholder="Temporary password" />
          <PasswordField label="New password" value={next} onChangeText={setNext} placeholder="New password" />
          <PasswordField label="Confirm new password" value={confirm} onChangeText={setConfirm} placeholder="Repeat the new password" />

          <View style={styles.rules}>
            <Rule ok={next.length >= MIN_PASSWORD_LENGTH} text={`At least ${MIN_PASSWORD_LENGTH} characters`} />
            <Rule ok={/[A-Za-z]/.test(next)} text="At least one letter" />
            <Rule ok={/[0-9]/.test(next)} text="At least one number" />
            <Rule ok={confirm.length > 0 && next === confirm} text="Both passwords match" />
          </View>

          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}

          <Button label="Save new password" onPress={submit} disabled={!!formError || !rules.ok} loading={busy} />

          <PressableScale accessibilityRole="button" onPress={logOut} style={styles.logout}>
            <Text style={styles.logoutText}>Log out</Text>
          </PressableScale>
        </Animated.ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Rule({ ok, text }: { ok: boolean; text: string }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.ruleRow}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={ok ? colors.income : colors.textSecondary} />
      <Text style={[styles.ruleText, ok && { color: colors.textPrimary }]}>{text}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: space.lg, paddingBottom: space.lg, gap: space.sm },
  badge: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  title: { fontSize: typeScale.title, fontWeight: fonts.semiBold, color: colors.textPrimary, textAlign: 'center' },
  sub: { fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center', marginBottom: space.xs, lineHeight: 22 },
  rules: { gap: space.xs, paddingVertical: space.xs, paddingHorizontal: 20, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  ruleText: { fontSize: typeScale.caption, color: colors.textSecondary },
  error: { color: colors.expense, fontSize: typeScale.caption },
  logout: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  logoutText: { color: colors.textSecondary, fontSize: typeScale.body },
});

export default withScreen(SetPasswordScreen);
