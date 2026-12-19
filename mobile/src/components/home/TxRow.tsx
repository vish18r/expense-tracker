import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Transaction } from '../../db';
import { formatMoney } from '../../format';
import CategoryGlyph from '../../ui/CategoryGlyph';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';
import { categoryStyle } from '../../categoryStyle';
import { formatDayLabel } from '../../utils/groupByDay';
import { openRename, usePayeeNames } from '../../payeeStore';
import { displayNameFor } from '../../utils/payee';

type Props = { transaction: Transaction; showDate?: boolean; onLongPress?: (t: Transaction) => void };

function TxRow({ transaction: t, showDate = true, onLongPress }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const income = t.type === 'income';
  const names = usePayeeNames();
  const title = t.note ? displayNameFor(t.note, names) : t.category;
  const subtitle = showDate ? `${t.payment} · ${formatDayLabel(t.date)}` : t.payment;
  const catStyle = categoryStyle(t.category);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${income ? 'income' : 'expense'} ${formatMoney(t.amount)}`}
      onPress={() => router.push({ pathname: '/transaction-details', params: { id: String(t.id) } })}
      onLongPress={onLongPress ? () => onLongPress(t) : undefined}
      style={styles.row}
    >
      <View style={[styles.circle, { backgroundColor: catStyle.color }]}>
        <CategoryGlyph name={t.category} size={20} color={catStyle.onColor} />
      </View>
      <View style={styles.mid}>
        <Text
          style={styles.title}
          numberOfLines={1}
          onLongPress={t.note ? () => openRename(t.note) : undefined}
          accessibilityHint={t.note ? 'Long press to rename this payee' : undefined}
        >
          {title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>{t.category} · {subtitle}</Text>
      </View>
      <Text style={[styles.amount, { color: income ? colors.income : colors.textPrimary }]}>
        {income ? '+' : '-'}
        {formatMoney(t.amount)}
      </Text>
    </PressableScale>
  );
}

export default memo(TxRow);

const makeStyles = (colors: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8, backgroundColor: colors.cardBg },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  icon: { fontSize: 20 },
  mid: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', marginLeft: 8 },
});
