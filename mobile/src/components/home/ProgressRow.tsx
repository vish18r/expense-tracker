import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { scale as typeScale } from '../../typography';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';

export function percentChange(now: number, previous: number) {
  if (previous === 0) return now > 0 ? 100 : 0;
  return Math.round(((now - previous) / previous) * 100);
}

function Metric({ label, value, change, color, pale }: { label: string; value: string; change: number; color: string; pale: string }) {
  const styles = useStyles(makeStyles);
  const up = change >= 0;
  return (
    <View style={styles.card} accessibilityLabel={`${label} ${value}, ${up ? 'up' : 'down'} ${Math.abs(change)} percent vs last month`}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color }]}>{value}</Text>
      <View style={[styles.chip, { backgroundColor: pale }]}>
        <Text style={[styles.chipText, { color }]}>{up ? '▲' : '▼'} {Math.abs(change)}% vs last month</Text>
      </View>
    </View>
  );
}

export default function ProgressRow({ income, expense, previousIncome, previousExpense }: { income: number; expense: number; previousIncome: number; previousExpense: number }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View>
      <Text style={styles.title} accessibilityRole="header">Progress this month</Text>
      <View style={styles.row}>
        <Metric label="Income" value={formatMoney(income)} change={percentChange(income, previousIncome)} color={colors.income} pale={colors.incomePale} />
        <Metric label="Expense" value={formatMoney(expense)} change={percentChange(expense, previousExpense)} color={colors.expense} pale={colors.trackBg} />
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  title: { fontSize: typeScale.heading, fontWeight: '700', color: c.textPrimary, marginTop: space.xs, marginBottom: space.xs },
  row: { flexDirection: 'row', gap: 12 },
  card: { flex: 1, backgroundColor: c.cardBg, borderRadius: 20, borderWidth: 1, borderColor: c.cardBorder, padding: space.sm, gap: 6 },
  label: { fontSize: typeScale.caption, fontWeight: '600', color: c.textSecondary },
  value: { fontSize: typeScale.heading, fontWeight: '700', fontVariant: ['tabular-nums'] },
  chip: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: space.xs, paddingVertical: 3, marginTop: space.xxs },
  chipText: { fontSize: typeScale.caption, fontWeight: '600' },
});
