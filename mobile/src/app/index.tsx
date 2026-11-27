import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { isLoggedIn } from '../api/client';

export default function LaunchGate() {
  useEffect(() => {
    (async () => {
      const loggedIn = await isLoggedIn();
      router.replace(loggedIn ? '/home' : '/login');
    })();
  }, []);

  return (
    <View style={styles.screen}>
      <ActivityIndicator size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa', justifyContent: 'center', alignItems: 'center' },
});
