import SearchBar,{Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import {useState as useQueryState} from 'react';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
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
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import Button from '../components/Button';

export default function ImportNotificationsScreen() {
  const [query,setQuery]=useQueryState('');
  const matches=matcher(query);
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
      data={candidates.filter(x=>matches(x.merchant,x.amount,x.date))}
      keyExtractor={(c) => String(c.id)}
      ListHeaderComponent={
        <View>
          <SearchBar onChange={setQuery} empty={!candidates.filter(x=>matches(x.merchant,x.amount,x.date)).length}/>
          {access !== 'authorized' ? (
            <View style={styles.permBox}>
              <Text style={styles.permTitle}>Notification access is off</Text>
              <Text style={styles.headerText}>
                Payments can only be captured after you allow notification access for Expense Tracker. Turn it on, then make a payment.
              </Text>
              <Button label="Enable notification access" onPress={requestNotificationPermission} style={styles.ctaSpacing} />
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
          <View style={styles.rowTop}>
            <View style={[styles.rowIcon, { backgroundColor: item.type === 'income' ? colors.incomePale : colors.expensePale }]}>
              <Ionicons name={item.type === 'income' ? 'arrow-down-outline' : 'arrow-up-outline'} size={20} color={item.type === 'income' ? colors.income : colors.expense} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}><Highlight query={query} text={item.merchant}/></Text>
              <Text style={styles.rowMeta}>{item.date} · {item.type === 'expense' ? 'Paid' : 'Received'}</Text>
            </View>
            <Text style={[styles.rowAmount, { color: item.type === 'income' ? colors.income : colors.expense }]}>
              {item.type === 'income' ? '+' : '-'}{formatMoney(item.amount)}
            </Text>
          </View>
          <View style={styles.rowActions}>
            <Pressable onPress={() => dismissOne(item)} style={styles.ghostBtn}>
              <Text style={styles.dismissText}>Dismiss</Text>
            </Pressable>
            <Pressable onPress={() => importOne(item)} style={styles.solidBtn}>
              <Text style={styles.solidBtnText}>Add</Text>
            </Pressable>
          </View>
        </View>
      )}
      ListFooterComponent={
        candidates.length > 0 ? (
          <Button label={`Add all ${candidates.length}`} onPress={importAll} style={styles.ctaSpacing} />
        ) : undefined
      }
    />
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: 16, paddingBottom: 40 },
  // Notice card: primary tint, 20 px radius.
  permBox: { backgroundColor: colors.primaryPale, borderRadius: 20, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.primaryStrongTint },
  permTitle: { fontFamily: fonts.semiBold, fontSize: 18, color: colors.primaryPressed, marginBottom: 4 },
  headerText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginBottom: 16, lineHeight: 20 },
  // One grouped card per captured payment.
  row: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 16,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 15, color: colors.textPrimary },
  rowMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowAmount: { fontFamily: fonts.semiBold, fontSize: 15, fontVariant: ['tabular-nums'] },
  solidBtn: { minHeight: 44, minWidth: 72, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
  solidBtnText: { fontFamily: fonts.semiBold, color: colors.onPrimary, fontSize: 13 },
  ghostBtn: { minHeight: 44, minWidth: 72, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  dismissText: { fontFamily: fonts.medium, color: colors.expense, fontSize: 13 },
  ctaSpacing: { marginTop: 16 },
});
