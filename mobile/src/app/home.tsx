import { memo, useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  deleteTransaction,
  listTransactions,
  monthSummary,
  type MonthSummary,
  type Transaction,
} from '../db';
import { currentMonth, formatMoney, monthLabel, shiftMonth } from '../format';

const EMPTY_SUMMARY: MonthSummary = { income: 0, expense: 0, byCategory: [] };

export default function HomeScreen() {
  const [month, setMonth] = useState(currentMonth());
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<MonthSummary>(EMPTY_SUMMARY);

  const load = useCallback(async () => {
    const [tx, sum] = await Promise.all([
      listTransactions(month, search),
      monthSummary(month),
    ]);
    setItems(tx);
    setSummary(sum);
  }, [month, search]);

  // Reload whenever this screen comes into focus (e.g. after saving an entry)
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const confirmDelete = useCallback((t: Transaction) => {
    Alert.alert('Delete entry?', `${formatMoney(t.amount)} · ${t.category}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTransaction(t.id);
          load();
        },
      },
    ]);
  }, [load]);

  const net = summary.income - summary.expense;

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={items}
      keyExtractor={(t) => String(t.id)}
      ListHeaderComponent={
        <View>
          <View style={styles.monthRow}>
            <Pressable onPress={() => setMonth(shiftMonth(month, -1))} style={styles.navBtn}>
              <Text style={styles.navText}>‹</Text>
            </Pressable>
            <Text style={styles.monthText}>{monthLabel(month)}</Text>
            <Pressable onPress={() => setMonth(shiftMonth(month, 1))} style={styles.navBtn}>
              <Text style={styles.navText}>›</Text>
            </Pressable>
          </View>

          <View style={styles.cards}>
            <SummaryCard label="Income" value={formatMoney(summary.income)} color="#1a7f37" />
            <SummaryCard label="Spent" value={formatMoney(summary.expense)} color="#cf222e" />
            <SummaryCard
              label="Net"
              value={formatMoney(net)}
              color={net >= 0 ? '#1a7f37' : '#cf222e'}
            />
          </View>

          {summary.byCategory.length > 0 && (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Top spending</Text>
              {summary.byCategory.map((c) => {
                const pct = summary.expense > 0 ? (c.total / summary.expense) * 100 : 0;
                return (
                  <View key={c.category} style={styles.barRow}>
                    <Text style={styles.barLabel}>{c.category}</Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${pct}%` }]} />
                    </View>
                    <Text style={styles.barValue}>{formatMoney(c.total)}</Text>
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.toolbar}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search note or category"
              placeholderTextColor="#888"
              style={styles.search}
            />
            <Pressable onPress={() => router.push('/dashboard')} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>Dashboard</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/categories')} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>Categories</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/settings')} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryText}>Settings</Text>
            </Pressable>
          </View>
          <Pressable onPress={() => router.push('/add')} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>+ Add income or expense</Text>
          </Pressable>
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          {search ? 'No matching entries.' : 'No entries this month. Tap + to add one.'}
        </Text>
      }
      renderItem={({ item }) => <TransactionRow transaction={item} onDelete={confirmDelete} />}
      keyboardShouldPersistTaps="handled"
    />
  );
}

const TransactionRow = memo(function TransactionRow({
  transaction,
  onDelete,
}: {
  transaction: Transaction;
  onDelete: (t: Transaction) => void;
}) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/add', params: { id: String(transaction.id) } })}
      onLongPress={() => onDelete(transaction)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>
          {transaction.category}
          {transaction.note ? ` · ${transaction.note}` : ''}
        </Text>
        <Text style={styles.rowMeta}>
          {transaction.date} · {transaction.payment}
        </Text>
      </View>
      <Text
        style={[styles.rowAmount, { color: transaction.type === 'income' ? '#1a7f37' : '#cf222e' }]}
      >
        {transaction.type === 'income' ? '+' : '-'}
        {formatMoney(transaction.amount)}
      </Text>
    </Pressable>
  );
});

function SummaryCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={[styles.cardValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa' },
  content: { padding: 16 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  navBtn: { paddingHorizontal: 16, paddingVertical: 4 },
  navText: { fontSize: 28, color: '#1f6feb' },
  monthText: { fontSize: 18, fontWeight: '600', color: '#111' },
  cards: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12 },
  cardLabel: { fontSize: 12, color: '#57606a' },
  cardValue: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  panel: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginBottom: 12 },
  panelTitle: { fontWeight: '600', marginBottom: 8, color: '#111' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 },
  barLabel: { width: 90, fontSize: 13, color: '#333' },
  barTrack: { flex: 1, height: 8, backgroundColor: '#eaeef2', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: '#1f6feb' },
  barValue: { fontSize: 12, color: '#57606a', minWidth: 70, textAlign: 'right' },
  toolbar: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  search: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    color: '#111',
  },
  secondaryBtn: {
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#d0d7de',
  },
  secondaryText: { color: '#1f6feb', fontWeight: '600' },
  primaryBtn: {
    backgroundColor: '#1f6feb',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  pressed: { opacity: 0.7 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#111' },
  rowMeta: { fontSize: 12, color: '#57606a', marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700', marginLeft: 8 },
  empty: { textAlign: 'center', color: '#57606a', marginTop: 24 },
});
