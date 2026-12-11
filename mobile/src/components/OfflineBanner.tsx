import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSyncStatus } from '../useSyncStatus';

/** Shows "Offline, N changes waiting" when there are unsynced local changes and the server can't be reached. */
export default function OfflineBanner() {
  const { state, pendingCount } = useSyncStatus();
  const insets = useSafeAreaInsets();
  if (pendingCount === 0 || (state !== 'offline' && state !== 'error')) return null;
  return (
    <Animated.View
      entering={FadeInUp.duration(250)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.banner, { paddingTop: insets.top + 6 }]}
      accessibilityRole="alert"
    >
      <Text style={styles.text}>{`Offline, ${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting`}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: '#3A3A3A', paddingBottom: 6, paddingHorizontal: 12, alignItems: 'center' },
  text: { color: '#fff', fontSize: 12, fontWeight: '600' },
});
