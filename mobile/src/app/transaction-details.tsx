import { useCallback, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { deleteTransaction, getTransaction, type Transaction } from '../db';
import { formatMoney } from '../format';
import { categoryIcon } from '../categoryIcons';
import { colors } from '../theme/colors';

export default function TransactionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const transactionId = Number(id);
  const [transaction, setTransaction] = useState<Transaction | null>(null);

  useFocusEffect(
    useCallback(() => {
      getTransaction(transactionId).then(setTransaction);
    }, [transactionId]),
  );

  if (!transaction) {
    return <View style={styles.screen} />;
  }

  const isExpense = transaction.type === 'expense';

  const remove = () => {
    Alert.alert('Delete entry?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTransaction(transactionId);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.heroBand}>
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} style={styles.iconBtn} hitSlop={10}>
            <Ionicons name="arrow-back" size={20} color={colors.onPrimary} />
          </Pressable>
          <Text style={styles.heroTitle}>Details</Text>
          <View style={styles.iconBtn} />
        </View>

        <View style={styles.avatarWrap}>
          <Text style={styles.avatarIcon}>{categoryIcon(transaction.category)}</Text>
        </View>

        <Text style={styles.category}>{transaction.category}</Text>
        {transaction.note ? <Text style={styles.merchant}>{transaction.note}</Text> : null}

        <Text style={[styles.amount, { color: colors.onPrimary }]}>
          {isExpense ? '-' : '+'}
          {formatMoney(transaction.amount)}
        </Text>

        <View style={styles.statusPill}>
          <Ionicons name="checkmark" size={12} color={colors.incomeGreen} />
          <Text style={styles.statusText}>Completed</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <DetailRow label="Category" value={transaction.category} />
          <DetailRow label="Date" value={transaction.date} />
          <DetailRow label="Payment" value={transaction.payment} />
          <DetailRow label="Transaction ID" value={`#${transaction.id}`} />
          <DetailRow label="Note" value={transaction.note || '—'} last />
        </View>

        {transaction.receiptUri ? (
          <View style={styles.card}>
            <Text style={styles.receiptLabel}>Receipt</Text>
            <Image source={{ uri: transaction.receiptUri }} style={styles.receiptImage} resizeMode="cover" />
          </View>
        ) : null}

        <View style={styles.actionsRow}>
          <Pressable onPress={remove} style={styles.deleteBtn} hitSlop={8}>
            <Ionicons name="trash-outline" size={20} color={colors.expenseRed} />
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/add', params: { id: String(transaction.id) } })}
            style={styles.editBtn}
          >
            <Ionicons name="pencil" size={16} color={colors.onPrimary} />
            <Text style={styles.editText}>Edit Transaction</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function DetailRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.detailRow, last && styles.detailRowLast]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg },
  heroBand: {
    backgroundColor: colors.primary,
    paddingTop: 54,
    paddingBottom: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 12 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
  avatarWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarIcon: { fontSize: 26 },
  category: { color: colors.onPrimary, fontSize: 17, fontWeight: '700' },
  merchant: { color: colors.onPrimaryMuted, fontSize: 13, marginTop: 2 },
  amount: { fontSize: 32, fontWeight: '800', marginTop: 12 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 10,
  },
  statusText: { fontSize: 12, fontWeight: '700', color: colors.incomeGreen },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    shadowColor: colors.primary,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.trackBg,
  },
  detailRowLast: { borderBottomWidth: 0 },
  detailLabel: { fontSize: 13, color: colors.textSecondary },
  detailValue: { fontSize: 13, color: colors.textPrimary, fontWeight: '600', maxWidth: '60%', textAlign: 'right' },
  receiptLabel: { fontSize: 13, color: colors.textSecondary, marginBottom: 8, fontWeight: '600' },
  receiptImage: { width: '100%', height: 180, borderRadius: 12, backgroundColor: colors.trackBg },
  actionsRow: { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 6 },
  deleteBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FCE9E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  editText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
});
