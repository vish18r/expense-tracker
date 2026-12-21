import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';

type Props = {
  onAddNow: () => void;
  onDismiss: () => void;
};

export default function ReminderBanner({ onAddNow, onDismiss }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [opacity]);

  return (
    <Animated.View style={[styles.banner, { opacity }]}>
      <View style={styles.head}>
        <View style={styles.iconWrap}>
          <Ionicons name="time-outline" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>No entries yet today</Text>
          <Text style={styles.body}>
            Take 30 seconds to add what you spent. Your summary stays accurate when you log it the same day.
          </Text>
        </View>
        <Pressable onPress={onDismiss} style={styles.closeButton} hitSlop={8}>
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>
      <View style={styles.actions}>
        <Pressable onPress={onAddNow} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>Add now</Text>
        </Pressable>
        <Pressable onPress={onDismiss} hitSlop={8} style={styles.laterBtn}>
          <Text style={styles.laterText}>Later</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  banner: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  closeButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: colors.textSecondary, fontSize: 20, fontFamily: fonts.medium },
  title: { color: colors.textPrimary, fontSize: 15, fontFamily: fonts.semiBold, marginTop: 2 },
  body: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.regular, lineHeight: 19, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingLeft: 52 },
  primaryButton: { backgroundColor: colors.primaryButton, borderRadius: 16, minHeight: 40, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: colors.onPrimary, fontFamily: fonts.semiBold, fontSize: 13 },
  laterBtn: { minHeight: 40, justifyContent: 'center' },
  laterText: { color: colors.textSecondary, fontSize: 13, fontFamily: fonts.semiBold },
});
