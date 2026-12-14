import { useCallback, useState } from 'react';
import RoleGuard from '../components/RoleGuard';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { filterAlreadyImportedSmsIds, listImportedRefIds, markSmsImported, saveTransaction } from '../db';
import { listRecentSms, requestSmsPermission } from '../sms';
import { parseSms, type ParsedSmsTransaction } from '../smsParser';
import { filterNewSmsCandidates } from '../smsImportDedup';
import { formatMoney } from '../format';
import { formatScanSummary, scanTodaySms } from '../smsScanToday';
import { colors } from '../theme/colors';

function ImportSmsScreenInner() {
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<ParsedSmsTransaction[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [scanned, setScanned] = useState(false);
  const [scanningToday, setScanningToday] = useState(false);

  const scanToday = useCallback(async () => {
    setScanningToday(true);
    try {
      const granted = await requestSmsPermission();
      if (!granted) {
        Alert.alert('Permission needed', 'SMS access is required to auto-import PhonePe/UPI transactions.');
        return;
      }
      const summary = await scanTodaySms();
      Alert.alert('Scan today', formatScanSummary(summary));
    } catch (e: any) {
      Alert.alert('Could not read SMS', e.message ?? 'Unknown error');
    } finally {
      setScanningToday(false);
    }
  }, []);

  const scan = useCallback(async () => {
    setLoading(true);
    try {
      const granted = await requestSmsPermission();
      if (!granted) {
        Alert.alert('Permission needed', 'SMS access is required to auto-import PhonePe/UPI transactions.');
        return;
      }
      const smsList = await listRecentSms(90);
      const parsed = smsList
        .map(parseSms)
        .filter((p): p is ParsedSmsTransaction => p !== null);
      const alreadyImported = await filterAlreadyImportedSmsIds(parsed.map((p) => p.smsId));
      const importedRefIds = await listImportedRefIds();
      const fresh = filterNewSmsCandidates(parsed, alreadyImported, importedRefIds);
      setCandidates(fresh);
      setSelected(new Set(fresh.map((p) => p.smsId)));
      setScanned(true);
    } catch (e: any) {
      Alert.alert('Could not read SMS', e.message ?? 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  const toggle = (smsId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(smsId)) next.delete(smsId);
      else next.add(smsId);
      return next;
    });
  };

  const importSelected = async () => {
    const toImport = candidates.filter((c) => selected.has(c.smsId));
    if (toImport.length === 0) return;
    setLoading(true);
    try {
      for (const c of toImport) {
        const id = await saveTransaction({
          type: c.type,
          amount: c.amount,
          category: c.type === 'expense' ? 'Other' : 'Other',
          note: c.merchant,
          payment: 'UPI',
          date: c.date,
          receiptUri: null,
        });
        await markSmsImported(c.smsId, id, c.refId);
      }
      Alert.alert('Imported', `Added ${toImport.length} transaction(s) from SMS.`);
      router.back();
    } catch (e: any) {
      Alert.alert('Import failed', e.message ?? 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      {!scanned ? (
        <View style={styles.intro}>
          <Text style={styles.introText}>
            Scan your SMS inbox for PhonePe / UPI payment alerts and import them as transactions.
            "Scan SMS inbox" covers the last 90 days and lets you pick which to import. "Scan
            today" reads only today's messages and saves new ones automatically.
          </Text>
          <Pressable onPress={scan} style={styles.primaryBtn} disabled={loading}>
            <Text style={styles.primaryText}>{loading ? 'Scanning…' : 'Scan SMS inbox'}</Text>
          </Pressable>
          <Pressable
            onPress={scanToday}
            style={[styles.primaryBtn, styles.secondaryBtn]}
            disabled={scanningToday}
          >
            <Text style={styles.primaryText}>{scanningToday ? 'Scanning…' : 'Scan today'}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={candidates}
          keyExtractor={(c) => c.smsId}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Text style={styles.headerText}>
              {candidates.length === 0
                ? 'No new UPI/PhonePe transactions found.'
                : `Found ${candidates.length} transaction(s). Tap to deselect any you don't want.`}
            </Text>
          }
          renderItem={({ item }) => {
            const isSelected = selected.has(item.smsId);
            return (
              <Pressable
                onPress={() => toggle(item.smsId)}
                style={[styles.row, isSelected && styles.rowSelected]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{item.merchant}</Text>
                  <Text style={styles.rowMeta}>{item.date} · {item.type === 'expense' ? 'Paid' : 'Received'}</Text>
                </View>
                <Text style={[styles.rowAmount, { color: item.type === 'income' ? colors.income : colors.expense }]}>
                  {item.type === 'income' ? '+' : '-'}{formatMoney(item.amount)}
                </Text>
              </Pressable>
            );
          }}
          ListFooterComponent={
            candidates.length > 0 ? (
              <Pressable onPress={importSelected} style={styles.primaryBtn} disabled={loading || selected.size === 0}>
                <Text style={styles.primaryText}>
                  {loading ? 'Importing…' : `Import ${selected.size} selected`}
                </Text>
              </Pressable>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  intro: { padding: 20 },
  introText: { fontSize: 14, color: colors.textSecondary, marginBottom: 20, lineHeight: 20 },
  list: { padding: 16 },
  headerText: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowSelected: { borderColor: colors.primaryButton, backgroundColor: colors.primaryPale },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  rowMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '700', marginLeft: 8 },
  primaryBtn: {
    backgroundColor: colors.primaryButton,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryText: { color: colors.white, fontWeight: '700', fontSize: 16 },
  secondaryBtn: { backgroundColor: colors.textSecondary },
});

export default function ImportSmsScreen() {
  return (
    <RoleGuard>
      <ImportSmsScreenInner />
    </RoleGuard>
  );
}
