import { useCallback, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import TextField from '../components/TextField';
import FadeSlideIn from '../components/FadeSlideIn';
import PasswordField from '../components/PasswordField';
import PrimaryButton from '../components/PrimaryButton';
import { getServerAddress, login, setServerAddress } from '../api/client';
import { colors } from '../theme/colors';
import { useFontFamily } from '../theme/FontContext';

export default function LoginScreen() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverAddress, setServerAddressInput] = useState('');

  const titleFont = useFontFamily('Poppins_700Bold');
  const regularFont = useFontFamily('Poppins_400Regular');

  useFocusEffect(
    useCallback(() => {
      getServerAddress().then(setServerAddressInput);
    }, []),
  );

  const saveServerAddress = async (value: string) => {
    setServerAddressInput(value);
    await setServerAddress(value);
  };

  const canSubmit = identifier.trim().length > 0 && password.length > 0;

  const handleLogin = async () => {
    if (!canSubmit) return;
    setError(null);
    setLoading(true);
    try {
      await login(identifier.trim(), password);
      router.replace('/home');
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
          <View style={styles.column}>
            <FadeSlideIn>
              {/* TODO: replace with the real Nextenti logo once it's sent over */}
              <Image source={require('../../assets/header-logo.png')} style={styles.logo} resizeMode="contain" />
              <Text style={[styles.title, { fontFamily: titleFont }]}>Login</Text>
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
                />
              </View>

              <PasswordField label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" />

              <View style={styles.forgotRow}>
                <Text style={[styles.forgotText, { fontFamily: regularFont }]} onPress={() => router.push('/forgot')}>
                  Forgot Password?
                </Text>
              </View>

              <PrimaryButton label="Login" onPress={handleLogin} disabled={!canSubmit} loading={loading} variant="solid" />

              {error ? <Text style={[styles.errorText, { fontFamily: regularFont }]}>{error}</Text> : null}

              <View style={styles.footer}>
                <Text style={[styles.footerText, { fontFamily: regularFont }]}>
                  New to Expense Tracker?{' '}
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
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24 },
  column: { width: '100%', maxWidth: 420 },
  logo: { width: 72, height: 72, alignSelf: 'center', marginBottom: 8 },
  title: { fontSize: 28, color: colors.navy, textAlign: 'center', marginTop: 32, marginBottom: 8 },
  fieldSpacer: { marginBottom: 6 },
  input: { height: 52, borderRadius: 8, paddingHorizontal: 16, fontSize: 16 },
  forgotRow: { alignItems: 'flex-end', marginTop: -6, marginBottom: 20 },
  forgotText: { fontSize: 14, color: colors.mutedGrey },
  errorText: { fontSize: 13, color: colors.red, textAlign: 'center', marginTop: 10 },
  footer: { marginTop: 24, alignItems: 'center' },
  hint: { fontSize: 11, color: colors.helperGrey, marginTop: -6 },
  footerText: { fontSize: 13, color: colors.charcoal },
  signupLink: { color: colors.red, textDecorationLine: 'underline' },
  devServerBlock: { marginTop: 20 },
});
