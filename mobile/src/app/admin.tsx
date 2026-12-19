import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AdminScreen from '../components/admin/AdminScreen';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

const SECTIONS: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; href: string }[] = [
  { icon: 'list-outline', title: 'Ledger', sub: 'All entries, filters, reverse an entry', href: '/admin-ledger' },
  { icon: 'bar-chart-outline', title: 'Summary', sub: 'Daily and monthly totals by type and staff', href: '/admin-summary' },
  { icon: 'people-outline', title: 'Users', sub: 'Add staff, disable, reset password, delete', href: '/admin-users' },
  { icon: 'document-text-outline', title: 'Audit log', sub: 'Who did what, and when', href: '/admin-audit' },
];

export default function AdminHub() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <AdminScreen title="Admin" backTo="/home">
      <View style={styles.list}>
        {SECTIONS.map((s) => (
          <PressableScale
            key={s.href}
            accessibilityRole="button"
            accessibilityLabel={`${s.title}. ${s.sub}`}
            onPress={() => {
              haptic.light();
              router.push(s.href as '/admin-ledger');
            }}
            style={styles.card}
          >
            <View style={styles.icon}>
              <Ionicons name={s.icon} size={22} color={colors.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{s.title}</Text>
              <Text style={styles.cardSub}>{s.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </PressableScale>
        ))}
      </View>
    </AdminScreen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  list: { padding: 16, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, padding: 14, borderRadius: 16, backgroundColor: colors.card },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  cardSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
