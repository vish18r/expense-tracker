import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import { ScrollView } from 'react-native';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Button from '../components/Button';
import AuthHeaderBand from '../components/AuthHeaderBand';
import FadeSlideIn from '../components/FadeSlideIn';
import { verifyEmail } from '../api/client';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

/** Reached only as a fallback when the signup form is submitted without using the Verify popup first. */
function VerifyScreen() {
  const styles = useStyles(makeStyles);
  const { email } = useLocalSearchParams<{ email: string }>();
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);

  const inputsRef = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const titleFont = '600' as const;
  const regularFont = '400' as const;

  useEffect(() => {
    startCountdown();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startCountdown = () => {
    setSecondsLeft(RESEND_SECONDS);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1 && timerRef.current) clearInterval(timerRef.current);
        return Math.max(0, s - 1);
      });
    }, 1000);
  };

  const handleChangeDigit = (text: string, index: number) => {
    const value = text.replace(/[^0-9]/g, '').slice(-1);
    const next = [...digits];
    next[index] = value;
    setDigits(next);

    if (value && index < CODE_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    const code = digits.join('');
    if (code.length !== CODE_LENGTH) {
      Alert.alert('Enter the full 6-digit code.');
      return;
    }
    setVerifying(true);
    try {
      await verifyEmail(String(email), code);
      router.replace('/home');
    } catch (e: any) {
      Alert.alert('Verification failed', e.message ?? 'Unknown error');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    Alert.alert('Go back and try again', 'Go back to the signup form and submit it again to get a new code.');
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:space.md}}>
      <AuthHeaderBand />
      <FadeSlideIn style={styles.body}>
      <Text style={[styles.title, { fontWeight: titleFont }]}>Verify Email</Text>
      <Text style={[styles.subtitle, { fontWeight: regularFont }]}>
        Enter the 6-digit code sent to {email}
      </Text>

      <View style={styles.codeRow}>
        {digits.map((digit, index) => (
          <TextInput
            key={index}
            ref={(el) => {
              inputsRef.current[index] = el;
            }}
            value={digit}
            onChangeText={(text) => handleChangeDigit(text, index)}
            onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
            keyboardType="number-pad"
            maxLength={1}
            style={styles.codeBox}
          />
        ))}
      </View>

      <Button label="Verify" onPress={handleVerify} loading={verifying} variant="solid" />

      <View style={styles.resendRow}>
        {secondsLeft > 0 ? (
          <Text style={[styles.resendText, { fontWeight: regularFont }]}>
            Resend code in {secondsLeft}s
          </Text>
        ) : (
          <Text style={styles.resendLink} onPress={resending ? undefined : handleResend}>
            {resending ? 'Resending...' : 'Resend code'}
          </Text>
        )}
      </View>
      </FadeSlideIn>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { paddingHorizontal: 20, paddingTop: space.lg },
  title: { fontSize: typeScale.title, color: colors.textPrimary, textAlign: 'center', marginBottom: space.xs },
  subtitle: { fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center', marginBottom: space.lg, lineHeight: 22 },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.lg },
  codeBox: {
    width: 44,
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    textAlign: 'center',
    fontSize: typeScale.heading,
    color: colors.textPrimary,
    backgroundColor: colors.inputBackground,
  },
  resendRow: { alignItems: 'center', marginTop: space.sm },
  resendText: { fontSize: typeScale.body, color: colors.textSecondary },
  resendLink: { fontSize: typeScale.body, color: colors.primary, fontWeight: fonts.semiBold, textDecorationLine: 'underline' },
});

export default withScreen(VerifyScreen, { top:true, bottom:true });
