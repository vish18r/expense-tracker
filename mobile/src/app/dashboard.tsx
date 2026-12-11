import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { monthlyTrend, monthSummary, type MonthTotals, type MonthSummary } from '../db';
import { currentMonth, formatMoney, monthLabel, shiftMonth } from '../format';
import { fetchDashboard, isLoggedIn, type DashboardResponse } from '../api/client';
import { scanReceipt } from '../receiptOcr';
import { persistReceiptFile } from '../receiptStorage';
import { syncNow } from '../sync';
import FadeSlideIn from '../components/FadeSlideIn';
import { colors } from '../theme/colors';
import { categoryIcon } from '../categoryIcons';

const MONTHS_SHOWN = 6;
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Days in a "YYYY-MM" month, counting only up to today for the current month */
function daysForAverage(month: string): number {
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  if (month === currentMonth()) return new Date().getDate();
  return daysInMonth;
}

type Mode = 'loading' | 'offline' | 'synced' | 'sync-error';

export default function DashboardScreen() {
  const [month, setMonth] = useState(currentMonth());
  const [mode, setMode] = useState<Mode>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [summary, setSummary] = useState<MonthSummary>({ income: 0, expense: 0, byCategory: [] });
  const [trend, setTrend] = useState<MonthTotals[]>([]);
  const [net, setNet] = useState(0);
  const [savingsRate, setSavingsRate] = useState<number | null>(null);
  const [avgDaily, setAvgDaily] = useState(0);
  const [scanningBill, setScanningBill] = useState(false);

  const loadOffline = useCallback(async () => {
    const months = Array.from({ length: MONTHS_SHOWN }, (_, i) =>
      shiftMonth(month, i - (MONTHS_SHOWN - 1)),
    );
    const [sum, tr] = await Promise.all([monthSummary(month), monthlyTrend(months)]);
    setSummary(sum);
    setTrend(tr);
    const n = sum.income - sum.expense;
    setNet(n);
    setSavingsRate(sum.income > 0 ? Math.round((n / sum.income) * 100) : null);
    setAvgDaily(sum.expense / daysForAverage(month));
    setMode('offline');
  }, [month]);

  const applyServerData = (data: DashboardResponse) => {
    setSummary({
      income: data.income,
      expense: data.expense,
      byCategory: data.byCategory.map((c) => ({ category: c.category, total: c.total })),
    });
    setTrend(data.trend);
    setNet(data.net);
    setSavingsRate(data.savingsRatePercent === null ? null : Math.round(data.savingsRatePercent));
    setAvgDaily(data.averageDailySpend);
  };

  const loadSynced = useCallback(async () => {
    try {
      await syncNow();
    } catch {
      // Push/pull failures shouldn't block trying to read whatever the server already has.
    }
    try {
      const data = await fetchDashboard(month, MONTHS_SHOWN);
      applyServerData(data);
      setErrorMessage(null);
      setMode('synced');
    } catch (e: any) {
      setErrorMessage(e.message ?? 'Could not load dashboard from server.');
      setMode('sync-error');
    }
  }, [month]);

  const load = useCallback(async () => {
    const loggedIn = await isLoggedIn();
    if (loggedIn) {
      await loadSynced();
    } else {
      await loadOffline();
    }
  }, [loadSynced, loadOffline]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const maxBar = Math.max(1, ...trend.flatMap((t) => [t.income, t.expense]));

  const scanAndOpenAddEntry = async (fileUri: string) => {
    setScanningBill(true);
    try {
      const stored = await persistReceiptFile(fileUri);
      const { amount, merchant } = await scanReceipt(stored);
      router.push({
        pathname: '/add',
        params: {
          prefillReceiptUri: stored,
          ...(amount !== null ? { prefillAmount: String(amount) } : {}),
          ...(merchant ? { prefillNote: merchant } : {}),
        },
      });
    } catch (e: any) {
      Alert.alert('Could not scan bill', e.message ?? 'Unknown error');
    } finally {
      setScanningBill(false);
    }
  };

  const uploadBillImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to upload a bill image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      await scanAndOpenAddEntry(result.assets[0].uri);
    }
  };

  const uploadBillPdf = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
    if (!result.canceled && result.assets[0]) {
      await scanAndOpenAddEntry(result.assets[0].uri);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <FadeSlideIn>
      <View style={styles.monthRow}>
        <Pressable onPress={() => setMonth(shiftMonth(month, -1))} style={styles.navBtn}>
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text style={styles.monthText}>{monthLabel(month)}</Text>
        <Pressable onPress={() => setMonth(shiftMonth(month, 1))} style={styles.navBtn}>
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>

      <View style={styles.statusRow}>
        {mode === 'synced' && <Text style={styles.syncedLabel}>Synced</Text>}
        {mode === 'offline' && <Text style={styles.offlineLabel}>Offline (this phone only)</Text>}
        {mode === 'loading' && <ActivityIndicator size="small" />}
      </View>

      <View style={styles.toolbar}>
        <Pressable onPress={() => router.push('/home')} style={({ pressed }) => [styles.toolbarBtn, pressed && styles.pressed]}>
          <Text style={styles.toolbarBtnText}>Transactions</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/categories')} style={({ pressed }) => [styles.toolbarBtn, pressed && styles.pressed]}>
          <Text style={styles.toolbarBtnText}>Categories</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/settings')} style={({ pressed }) => [styles.toolbarBtn, pressed && styles.pressed]}>
          <Text style={styles.toolbarBtnText}>Settings</Text>
        </Pressable>
      </View>
      </FadeSlideIn>

      <FadeSlideIn delay={90}>
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Upload a bill</Text>
        <Text style={styles.muted}>Scan an image or PDF bill and open a pre-filled entry.</Text>
        <View style={[styles.toolbar, { marginTop: 10, marginBottom: 0 }]}>
          <Pressable
            onPress={uploadBillImage}
            disabled={scanningBill}
            style={({ pressed }) => [styles.toolbarBtn, pressed && styles.pressed]}
          >
            <Text style={styles.toolbarBtnText}>🖼 Upload image</Text>
          </Pressable>
          <Pressable
            onPress={uploadBillPdf}
            disabled={scanningBill}
            style={({ pressed }) => [styles.toolbarBtn, pressed && styles.pressed]}
          >
            <Text style={styles.toolbarBtnText}>📄 Upload PDF</Text>
          </Pressable>
        </View>
        {scanningBill ? (
          <View style={styles.scanningRow}>
            <ActivityIndicator size="small" />
            <Text style={styles.muted}>Scanning bill…</Text>
          </View>
        ) : null}
      </View>
      </FadeSlideIn>

      {mode === 'sync-error' && (
        <View style={styles.errorPanel}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable onPress={loadSynced} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      )}

      <FadeSlideIn delay={180}>
      <View style={styles.kpiRow}>
        <Kpi label="Net savings" value={formatMoney(net)} color={net >= 0 ? colors.incomeGreen : colors.expenseRed} />
        <Kpi
          label="Savings rate"
          value={savingsRate === null ? '—' : `${savingsRate}%`}
          color={savingsRate !== null && savingsRate >= 0 ? colors.incomeGreen : colors.expenseRed}
        />
      </View>
      <View style={styles.kpiRow}>
        <Kpi label="Avg. daily spend" value={formatMoney(Math.round(avgDaily))} color={colors.textPrimary} />
        <Kpi label="Total spent" value={formatMoney(summary.expense)} color={colors.expenseRed} />
      </View>
      </FadeSlideIn>

      <FadeSlideIn delay={260}>
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Last {MONTHS_SHOWN} months</Text>
        <View style={styles.legend}>
          <LegendDot color={colors.incomeGreen} label="Income" />
          <LegendDot color={colors.primary} label="Expense" />
        </View>
        <View style={styles.chart}>
          {trend.map((t) => {
            const [, m] = t.month.split('-').map(Number);
            const isSelected = t.month === month;
            return (
              <View key={t.month} style={styles.barGroup}>
                <View style={styles.barPair}>
                  <Bar value={t.income} max={maxBar} color={colors.incomeGreen} />
                  <Bar value={t.expense} max={maxBar} color={colors.primary} />
                </View>
                <Text style={[styles.barLabel, isSelected && styles.barLabelActive]}>
                  {SHORT[m - 1]}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
      </FadeSlideIn>

      <FadeSlideIn delay={320}>
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Where the money went</Text>
        {summary.byCategory.length === 0 ? (
          <Text style={styles.muted}>No expenses this month.</Text>
        ) : (
          summary.byCategory.map((c) => {
            const pct = summary.expense > 0 ? (c.total / summary.expense) * 100 : 0;
            return (
              <View key={c.category} style={styles.catRow}>
                <View style={styles.catHeader}>
                  <Text style={styles.catName}>
                    {categoryIcon(c.category)} {c.category}
                  </Text>
                  <Text style={styles.catValue}>
                    {formatMoney(c.total)} · {Math.round(pct)}%
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${pct}%` }]} />
                </View>
              </View>
            );
          })
        )}
      </View>
      </FadeSlideIn>
    </ScrollView>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const height = Math.max(2, (value / max) * 120);
  return <View style={[styles.bar, { height, backgroundColor: color }]} />;
}

function Kpi({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={[styles.kpiValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg },
  content: { padding: 16, paddingBottom: 40 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  navBtn: { paddingHorizontal: 16, paddingVertical: 4 },
  navText: { fontSize: 28, color: colors.primary },
  monthText: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  statusRow: { alignItems: 'center', marginBottom: 8 },
  toolbar: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  toolbarBtn: {
    flex: 1,
    backgroundColor: colors.cardBg,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  toolbarBtnText: { color: colors.primary, fontWeight: '600', fontSize: 13 },
  pressed: { opacity: 0.7 },
  syncedLabel: { fontSize: 12, color: colors.incomeGreen, fontWeight: '600' },
  offlineLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  errorPanel: {
    backgroundColor: '#FCEAE7',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  errorText: { color: colors.expenseRed, fontSize: 13, marginBottom: 8, textAlign: 'center' },
  retryBtn: { backgroundColor: colors.expenseRed, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 20 },
  retryText: { color: '#fff', fontWeight: '700' },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  kpi: {
    flex: 1,
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    padding: 12,
    shadowColor: colors.primary,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  kpiLabel: { fontSize: 12, color: colors.textSecondary },
  kpiValue: { fontSize: 17, fontWeight: '700', marginTop: 4 },
  panel: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 14,
    marginTop: 8,
    shadowColor: colors.primary,
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  panelTitle: { fontWeight: '700', color: colors.textPrimary, marginBottom: 8 },
  legend: { flexDirection: 'row', gap: 14, marginBottom: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  muted: { color: colors.textSecondary, fontSize: 13 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 150, paddingTop: 8 },
  barGroup: { flex: 1, alignItems: 'center' },
  barPair: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 120 },
  bar: { width: 10, borderRadius: 4 },
  barLabel: { marginTop: 6, fontSize: 11, color: colors.textSecondary },
  barLabelActive: { color: colors.primary, fontWeight: '700' },
  catRow: { marginBottom: 10 },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  catName: { fontSize: 14, color: colors.textPrimary, fontWeight: '500' },
  catValue: { fontSize: 12, color: colors.textSecondary },
  barTrack: { height: 8, backgroundColor: colors.trackBg, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: colors.primary, borderRadius: 4 },
  scanningRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
});
