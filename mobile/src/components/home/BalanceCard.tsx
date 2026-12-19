import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import AnimatedNumber from '../../ui/AnimatedNumber';
import PressableScale from '../../ui/PressableScale';

type Props = { balance: number; income: number; expense: number; monthTitle: string; onPressMonth: () => void };

export default function BalanceCard({ balance, income, expense, monthTitle, onPressMonth }: Props) {
  const [hidden, setHidden] = useState(false);
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View>
      <View style={styles.card}>
        <View style={styles.topRow}>
          <Text style={styles.label}>Available Balance</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel={`Month, ${monthTitle}. Change month`} onPress={onPressMonth} style={styles.monthPill}>
            <Text style={styles.monthText}>{monthTitle}</Text>
            <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
          </PressableScale>
        </View>
        <View style={styles.amountRow}>
          {hidden ? (
            <Text style={styles.amount} accessibilityLabel="Balance hidden">₹ ••••••</Text>
          ) : (
            <AnimatedNumber value={balance} format={formatMoney} style={styles.amount} numberOfLines={1} adjustsFontSizeToFit />
          )}
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show balance' : 'Hide balance'}
            onPress={() => setHidden((h) => !h)}
            style={styles.eye}
          >
            <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.textSecondary} />
          </PressableScale>
        </View>
      </View>
      <View style={styles.tiles}>
        <Tile icon="arrow-down" tint={colors.income} pale={colors.incomePale} label="Income" value={hidden ? '••••' : formatMoney(income)} />
        <Tile icon="arrow-up" tint={colors.expense} pale={colors.expensePale} label="Expenses" value={hidden ? '••••' : formatMoney(expense)} />
      </View>
    </View>
  );
}

function Tile({ icon, tint, pale, label, value }: { icon: 'arrow-down' | 'arrow-up'; tint: string; pale: string; label: string; value: string }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.tile}>
      <View style={[styles.tileCircle, { backgroundColor: pale }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.tileLabel}>{label}</Text>
        <Text style={[styles.tileValue, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  card: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, marginTop: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  monthPill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 8 },
  monthText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  amount: { color: colors.textPrimary, fontSize: 36, fontWeight: '800', flex: 1 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', gap: 8, backgroundColor: colors.card, paddingHorizontal: 8, paddingBottom: 8, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.background, borderRadius: 14, padding: 14 },
  tileCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { color: colors.textSecondary, fontSize: 11 },
  tileValue: { color: colors.textPrimary, fontSize: 15, fontWeight: '700', marginTop: 2 },
});
