import { StyleSheet, View } from 'react-native';
import Chip from '../../ui/Chip';
import { space } from '../../ui/designTokens';
import { RANGES, type InsightRange } from '../../utils/chartBuckets';
import { haptic } from '../../ui/motion';

export default function RangeChips({ value, onChange }: { value: InsightRange; onChange: (r: InsightRange) => void }) {
  return (
    <View style={styles.row}>
      {RANGES.map((r) => (
        <Chip
          key={r}
          label={r}
          selected={r === value}
          style={styles.chip}
          onPress={() => {
            if (r !== value) {
              haptic.light();
              onChange(r);
            }
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.xs },
  chip: { flex: 1, paddingHorizontal: space.xxs },
});
