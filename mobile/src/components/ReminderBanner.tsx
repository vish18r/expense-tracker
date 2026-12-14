import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';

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
    backgroundColor: colors.cardDarkSoft,
    borderLeftWidth: 4,
    borderLeftColor: colors.primaryButton,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  closeButton: { position: 'absolute', top: 8, right: 10 },
  closeText: { color: colors.textOnDarkMuted, fontSize: 18, fontWeight: '600' },
  title: { color: colors.white, fontSize: 16, fontWeight: '700', marginBottom: 4, paddingRight: 20 },
  body: { color: colors.textOnDarkMuted, fontSize: 14, lineHeight: 19 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12 },
  primaryButton: { backgroundColor: colors.primaryButton, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 16 },
  primaryButtonText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  laterText: { color: colors.textOnDarkMuted, fontSize: 13, fontWeight: '600' },
});
