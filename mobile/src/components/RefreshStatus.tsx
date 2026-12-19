import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSyncStatus } from '../useSyncStatus';
import { formatUpdatedAgo } from '../pullRefresh';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

/** Shows the real reason when the last pull-to-refresh failed, otherwise "Updated just now" style text. */
export default function RefreshStatus({ error }: { error: string | null }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const snap = useSyncStatus();
  if (error) {
    return (
      <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Ionicons name="alert-circle-outline" size={18} color={colors.expense} />
        <Text style={styles.bannerText}>{`Couldn't refresh: ${error}`}</Text>
      </View>
    );
  }
  const label = formatUpdatedAgo(snap.lastSyncedAt, Date.now());
  if (!label) return null;
  return <Text style={styles.updated}>{label}</Text>;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  bannerText: { flex: 1, color: colors.textPrimary, fontSize: 13 },
  updated: { color: colors.textSecondary, fontSize: 12, marginBottom: 8, textAlign: 'right' },
});
