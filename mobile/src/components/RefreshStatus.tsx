import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSyncStatus } from '../useSyncStatus';
import { formatUpdatedAgo } from '../pullRefresh';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';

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
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  bannerText: { flex: 1, color: colors.textPrimary, fontSize: 13, fontFamily: fonts.medium },
  updated: { color: colors.textSecondary, fontSize: 12, fontFamily: fonts.regular, marginBottom: 8, textAlign: 'right' },
});
