import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import { CoinMark } from '../../ui/Logo';
import PressableScale from '../../ui/PressableScale';

type Props = { initials: string; unread: boolean; pending?: number; onMenu?: () => void };

export default function HomeHeader({ unread, pending = 0, onMenu }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.row}>
      <View style={styles.brand}>
        {onMenu ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            onPress={onMenu}
            style={styles.iconBtn}
          >
            <Ionicons name="menu" size={24} color={colors.textPrimary} />
          </PressableScale>
        ) : null}
        <CoinMark size={36} />
        <Text style={styles.name} accessibilityRole="header">Expense Tracker</Text>
      </View>
      <View style={styles.actions}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Scan a receipt"
          onPress={() => router.push('/scan-receipt')}
          style={styles.iconBtn}
        >
          <Ionicons name="scan-outline" size={22} color={colors.textPrimary} />
        </PressableScale>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={pending > 0 ? `${pending} captured payments to review` : unread ? 'Notifications, unread' : 'Notifications'}
          onPress={() => router.push(pending > 0 ? '/import-notifications' : '/notifications')}
          style={styles.iconBtn}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
          {pending > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{pending > 9 ? '9+' : pending}</Text>
            </View>
          ) : unread ? (
            <View style={styles.dot} />
          ) : null}
        </PressableScale>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { color: colors.textPrimary, fontSize: 18, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 11, right: 12, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.expense, borderWidth: 1.5, borderColor: colors.primary },
  badge: { position: 'absolute', top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.expense, borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.primaryDark, fontWeight: '800', fontSize: 15 },
});
