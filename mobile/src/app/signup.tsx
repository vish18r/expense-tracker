import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import TextField from '../components/TextField';
import PasswordField from '../components/PasswordField';
import PhoneField from '../components/PhoneField';
import Checkbox from '../components/Checkbox';
import PrimaryButton from '../components/PrimaryButton';
import { register } from '../api/client';
import { colors } from '../theme/colors';
import { useFontFamily } from '../theme/FontContext';
import {
  validateConfirmPassword,
  validateEmail,
  validateMobile,
  validatePassword,
  validateRequired,
} from '../utils/validators';

export default function SignupScreen() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const titleFont = useFontFamily('Poppins_600SemiBold');
  const regularFont = useFontFamily('Poppins_400Regular');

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

  const canSubmit = termsAccepted;

  const handleSubmit = async () => {
    if (!termsAccepted) {
      Alert.alert('Please accept the Terms and Conditions and Privacy Policy.');
      return;
    }
    if (!validate()) return;

    setSubmitting(true);
    try {
      await register(firstName.trim(), lastName.trim(), email.trim(), mobile.trim(), password);
      router.push({ pathname: '/verify', params: { email: email.trim() } });
    } catch (e: any) {
      Alert.alert('Could not create account', e.message ?? 'Unknown error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={[styles.title, { fontFamily: titleFont }]}>Create Account</Text>

      <View style={styles.row}>
        <View style={styles.halfField}>
          <TextField
            label="First Name"
            helperText="As per Aadhaar ID"
            value={firstName}
            onChangeText={setFirstName}
            placeholder="Enter your first name"
            error={errors.firstName}
          />
        </View>
        <View style={styles.halfField}>
          <TextField
            label="Last Name / Surname"
            helperText="As per Aadhaar ID"
            value={lastName}
            onChangeText={setLastName}
            placeholder="Enter your last name / surname"
            error={errors.lastName}
          />
        </View>
      </View>

      <TextField
        label="Email ID"
        value={email}
        onChangeText={setEmail}
        placeholder="Enter your email id"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        error={errors.email}
        rightElement={
          <Text style={styles.verifyLink} onPress={handleSubmit}>
            Verify
          </Text>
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

      <Checkbox checked={termsAccepted} onToggle={() => setTermsAccepted((v) => !v)}>
        By continuing, you agree to Expense Tracker's{' '}
        <Text style={styles.link}>Terms and Conditions</Text> and <Text style={styles.link}>Privacy Policy.</Text>
      </Checkbox>

      <View style={{ height: 20 }} />

      <PrimaryButton
        label="Create Account"
        onPress={handleSubmit}
        disabled={!canSubmit}
        loading={submitting}
        variant="outline"
      />

      <View style={styles.footer}>
        <Text style={[styles.footerText, { fontFamily: regularFont }]}>
          Already have an account?{' '}
          <Text style={styles.loginLink} onPress={() => router.replace('/login')}>
            Log in
          </Text>
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 40 },
  title: { fontSize: 24, color: colors.navy, textAlign: 'center', marginBottom: 24 },
  row: { flexDirection: 'row', gap: 12 },
  halfField: { flex: 1 },
  verifyLink: { color: colors.green, fontSize: 13, textDecorationLine: 'underline', fontWeight: '600' },
  link: { color: '#1f6feb', textDecorationLine: 'underline' },
  errorText: { fontSize: 12, color: colors.red, marginTop: -10, marginBottom: 10 },
  footer: { marginTop: 20, alignItems: 'center' },
  footerText: { fontSize: 13, color: colors.charcoal },
  loginLink: { color: colors.red, textDecorationLine: 'underline' },
});
