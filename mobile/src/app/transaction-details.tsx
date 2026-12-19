import { useCallback, useState } from 'react';
import { Alert, Image, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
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
import type { Palette } from '../theme';
import { formatDayLabel } from '../utils/groupByDay';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

const reference = (id: number) => `#TX-${String(id).padStart(6, '0')}`;

export default function TransactionDetailsScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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

  if (!transaction) {
    return <View style={styles.screen} />;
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
          router.back();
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
            if (extra.some((d) => d.id === transactionId)) router.back();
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
      <View style={styles.heroBand}>
        <View style={styles.topRow}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </PressableScale>
          <Text style={styles.heroTitle} accessibilityRole="header">Details</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel="Share transaction" onPress={share} style={styles.iconBtn}>
            <Ionicons name="share-outline" size={20} color={colors.textPrimary} />
          </PressableScale>
        </View>

        <Stagger index={0} style={styles.heroCenter}>
          <View style={styles.avatarWrap}>
            <CategoryGlyph name={transaction.category} size={34} />
          </View>
          <Text
            style={styles.category}
            numberOfLines={1}
            onLongPress={transaction.note ? () => openRename(transaction.note) : undefined}
          >
            {title}
          </Text>
          {transaction.note ? <Text style={styles.merchant}>{transaction.category}</Text> : null}
          <Text style={styles.amount} accessibilityLabel={`${isExpense ? 'Expense' : 'Income'} ${formatMoney(transaction.amount)}`}>
            {isExpense ? '-' : '+'}
            {formatMoney(transaction.amount)}
          </Text>
          <View style={styles.statusPill}>
            <Ionicons name="checkmark" size={12} color={colors.incomeGreen} />
            <Text style={styles.statusText}>Completed</Text>
          </View>
        </Stagger>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Stagger index={1}>
          <View style={styles.card}>
            <DetailRow label="Category" value={transaction.category} />
            {renamed ? <DetailRow label="Original name" value={transaction.note} /> : null}
            <DetailRow label="Date" value={formatDayLabel(transaction.date)} />
            <DetailRow label="Payment" value={transaction.payment} />
            <DetailRow label="Reference" value={reference(transaction.id)} />
            <DetailRow label="Note" value={transaction.note || '—'} last />
          </View>
        </Stagger>

        {transaction.receiptUri ? (
          <Stagger index={2}>
            <View style={styles.card}>
              <Text style={styles.receiptLabel}>Receipt</Text>
              <Image source={{ uri: transaction.receiptUri }} style={styles.receiptImage} resizeMode="contain" />
            </View>
          </Stagger>
        ) : null}

        {tip ? (
          <Stagger index={3}>
            <View style={styles.tipCard}>
              <Ionicons name="bulb-outline" size={20} color={colors.primaryLight} />
              <Text style={styles.tipText}>{tip}</Text>
            </View>
          </Stagger>
        ) : null}

        {duplicates.length > 1 ? (
          <PressableScale accessibilityRole="button" onPress={merge} style={styles.mergeBtn}>
            <Ionicons name="git-merge-outline" size={18} color={colors.primary} />
            <Text style={styles.mergeText}>Merge duplicates ({duplicates.length - 1})</Text>
          </PressableScale>
        ) : null}

        <View style={styles.actionsRow}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Delete transaction" onPress={remove} style={styles.deleteBtn}>
            <Ionicons name="trash-outline" size={22} color={colors.expenseRed} />
          </PressableScale>
          <PressableScale
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/add', params: { id: String(transaction.id) } })}
            style={styles.editBtn}
          >
            <Ionicons name="pencil" size={16} color={colors.onPrimary} />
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
  screen: { flex: 1, backgroundColor: colors.screenBg },
  heroBand: { paddingTop: 52, paddingBottom: 26, paddingHorizontal: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  heroCenter: { alignItems: 'center', marginTop: 8 },
  avatarWrap: { width: 68, height: 68, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarIcon: { fontSize: 32 },
  category: { color: colors.textPrimary, fontSize: 18, fontWeight: '700', maxWidth: '90%' },
  merchant: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  amount: { color: colors.textPrimary, fontSize: 34, fontWeight: '800', marginTop: 12 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.incomePale, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginTop: 10 },
  statusText: { fontSize: 12, fontWeight: '700', color: colors.incomeGreen },
  content: { padding: 16, paddingBottom: 40 },
  card: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 16, marginBottom: 14 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.trackBg },
  detailRowLast: { borderBottomWidth: 0 },
  detailLabel: { fontSize: 13, color: colors.textSecondary },
  detailValue: { fontSize: 13, color: colors.textPrimary, fontWeight: '600', maxWidth: '60%', textAlign: 'right' },
  receiptLabel: { fontSize: 13, color: colors.textSecondary, marginBottom: 8, fontWeight: '600' },
  receiptImage: { width: '100%', height: 200, borderRadius: 12, backgroundColor: colors.trackBg },
  tipCard: { flexDirection: 'row', gap: 12, backgroundColor: colors.primaryPale, borderRadius: 20, padding: 16, marginBottom: 14, alignItems: 'center' },
  tipText: { flex: 1, color: colors.textPrimary, fontSize: 13, lineHeight: 19 },
  mergeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.primary, marginBottom: 12 },
  mergeText: { color: colors.primary, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 6 },
  deleteBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.expensePale, alignItems: 'center', justifyContent: 'center' },
  editBtn: { flex: 1, minHeight: 52, flexDirection: 'row', gap: 8, backgroundColor: colors.primary, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  editText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
});
