import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  onAddNow: () => void;
  onDismiss: () => void;
};

export default function ReminderBanner({ onAddNow, onDismiss }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [opacity]);

  return (
    <Animated.View style={[styles.banner, { opacity }]}>
      <Pressable onPress={onDismiss} style={styles.closeButton} hitSlop={8}>
        <Text style={styles.closeText}>×</Text>
      </Pressable>
      <Text style={styles.title}>No entries yet today</Text>
      <Text style={styles.body}>
        Take 30 seconds to add what you spent. Your summary stays accurate when you log it the same day.
      </Text>
      <View style={styles.actions}>
        <Pressable onPress={onAddNow} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>Add now</Text>
        </Pressable>
        <Pressable onPress={onDismiss} hitSlop={8}>
          <Text style={styles.laterText}>Later</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#2A2A2A',
    borderLeftWidth: 4,
    borderLeftColor: '#1F6FEB',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  closeButton: { position: 'absolute', top: 8, right: 10 },
  closeText: { color: '#A0A0A0', fontSize: 18, fontWeight: '600' },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginBottom: 4, paddingRight: 20 },
  body: { color: '#A0A0A0', fontSize: 14, lineHeight: 19 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12 },
  primaryButton: { backgroundColor: '#1F6FEB', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 16 },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  laterText: { color: '#A0A0A0', fontSize: 13, fontWeight: '600' },
});
