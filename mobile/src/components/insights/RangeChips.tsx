import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/colors';
import { haptic } from '../../ui/motion';
import { RANGES, type InsightRange } from '../../utils/chartBuckets';

export default function RangeChips({ value, onChange }: { value: InsightRange; onChange: (r: InsightRange) => void }) {
  return (
    <View style={styles.row}>
      {RANGES.map((r) => (
        <Pressable
          key={r}
          accessibilityRole="button"
          accessibilityLabel={`Range ${r}`}
          accessibilityState={{ selected: r === value }}
          onPress={() => {
            if (r !== value) {
              haptic.light();
              onChange(r);
            }
          }}
          style={[styles.chip, r === value && styles.chipActive]}
        >
          <Text style={[styles.text, r === value && styles.textActive]}>{r}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.trackBg, borderRadius: 24, padding: 4 },
  chip: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  chipActive: { backgroundColor: colors.primaryButton },
  text: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  textActive: { color: colors.onPrimary },
});
