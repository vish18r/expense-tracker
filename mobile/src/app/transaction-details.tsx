import {actionSurface} from '../theme';
import {scale as typeScale} from '../typography';
import { space } from '../ui/designTokens';
import { AppText as Text } from '../ui/AppText';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import { useCallback, useState } from 'react';
import { Alert, Image, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  deleteTransaction,
  findDuplicateGroup,
  getTransaction,
  monthSummary,
  softDeleteTransactions,
  type DuplicateRef,
  type MonthSummary,
  type Transaction,
} from '../db';
import { mergeTransactionsOnServer } from '../api/payees';
import { openRename, usePayeeNames } from '../payeeStore';
import { displayNameFor } from '../utils/payee';
import { formatMoney, monthLabel } from '../format';
import CategoryGlyph from '../ui/CategoryGlyph';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import { formatDayLabel } from '../utils/groupByDay';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import Button from '../components/Button';
import { Card } from '../ui/kit';
import { haptic } from '../ui/motion';

const reference = (id: number) => `#TX-${String(id).padStart(6, '0')}`;

function TransactionDetailsScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const transactionId = Number(id);
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateRef[]>([]);
  const names = usePayeeNames();

  useFocusEffect(
    useCallback(() => {
      getTransaction(transactionId).then((t) => {
        setTransaction(t);
        findDuplicateGroup(transactionId).then(setDuplicates).catch(() => setDuplicates([]));
        if (t) monthSummary(t.date.slice(0, 7)).then(setSummary);
      });
    }, [transactionId]),
  );

  // Opened from a deep link or a cold start there is no history, so router.back() would be unhandled.
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  if (!transaction) {
    return (
      <View style={styles.screen}>
        <ScreenHeader style={[styles.topRow, { paddingTop: insets.top + 8 }]}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </PressableScale>
          <HeaderTitle>Details</HeaderTitle>
          <View style={styles.iconBtn} />
        </ScreenHeader>
      </View>
    );
  }

  const isExpense = transaction.type === 'expense';
  const title = transaction.note ? displayNameFor(transaction.note, names) : transaction.category;
  const renamed = !!transaction.note && title !== transaction.note;

  const remove = () => {
    Alert.alert('Delete entry?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          haptic.warning();
          await deleteTransaction(transactionId);
          goBack();
        },
      },
    ]);
  };

  const merge = () => {
    const [keep, ...extra] = duplicates;
    Alert.alert(
      'Merge duplicates?',
      `This keeps the oldest entry and removes ${extra.length} duplicate${extra.length === 1 ? '' : 's'} (same amount, date and name).`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Remove ${extra.length}`,
          style: 'destructive',
          onPress: async () => {
            haptic.warning();
            await softDeleteTransactions(extra.map((d) => d.id));
            mergeTransactionsOnServer(keep.uuid, extra.map((d) => d.uuid)).catch(() => {});
            setDuplicates([]);
            if (extra.some((d) => d.id === transactionId)) goBack();
          },
        },
      ],
    );
  };

  const share = () => {
    Share.share({
      message: `${title}: ${isExpense ? '-' : '+'}${formatMoney(transaction.amount)} (${transaction.category}, ${formatDayLabel(transaction.date)})`,
    }).catch(() => {});
  };

  // Local tip: this category's share of the month's spending (summary only holds the top 5 categories).
  let tip: string | null = null;
  if (isExpense && summary && summary.expense > 0) {
    const cat = summary.byCategory.find((c) => c.category === transaction.category);
    if (cat) {
      const pct = Math.round((cat.total / summary.expense) * 100);
      tip = `${transaction.category} is ${pct}% of your spending in ${monthLabel(transaction.date.slice(0, 7))} (${formatMoney(cat.total)} of ${formatMoney(summary.expense)}).`;
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader style={[styles.topRow, { paddingTop: insets.top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>Details</HeaderTitle>
        <PressableScale accessibilityRole="button" accessibilityLabel="Share transaction" onPress={share} style={styles.iconBtn}>
          <Ionicons name="share-outline" size={22} color={colors.textPrimary} />
        </PressableScale>
      </ScreenHeader>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Stagger index={0}>
          <Card style={styles.hero}>
            <View style={styles.avatarWrap}>
              <CategoryGlyph name={transaction.category} size={32} />
            </View>
            <Text
              style={styles.category}
              numberOfLines={1}
              onLongPress={transaction.note ? () => openRename(transaction.note) : undefined}
            >
              {title}
            </Text>
            {transaction.note ? <Text style={styles.merchant}>{transaction.category}</Text> : null}
            <Text
              style={[styles.amount, { color: isExpense ? colors.expense : colors.income }]}
              accessibilityLabel={`${isExpense ? 'Expense' : 'Income'} ${formatMoney(transaction.amount)}`}
            >
              {isExpense ? '-' : '+'}
              {formatMoney(transaction.amount)}
            </Text>
            <View style={styles.statusPill}>
              <Ionicons name="checkmark" size={12} color={colors.income} />
              <Text style={styles.statusText}>Completed</Text>
            </View>
          </Card>
        </Stagger>

        <Stagger index={1}>
          <Card style={styles.detailCard}>
            <DetailRow label="Category" value={transaction.category} />
            {renamed ? <DetailRow label="Original name" value={transaction.note} /> : null}
            <DetailRow label="Date" value={formatDayLabel(transaction.date)} />
            <DetailRow label="Payment" value={transaction.payment} />
            <DetailRow label="Reference" value={reference(transaction.id)} />
            <DetailRow label="Note" value={transaction.note || '—'} last />
          </Card>
        </Stagger>

        {transaction.receiptUri ? (
          <Stagger index={2}>
            <Card>
              <Text style={styles.receiptLabel}>Receipt</Text>
              <Image source={{ uri: transaction.receiptUri }} style={styles.receiptImage} resizeMode="contain" />
            </Card>
          </Stagger>
        ) : null}

        {tip ? (
          <Stagger index={3}>
            <View style={styles.tipCard}>
              <Ionicons name="bulb-outline" size={20} color={colors.primary} />
              <Text style={styles.tipText}>{tip}</Text>
            </View>
          </Stagger>
        ) : null}

        {duplicates.length > 1 ? (
          <Button variant="outline" label={`Merge duplicates (${duplicates.length - 1})`} onPress={merge} />
        ) : null}

        <View style={styles.actionsRow}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Delete transaction" onPress={remove} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={22} color={colors.expense} />
          </PressableScale>
          <PressableScale
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/add', params: { id: String(transaction.id) } })}
            style={styles.editBtn}
          >
            <Ionicons name="pencil" size={18} color={colors.blackTheme ? colors.primary : colors.onPrimary} />
            <Text style={styles.editText}>Edit transaction</Text>
          </PressableScale>
        </View>
      </ScrollView>
    </View>
  );
}

function DetailRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.detailRow, last && styles.detailRowLast]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: space.xs },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontWeight: fonts.semiBold, color: colors.textPrimary, fontSize: typeScale.heading },
  content: { paddingHorizontal: 20, paddingBottom: space.md, gap: space.sm },
  hero: { alignItems: 'center', paddingVertical: space.md, paddingHorizontal: 20 },
  avatarWrap: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  category: { fontWeight: fonts.semiBold, color: colors.textPrimary, fontSize: typeScale.heading, maxWidth: '90%' },
  merchant: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption, marginTop: 2 },
  amount: { fontWeight: fonts.bold, fontSize: typeScale.display, marginTop: 12, fontVariant: ['tabular-nums'] },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, backgroundColor: colors.incomePale, borderRadius: 999, paddingHorizontal: 12, paddingVertical: space.xxs, marginTop: 12 },
  statusText: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: colors.income },
  detailCard: { paddingHorizontal: 20, paddingVertical: 0 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
  detailRowLast: { borderBottomWidth: 0 },
  detailLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  detailValue: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary, flexShrink: 1, textAlign: 'right' },
  receiptLabel: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textSecondary, marginBottom: 12 },
  receiptImage: { width: '100%', height: 200, borderRadius: 16, backgroundColor: colors.surface },
  tipCard: { flexDirection: 'row', gap: 12, backgroundColor: colors.primaryPale, borderRadius: 20, padding: space.sm, alignItems: 'center' },
  tipText: { flex: 1, fontWeight: fonts.regular, color: colors.textPrimary, fontSize: typeScale.body, lineHeight: 22 },
  actionsRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  deleteBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.expensePale, alignItems: 'center', justifyContent: 'center' },
  editBtn: { flex: 1, minHeight: 52, flexDirection: 'row', gap: space.xs, ...actionSurface(colors), borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  editText: { fontWeight: fonts.semiBold, color: colors.blackTheme ? colors.textPrimary : colors.onPrimary, fontSize: typeScale.body },
});

export default withScreen(TransactionDetailsScreen, { bottom:true });
