import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import PressableScale from '../../ui/PressableScale';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import type { BudgetStatus } from '../../api/budgets';


export default function BudgetCard({ budget }: { budget: BudgetStatus }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const pct = Math.min(100, Math.max(0, budget.percentUsed));
  const bad = budget.atRisk || budget.percentUsed >= 100;
  const tint = bad ? colors.expense : colors.primary;
  return (
    <PressableScale accessibilityRole="button" onPress={() => router.push('/budget-planner')} style={styles.card} accessibilityLabel={`${budget.category} budget ${Math.round(budget.percentUsed)} percent used. Open budget planner`}>
      <View style={styles.top}>
        <Text style={styles.title}>{budget.category} budget</Text>
        <Text style={[styles.pct, { color: tint }]}>{Math.round(budget.percentUsed)}%</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: tint }]} />
      </View>
      <Text style={styles.sub}>
        {formatMoney(budget.spent)} of {formatMoney(budget.monthlyLimit)} ·{' '}
        {budget.remaining >= 0 ? `${formatMoney(budget.remaining)} left` : `${formatMoney(Math.abs(budget.remaining))} over`}
      </Text>
    </PressableScale>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  card: { backgroundColor: colors.cardBg, borderRadius: 20, padding: space.sm, marginTop: 14 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: typeScale.body, fontWeight: '700', color: colors.textPrimary },
  pct: { fontSize: typeScale.body, fontWeight: '800' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.trackBg, marginTop: 10, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  sub: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xs },
});
