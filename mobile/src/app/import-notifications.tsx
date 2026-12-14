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
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
  type NotificationPermissionStatus,
} from '../notifications';
import { colors } from '../theme/colors';

export default function ImportNotificationsScreen() {
  const [candidates, setCandidates] = useState<NotificationCandidate[]>([]);

  const [access, setAccess] = useState<NotificationPermissionStatus>('unknown');

  const load = useCallback(() => {
    getNotificationPermissionStatus().then(setAccess).catch(() => setAccess('unknown'));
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
        <View>
          {access !== 'authorized' ? (
            <View style={styles.permBox}>
              <Text style={styles.permTitle}>Notification access is off</Text>
              <Text style={styles.headerText}>
                Payments can only be captured after you allow notification access for Expense Tracker. Turn it on, then make a payment.
              </Text>
              <Pressable onPress={requestNotificationPermission} style={styles.primaryBtn}>
                <Text style={styles.primaryText}>Enable notification access</Text>
              </Pressable>
            </View>
          ) : null}
          <Text style={styles.headerText}>
            {candidates.length === 0
              ? 'No pending UPI/bank payment notifications captured yet. Make a payment, or keep the app allowed to run in the background (turn off battery optimisation for it) so Android does not stop the listener.'
              : `Captured ${candidates.length} payment notification(s). Review and import.`}
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{item.merchant}</Text>
            <Text style={styles.rowMeta}>{item.date} · {item.type === 'expense' ? 'Paid' : 'Received'}</Text>
          </View>
          <Text style={[styles.rowAmount, { color: item.type === 'income' ? colors.income : colors.expense }]}>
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
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: 16 },
  permBox: { backgroundColor: colors.primaryPale, borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.primaryStrongTint },
  permTitle: { fontSize: 15, fontWeight: '700', color: colors.primaryDark, marginBottom: 4 },
  headerText: { fontSize: 13, color: colors.textSecondary, marginBottom: 12, lineHeight: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  rowMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700' },
  smallBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  smallBtnText: { color: colors.primaryButton, fontWeight: '600', fontSize: 13 },
  dismissText: { color: colors.expense, fontWeight: '600', fontSize: 13 },
  primaryBtn: {
    backgroundColor: colors.primaryButton,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});
