import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import Overlay from '../ui/Overlay';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import TextField from '../components/TextField';
import FadeSlideIn from '../components/FadeSlideIn';
import PasswordField from '../components/PasswordField';
import PhoneField from '../components/PhoneField';
import Button from '../components/Button';
import { confirmEmailVerificationCode, register, sendEmailVerificationCode } from '../api/client';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';
import {
  validateConfirmPassword,
  validateEmail,
  validateMobile,
  validatePassword,
  validateRequired,
} from '../utils/validators';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

function SignupScreen() {
  const styles = useStyles(makeStyles);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);

  const [otpVisible, setOtpVisible] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpResending, setOtpResending] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(RESEND_SECONDS);
  const otpInputsRef = useRef<Array<ComponentRef<typeof TextInput> | null>>([]);
  const otpTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const titleFont = '600' as const;
  const regularFont = '400' as const;

  useEffect(() => {
    return () => {
      if (otpTimerRef.current) clearInterval(otpTimerRef.current);
    };
  }, []);

  const startOtpCountdown = () => {
    setOtpSecondsLeft(RESEND_SECONDS);
    if (otpTimerRef.current) clearInterval(otpTimerRef.current);
    otpTimerRef.current = setInterval(() => {
      setOtpSecondsLeft((s) => {
        if (s <= 1 && otpTimerRef.current) clearInterval(otpTimerRef.current);
        return Math.max(0, s - 1);
      });
    }, 1000);
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (emailVerified) setEmailVerified(false);
  };

  const validate = (): boolean => {
    const next = {
      firstName: validateRequired(firstName, 'First name'),
      lastName: validateRequired(lastName, 'Last name'),
      email: validateEmail(email),
      mobile: validateMobile(mobile),
      password: validatePassword(password),
      confirmPassword: validateConfirmPassword(password, confirmPassword),
    };
    setErrors(next);
    return Object.values(next).every((v) => v === null);
  };

  const handleVerifyEmail = async () => {
    const emailError = validateEmail(email);
    setErrors((prev) => ({ ...prev, email: emailError }));
    if (emailError) return;

    setSendingCode(true);
    try {
      await sendEmailVerificationCode(email.trim());
      setOtpDigits(Array(CODE_LENGTH).fill(''));
      setOtpError(null);
      setOtpVisible(true);
      startOtpCountdown();
    } catch (e: any) {
      Alert.alert('Could not send code', e.message ?? 'Unknown error');
    } finally {
      setSendingCode(false);
    }
  };

  const handleOtpDigitChange = (text: string, index: number) => {
    const value = text.replace(/[^0-9]/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = value;
    setOtpDigits(next);

    if (value && index < CODE_LENGTH - 1) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleConfirmOtp = async () => {
    const code = otpDigits.join('');
    if (code.length !== CODE_LENGTH) {
      setOtpError('Enter the full 6-digit code.');
      return;
    }
    setOtpVerifying(true);
    setOtpError(null);
    try {
      await confirmEmailVerificationCode(email.trim(), code);
      setEmailVerified(true);
      setOtpVisible(false);
    } catch {
      setOtpError('Invalid or expired code');
      setOtpDigits(Array(CODE_LENGTH).fill(''));
      otpInputsRef.current[0]?.focus();
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    setOtpResending(true);
    try {
      await sendEmailVerificationCode(email.trim());
      setOtpError(null);
      startOtpCountdown();
    } catch (e: any) {
      setOtpError(e.message ?? 'Could not resend code');
    } finally {
      setOtpResending(false);
    }
  };

  const handleCancelOtp = () => {
    setOtpVisible(false);
    setOtpError(null);
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setSubmitting(true);
    try {
      // Email OTP is optional: only a verified email is confirmed by the server; otherwise the account is created without it.
      const outcome = await register(firstName.trim(), lastName.trim(), email.trim(), mobile.trim(), password, undefined, !emailVerified);
      if (outcome.verified) {
        router.replace('/home');
      } else {
        router.push({ pathname: '/verify', params: { email: email.trim() } });
      }
    } catch (e: any) {
      Alert.alert('Could not create account', e.message ?? 'Unknown error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', paddingTop: 64, paddingHorizontal: 20 }}>
        <Text style={styles.tagline}>Spend smart, save more, life better</Text>
      </View>
      <FadeSlideIn style={styles.body}>
        <Text style={[styles.title, { fontWeight: titleFont }]}>Create Account</Text>
      </FadeSlideIn>

      <FadeSlideIn delay={120} style={styles.body}>
      <View style={styles.row}>
        <View style={styles.halfField}>
          <TextField
            label="First Name"
            value={firstName}
            onChangeText={setFirstName}
            placeholder="First name"
            error={errors.firstName}
          />
        </View>
        <View style={styles.halfField}>
          <TextField
            label="Last Name"
            value={lastName}
            onChangeText={setLastName}
            placeholder="Last name"
            error={errors.lastName}
          />
        </View>
      </View>

      <TextField
        label="Email ID"
        value={email}
        onChangeText={handleEmailChange}
        placeholder="Enter your email id"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        error={errors.email}
        rightElement={
          emailVerified ? (
            <Text style={styles.verifiedLabel}>Verified ✓</Text>
          ) : (
            <Text style={styles.verifyLink} onPress={sendingCode ? undefined : handleVerifyEmail}>
              {sendingCode ? 'Sending…' : 'Verify'}
            </Text>
          )
        }
      />

      <PhoneField value={mobile} onChangeText={setMobile} error={errors.mobile} />

      <View style={styles.row}>
        <View style={styles.halfField}>
          <PasswordField label="Create Password" value={password} onChangeText={setPassword} />
          {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
        </View>
        <View style={styles.halfField}>
          <PasswordField
            label="Confirm Password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirm your password"
          />
          {errors.confirmPassword ? <Text style={styles.errorText}>{errors.confirmPassword}</Text> : null}
        </View>
      </View>


      <View style={styles.footer}>
        <Text numberOfLines={1} style={[styles.footerText, { fontWeight: regularFont }]}>
          Already have an account?{' '}
          <Text style={styles.loginLink} onPress={() => router.replace('/login')}>
            Log in
          </Text>
        </Text>
      </View>

      <View style={{ marginTop: 20 }}>
        <Button
          label="Create Account"
          onPress={handleSubmit}
          loading={submitting}
          variant="outline"
        />
      </View>
      </FadeSlideIn>

      <Overlay visible={otpVisible} transparent animationType="fade" onRequestClose={handleCancelOtp}>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={styles.modalBackdrop}>
          <ScrollView style={{flexGrow:0,width:'100%'}} keyboardShouldPersistTaps="handled">
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, { fontWeight: titleFont }]}>Enter verification code</Text>
            <Text style={[styles.modalSubtitle, { fontWeight: regularFont }]}>
              Code sent to {email}
            </Text>

            <View style={styles.codeRow}>
              {otpDigits.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(el) => {
                    otpInputsRef.current[index] = el;
                  }}
                  value={digit}
                  onChangeText={(text) => handleOtpDigitChange(text, index)}
                  onKeyPress={({ nativeEvent }) => handleOtpKeyPress(nativeEvent.key, index)}
                  keyboardType="number-pad"
                  maxLength={1}
                  style={[styles.codeBox, otpError && styles.codeBoxError]}
                />
              ))}
            </View>

            {otpError ? <Text style={styles.otpErrorText}>{otpError}</Text> : null}

            <Button label="Verify" onPress={handleConfirmOtp} loading={otpVerifying} variant="solid" />

            <View style={styles.resendRow}>
              {otpSecondsLeft > 0 ? (
                <Text style={[styles.resendText, { fontWeight: regularFont }]}>
                  Resend code in {otpSecondsLeft}s
                </Text>
              ) : (
                <Text style={styles.resendLink} onPress={otpResending ? undefined : handleResendOtp}>
                  {otpResending ? 'Resending...' : 'Resend code'}
                </Text>
              )}
            </View>

            <Text style={styles.modalCancel} onPress={handleCancelOtp}>
              Cancel
            </Text>
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Overlay>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: space.lg },
  body: { paddingHorizontal: 20, paddingTop: space.xs },
  title: { fontSize: typeScale.title, color: colors.textPrimary, textAlign: 'center', marginBottom: space.xxs, marginTop: 0 },
  tagline: { fontSize: typeScale.heading, color: colors.primary, textAlign: 'center', fontWeight: '600' },
  row: { flexDirection: 'row', gap: 12 },
  halfField: { flex: 1 },
  verifyLink: { color: colors.primary, fontSize: typeScale.caption, textDecorationLine: 'underline', fontWeight: fonts.semiBold },
  verifiedLabel: { color: colors.income, fontSize: typeScale.caption, fontWeight: fonts.semiBold },
  link: { color: colors.primary, textDecorationLine: 'underline' },
  errorText: { fontSize: typeScale.caption, color: colors.expense, marginTop: -8, marginBottom: 12 },
  footer: { marginTop: space.md, alignItems: 'center', alignSelf: 'stretch' },
  footerText: { fontSize: typeScale.body, color: colors.textSecondary },
  loginLink: { color: colors.primary, textDecorationLine: 'underline' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: space.md,
  },
  modalCard: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.md, width: '100%' },
  modalTitle: { fontSize: typeScale.heading, color: colors.textPrimary, textAlign: 'center', marginBottom: space.xs },
  modalSubtitle: { fontSize: typeScale.caption, color: colors.textSecondary, textAlign: 'center', marginBottom: space.md },
  modalCancel: { fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center', marginTop: space.sm },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: space.md },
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
  resendText: { fontSize: typeScale.caption, color: colors.textSecondary },
  resendLink: { fontSize: typeScale.caption, color: colors.primary, fontWeight: fonts.semiBold, textDecorationLine: 'underline' },
  codeBoxError: { borderColor: colors.expense },
  otpErrorText: { fontSize: typeScale.caption, color: colors.expense, textAlign: 'center', marginBottom: 12 },
});

export default withScreen(SignupScreen, { top:true, bottom:true });
