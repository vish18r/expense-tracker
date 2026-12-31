import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { StyleSheet, View } from 'react-native';
import { useStyles, useTheme } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import { formatMoney } from '../../format';
import type { ChatCard } from '../../api/ai';

const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' && v ? v : fallback);

function CategoryRows({ rows }: { rows: ChatCard['rows'] }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card}>
      {rows.map((r, i) => {
        const percent = Math.max(0, Math.min(100, num(r.percent)));
        const amount = num(r.amount);
        return (
          <View key={`${str(r.name ?? r.category)}-${i}`} style={styles.catRow}>
            <View style={styles.catTop}>
              <Text style={styles.catName} numberOfLines={1}>{str(r.name ?? r.category, 'Other')}</Text>
              <Text style={styles.catAmount}>{formatMoney(amount)}</Text>
            </View>
            <View style={styles.track} accessibilityLabel={`${percent} percent`}>
              <View style={[styles.fill, { width: `${amount > 0 ? Math.max(percent, 2) : 0}%` }]} />
            </View>
            <Text style={styles.catPercent}>{Math.round(percent)}%</Text>
          </View>
        );
      })}
    </View>
  );
}

function ComparisonRows({ rows }: { rows: ChatCard['rows'] }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card}>
      {rows.map((r, i) => {
        const change = num(r.change);
        const pct = r.changePercent == null ? null : num(r.changePercent);
        // For spending, more than before is bad (expense color), less is good (income color).
        const color = change > 0 ? colors.expense : change < 0 ? colors.income : colors.textSecondary;
        const sign = change > 0 ? '+' : change < 0 ? '-' : '';
        return (
          <View key={`${str(r.name)}-${i}`} style={styles.cmpRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.catName} numberOfLines={1}>{str(r.name, 'Total')}</Text>
              <Text style={styles.cmpSub}>{formatMoney(num(r.previous))} → {formatMoney(num(r.current))}</Text>
            </View>
            <Text style={[styles.cmpChange, { color }]}>
              {sign}{formatMoney(Math.abs(change))}{pct == null ? '' : ` (${sign}${Math.abs(Math.round(pct))}%)`}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export default function ReplyCards({ cards }: { cards: ChatCard[] }) {
  return (
    <>
      {cards.map((c, i) => {
        if (c.type === 'categories') return <CategoryRows key={i} rows={c.rows} />;
        if (c.type === 'comparison') return <ComparisonRows key={i} rows={c.rows} />;
        return null;
      })}
    </>
  );
}

// Inner cards sit on the Ayra bubble, so they use the surface token with a hairline border.
const makeStyles = (colors: Palette) => StyleSheet.create({
  card: { marginTop: space.xs, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 16, padding: 12, gap: 12 },
  catRow: { gap: space.xxs },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs },
  catName: { flexShrink: 1, fontWeight: fonts.medium, color: colors.textPrimary, fontSize: typeScale.caption },
  catAmount: { fontWeight: fonts.semiBold, color: colors.textPrimary, fontSize: typeScale.caption, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.primaryPale, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  catPercent: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.small, alignSelf: 'flex-end' },
  cmpRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  cmpSub: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.small, marginTop: 1 },
  cmpChange: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, fontVariant: ['tabular-nums'] },
});
