import { useCallback, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import TextField from '../components/TextField';
import PasswordField from '../components/PasswordField';
import PrimaryButton from '../components/PrimaryButton';
import { getServerAddress, login, setServerAddress } from '../api/client';
import { colors } from '../theme/colors';
import { useFontFamily } from '../theme/FontContext';

// TODO: replace this placeholder with the real Expense Tracker logo file once provided.
const LOGO_PLACEHOLDER = require('../../assets/icon.png');

export default function LoginScreen() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverAddress, setServerAddressInput] = useState('');

  const titleFont = useFontFamily('Poppins_600SemiBold');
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
    setLoading(true);
    try {
      await login(identifier.trim(), password);
      router.replace('/home');
    } catch (e: any) {
      Alert.alert('Login failed', e.message ?? 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Image source={LOGO_PLACEHOLDER} style={styles.logo} resizeMode="contain" />
      <Text style={[styles.title, { fontFamily: titleFont }]}>Login</Text>

      <TextField
        label="Mobile Number/Email Id"
        value={identifier}
        onChangeText={setIdentifier}
        placeholder="Enter your mobile number/email id"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <PasswordField label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" />

      <View style={styles.forgotRow}>
        <Text
          style={[styles.forgotText, { fontFamily: regularFont }]}
          onPress={() => router.push('/forgot')}
        >
          Forgot Password?
        </Text>
      </View>

      <PrimaryButton label="Login" onPress={handleLogin} disabled={!canSubmit} loading={loading} variant="solid" />

      <View style={styles.footer}>
        <Text style={[styles.footerText, { fontFamily: regularFont }]}>
          New to Expense Tracker?{' '}
          <Text style={styles.signupLink} onPress={() => router.replace('/signup')}>
            Sign up
          </Text>
        </Text>
      </View>

      <View style={{ marginTop: 20 }}>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 48 },
  logo: { width: 72, height: 72, alignSelf: 'center', marginBottom: 16 },
  title: { fontSize: 24, color: colors.navy, textAlign: 'center', marginBottom: 24 },
  forgotRow: { alignItems: 'flex-end', marginBottom: 16, marginTop: -4 },
  forgotText: { fontSize: 13, color: colors.helperGrey },
  footer: { marginTop: 20, alignItems: 'center' },
  sectionTitle: { fontSize: 14, color: colors.navy, marginTop: 28, marginBottom: 8 },
  hint: { fontSize: 11, color: colors.helperGrey, marginTop: -6 },
  footerText: { fontSize: 13, color: colors.charcoal },
  signupLink: { color: colors.red, textDecorationLine: 'underline' },
});
