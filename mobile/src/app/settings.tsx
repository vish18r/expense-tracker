import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, Pressable } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { clearToken, getServerAddress, isLoggedIn, setServerAddress } from '../api/client';

export default function SettingsScreen() {
  const [serverAddress, setServerAddressInput] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);

  const load = useCallback(async () => {
    const [addr, logged] = await Promise.all([getServerAddress(), isLoggedIn()]);
    setServerAddressInput(addr);
    setLoggedIn(logged);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const saveServerAddress = async (value: string) => {
    setServerAddressInput(value);
    await setServerAddress(value);
  };

  const handleLogout = async () => {
    await clearToken();
    router.replace('/login');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>Server</Text>
      <Text style={styles.label}>Server address</Text>
      <TextInput
        value={serverAddress}
        onChangeText={saveServerAddress}
        placeholder="http://10.0.2.2:8080"
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
      <Text style={styles.hint}>
        Use http://10.0.2.2:8080 for the Android emulator, or your computer's local IP (e.g.
        http://192.168.1.23:8080) for a real phone on the same WiFi.
      </Text>

      <Text style={styles.sectionTitle}>Account</Text>
      {loggedIn ? (
        <View>
          <Text style={styles.statusText}>You are logged in and synced with the server.</Text>
          <Pressable onPress={handleLogout} style={({ pressed }) => [styles.dangerBtn, pressed && styles.pressed]}>
            <Text style={styles.dangerText}>Log out</Text>
          </Pressable>
        </View>
      ) : (
        <View>
          <Text style={styles.statusText}>You are not logged in.</Text>
          <Pressable onPress={() => router.push('/login')} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>Go to login</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111', marginTop: 16, marginBottom: 8 },
  label: { fontSize: 13, color: '#57606a', marginBottom: 4 },
  hint: { fontSize: 12, color: '#8b949e', marginTop: 6 },
  statusText: { fontSize: 14, color: '#57606a', marginBottom: 12 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    color: '#111',
    marginBottom: 8,
  },
  primaryBtn: {
    backgroundColor: '#1f6feb',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  dangerBtn: {
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cf222e',
  },
  dangerText: { color: '#cf222e', fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
