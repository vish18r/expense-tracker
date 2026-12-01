import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import {
  dismissNotificationCandidate,
  listPendingNotificationCandidates,
  markNotificationCandidateImported,
  saveTransaction,
  type NotificationCandidate,
} from '../db';
import { formatMoney } from '../format';

export default function ImportNotificationsScreen() {
  const [candidates, setCandidates] = useState<NotificationCandidate[]>([]);

  const load = useCallback(() => {
    listPendingNotificationCandidates().then(setCandidates);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const importOne = async (c: NotificationCandidate) => {
    const id = await saveTransaction({
      type: c.type,
      amount: c.amount,
      category: 'Other',
      note: c.merchant,
      payment: 'UPI',
      date: c.date,
      receiptUri: null,
    });
    await markNotificationCandidateImported(c.id);
    load();
    return id;
  };

  const dismissOne = async (c: NotificationCandidate) => {
    await dismissNotificationCandidate(c.id);
    load();
  };

  const importAll = async () => {
    if (candidates.length === 0) return;
    for (const c of candidates) {
      await importOne(c);
    }
    Alert.alert('Imported', `Added ${candidates.length} transaction(s).`);
    router.back();
  };

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.list}
      data={candidates}
      keyExtractor={(c) => String(c.id)}
      ListHeaderComponent={
        <Text style={styles.headerText}>
          {candidates.length === 0
            ? 'No pending PhonePe/UPI notifications captured yet. Make sure notification access is enabled in Settings, then make a payment.'
            : `Captured ${candidates.length} payment notification(s). Review and import.`}
        </Text>
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{item.merchant}</Text>
            <Text style={styles.rowMeta}>{item.date} · {item.type === 'expense' ? 'Paid' : 'Received'}</Text>
          </View>
          <Text style={[styles.rowAmount, { color: item.type === 'income' ? '#1a7f37' : '#cf222e' }]}>
            {item.type === 'income' ? '+' : '-'}{formatMoney(item.amount)}
          </Text>
          <Pressable onPress={() => importOne(item)} style={styles.smallBtn}>
            <Text style={styles.smallBtnText}>Add</Text>
          </Pressable>
          <Pressable onPress={() => dismissOne(item)} style={styles.smallBtn}>
            <Text style={styles.dismissText}>Dismiss</Text>
          </Pressable>
        </View>
      )}
      ListFooterComponent={
        candidates.length > 0 ? (
          <Pressable onPress={importAll} style={styles.primaryBtn}>
            <Text style={styles.primaryText}>Add all {candidates.length}</Text>
          </Pressable>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa' },
  list: { padding: 16 },
  headerText: { fontSize: 13, color: '#57606a', marginBottom: 12, lineHeight: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#d0d7de',
    gap: 8,
  },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#111' },
  rowMeta: { fontSize: 12, color: '#57606a', marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700' },
  smallBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  smallBtnText: { color: '#1f6feb', fontWeight: '600', fontSize: 13 },
  dismissText: { color: '#cf222e', fontWeight: '600', fontSize: 13 },
  primaryBtn: {
    backgroundColor: '#1f6feb',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
