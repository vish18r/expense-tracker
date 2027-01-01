import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import { ScrollView } from 'react-native';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import TextField from '../components/TextField';
import Button from '../components/Button';
import AuthHeaderBand from '../components/AuthHeaderBand';
import FadeSlideIn from '../components/FadeSlideIn';
import { forgotPassword } from '../api/client';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

function ForgotPasswordScreen() {
  const styles = useStyles(makeStyles);
  const [identifier, setIdentifier] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const titleFont = '600' as const;
  const regularFont = '400' as const;

  const handleSubmit = async () => {
    if (!identifier.trim()) {
      Alert.alert('Enter your email or mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const message = await forgotPassword(identifier.trim());
      setSent(true);
      Alert.alert('Temporary password sent', message, [
        { text: 'Go to sign in', onPress: () => router.replace('/login') },
      ]);
    } catch (e: any) {
      Alert.alert('Something went wrong', e.message ?? 'Unknown error');
    } finally {
      setSubmitting(false);
    }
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
      <Text style={[styles.title, { fontWeight: titleFont }]}>Forgot Password</Text>
      <Text style={[styles.subtitle, { fontWeight: regularFont }]}>
        Enter your email or mobile number and we'll send you a reset link.
      </Text>

      <TextField
        label="Mobile Number/Email Id"
        value={identifier}
        onChangeText={setIdentifier}
        placeholder="Enter your mobile number/email id"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <Button label="Send reset link" onPress={handleSubmit} loading={submitting} variant="solid" />

      {sent ? (
        <Text style={[styles.sentText, { fontWeight: regularFont }]}>
          If an account exists for that identifier, a reset link has been sent.
        </Text>
      ) : null}

      <Text style={styles.backLink} onPress={() => router.replace('/login')}>
        Back to login
      </Text>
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
  sentText: { fontSize: typeScale.caption, color: colors.income, textAlign: 'center', marginTop: space.sm },  backLink: { fontSize: typeScale.body, color: colors.primary, textAlign: 'center', marginTop: space.md, textDecorationLine: 'underline' },
});

export default withScreen(ForgotPasswordScreen, { top:true, bottom:true });
