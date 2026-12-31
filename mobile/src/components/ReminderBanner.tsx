import {actionSurface} from '../theme';
import {scale as typeScale} from '../typography';
import { space } from '../ui/designTokens';
import { AppText as Text } from '../ui/AppText';
import FadeSlideIn from './FadeSlideIn';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
  return (
    <FadeSlideIn style={styles.banner}>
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
    </FadeSlideIn>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  banner: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 20,
    padding: space.sm,
    marginBottom: space.sm,
    gap: 12,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  closeButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: colors.textSecondary, fontSize: typeScale.heading, fontWeight: fonts.medium },
  title: { color: colors.textPrimary, fontSize: typeScale.body, fontWeight: fonts.semiBold, marginTop: 2 },
  body: { color: colors.textSecondary, fontSize: typeScale.caption, fontWeight: fonts.regular, lineHeight: 19, marginTop: space.xxs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: 52 },
  primaryButton: { ...actionSurface(colors), borderRadius: 16, minHeight: 40, paddingHorizontal: space.sm, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: colors.blackTheme ? colors.textPrimary : colors.onPrimary, fontWeight: fonts.semiBold, fontSize: typeScale.caption },
  laterBtn: { minHeight: 40, justifyContent: 'center' },
  laterText: { color: colors.textSecondary, fontSize: typeScale.caption, fontWeight: fonts.semiBold },
});
