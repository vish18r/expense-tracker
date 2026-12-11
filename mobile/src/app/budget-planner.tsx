import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { createBudget, fetchBudgetStatus, updateBudget, type BudgetStatus } from '../api/budgets';
import { categoryIcon } from '../categoryIcons';
import { listCategories } from '../db';
import { currentMonth, formatMoney, monthLabel } from '../format';
import { colors } from '../theme/colors';
import AnimatedNumber from '../ui/AnimatedNumber';
import PressableScale from '../ui/PressableScale';
import Skeleton from '../ui/Skeleton';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

function statusOf(pct: number): { text: string; color: string } {
  if (pct > 100) return { text: 'Over budget', color: colors.expenseRed };
  if (pct >= 90) return { text: 'Almost over limit', color: colors.expenseRed };
  return { text: 'On track', color: colors.incomeGreen };
}

export default function BudgetPlannerScreen() {
  const month = currentMonth();
  const [budgets, setBudgets] = useState<BudgetStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editMode, setEditMode] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetStatus | null>(null);
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    try {
      setBudgets(await fetchBudgetStatus(month));
      setError('');
    } catch {
      setError("Couldn't load your budgets. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openForm = async (b: BudgetStatus | null) => {
    setEditing(b);
    setCategory(b?.category ?? '');
    setLimit(b ? String(b.monthlyLimit) : '');
    setFormError('');
    setFormOpen(true);
    try {
      setSuggestions((await listCategories('expense')).map((c) => c.name));
    } catch {
      setSuggestions([]);
    }
  };

  const save = async () => {
    const name = category.trim();
    const amount = Number(limit.replace(/,/g, ''));
    if (!name) return setFormError('Pick or type a category.');
    if (!Number.isFinite(amount) || amount <= 0) return setFormError('Enter a limit greater than 0.');
    setSaving(true);
    setFormError('');
    try {
      // Setting a limit for a category that already has one updates it instead of duplicating.
      const existing = editing ?? budgets.find((b) => b.category.toLowerCase() === name.toLowerCase());
      if (existing) await updateBudget(existing.id, name, amount);
      else await createBudget(name, amount);
      haptic.success();
      setFormOpen(false);
      await load();
    } catch {
      setFormError("Couldn't save. You need to be online to change budgets.");
    } finally {
      setSaving(false);
    }
  };

  const totalLimit = budgets.reduce((s, b) => s + b.monthlyLimit, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const remaining = totalLimit - totalSpent;

  return (
    <View style={styles.screen}>
      <View style={styles.navRow}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <Text style={styles.navTitle} accessibilityRole="header">Budget Planner</Text>
        <PressableScale accessibilityRole="button" accessibilityLabel="Add budget" onPress={() => openForm(null)} style={styles.navBtn}>
          <Ionicons name="add" size={24} color={colors.primary} />
        </PressableScale>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <>
            <Skeleton height={170} radius={24} />
            <Skeleton height={80} radius={18} style={{ marginTop: 14 }} />
            <Skeleton height={80} radius={18} style={{ marginTop: 12 }} />
          </>
        ) : error ? (
          <View style={styles.message}>
            <Ionicons name="cloud-offline-outline" size={32} color={colors.textSecondary} />
            <Text style={styles.messageText}>{error}</Text>
            <PressableScale accessibilityRole="button" onPress={() => { setLoading(true); load(); }} style={styles.retry}>
              <Text style={styles.retryText}>Try again</Text>
            </PressableScale>
          </View>
        ) : (
          <>
            <Stagger index={0}>
              <View style={styles.hero}>
                <View style={styles.heroTop}>
                  <Text style={styles.heroLabel}>{monthLabel(month)} budget</Text>
                  {budgets.length > 0 ? (
                    <View style={[styles.pill, remaining < 0 && { backgroundColor: colors.expenseRed }]}>
                      <Text style={styles.pillText}>
                        {remaining >= 0 ? `${formatMoney(remaining)} left` : `${formatMoney(-remaining)} over`}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <AnimatedNumber style={styles.heroAmount} value={totalLimit} format={formatMoney} numberOfLines={1} adjustsFontSizeToFit />
                <View style={styles.tiles}>
                  <View style={styles.tile}>
                    <Text style={styles.tileLabel}>Spent</Text>
                    <Text style={styles.tileValue}>{formatMoney(totalSpent)}</Text>
                  </View>
                  <View style={styles.tile}>
                    <Text style={styles.tileLabel}>Remaining</Text>
                    <Text style={styles.tileValue}>{formatMoney(remaining)}</Text>
                  </View>
                </View>
              </View>
            </Stagger>

            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Category Budgets</Text>
              {budgets.length > 0 ? (
                <PressableScale accessibilityRole="button" onPress={() => setEditMode((v) => !v)} hitSlop={10}>
                  <Text style={styles.link}>{editMode ? 'Done' : 'Edit'}</Text>
                </PressableScale>
              ) : null}
            </View>

            {budgets.length === 0 ? (
              <View style={styles.message}>
                <Text style={{ fontSize: 34 }}>🎯</Text>
                <Text style={styles.messageText}>No budgets yet. Set a monthly limit for a category to start tracking.</Text>
                <PressableScale accessibilityRole="button" onPress={() => openForm(null)} style={styles.retry}>
                  <Text style={styles.retryText}>Add a budget</Text>
                </PressableScale>
              </View>
            ) : (
              budgets.map((b, i) => {
                const pct = Math.round(b.percentUsed);
                const st = statusOf(b.percentUsed);
                const bar = b.percentUsed >= 90 ? colors.expenseRed : colors.primary;
                return (
                  <Stagger key={b.id} index={i + 1}>
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel={`${b.category} budget, ${pct} percent used. ${st.text}`}
                      onPress={() => (editMode ? openForm(b) : undefined)}
                      style={styles.row}
                    >
                      <View style={styles.rowTop}>
                        <View style={styles.iconBubble}>
                          <Text style={{ fontSize: 18 }}>{categoryIcon(b.category)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowName}>{b.category}</Text>
                          <Text style={styles.rowSub}>{formatMoney(b.spent)} / {formatMoney(b.monthlyLimit)}</Text>
                        </View>
                        {editMode ? <Ionicons name="create-outline" size={20} color={colors.primary} /> : null}
                      </View>
                      <View style={styles.track}>
                        <View style={[styles.fill, { width: `${Math.min(100, Math.max(0, b.percentUsed))}%`, backgroundColor: bar }]} />
                      </View>
                      <View style={styles.rowBottom}>
                        <Text style={[styles.status, { color: st.color }]}>{st.text}</Text>
                        <Text style={styles.rowSub}>{pct}%</Text>
                      </View>
                    </PressableScale>
                  </Stagger>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={formOpen} transparent animationType="fade" onRequestClose={() => setFormOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{editing ? 'Edit budget' : 'Set a budget'}</Text>
            <Text style={styles.fieldLabel}>Category</Text>
            <TextInput
              style={styles.input}
              value={category}
              onChangeText={setCategory}
              placeholder="e.g. Food"
              placeholderTextColor={colors.helperGrey}
              editable={!editing}
              maxLength={100}
            />
            {!editing && suggestions.length > 0 ? (
              <View style={styles.chips}>
                {suggestions.map((s) => (
                  <PressableScale key={s} accessibilityRole="button" onPress={() => setCategory(s)} style={[styles.chip, category === s && styles.chipActive]}>
                    <Text style={[styles.chipText, category === s && { color: colors.onPrimary }]}>{categoryIcon(s)} {s}</Text>
                  </PressableScale>
                ))}
              </View>
            ) : null}
            <Text style={styles.fieldLabel}>Monthly limit</Text>
            <TextInput
              style={styles.input}
              value={limit}
              onChangeText={setLimit}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.helperGrey}
            />
            {formError ? <Text style={styles.formError}>{formError}</Text> : null}
            <View style={styles.sheetActions}>
              <PressableScale accessibilityRole="button" onPress={() => setFormOpen(false)} style={[styles.sheetBtn, styles.sheetCancel]}>
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </PressableScale>
              <PressableScale accessibilityRole="button" onPress={save} disabled={saving} style={[styles.sheetBtn, styles.sheetSave]}>
                {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.sheetSaveText}>Save</Text>}
              </PressableScale>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg, paddingTop: 52 },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardBg, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  content: { padding: 16, paddingBottom: 40 },
  hero: { backgroundColor: colors.ink, borderRadius: 24, padding: 18 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: colors.inkMuted, fontSize: 12, fontWeight: '600' },
  pill: { backgroundColor: colors.incomeGreen, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  heroAmount: { color: colors.inkText, fontSize: 32, fontWeight: '800', marginTop: 4 },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tile: { flex: 1, backgroundColor: colors.inkSoft, borderRadius: 14, padding: 12 },
  tileLabel: { color: colors.inkMuted, fontSize: 11, fontWeight: '600' },
  tileValue: { color: colors.inkText, fontSize: 15, fontWeight: '700', marginTop: 2 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  link: { fontSize: 14, fontWeight: '600', color: colors.primary },
  row: { backgroundColor: colors.cardBg, borderRadius: 18, padding: 14, marginTop: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBubble: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.trackBg, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  rowSub: { fontSize: 12, color: colors.textSecondary },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.trackBg, marginTop: 12, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  status: { fontSize: 12, fontWeight: '600' },
  message: { alignItems: 'center', gap: 10, padding: 24 },
  messageText: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
  retry: { backgroundColor: colors.primary, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 10 },
  retryText: { color: colors.onPrimary, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 18 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.textPrimary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { backgroundColor: colors.trackBg, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { backgroundColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.primaryDark },
  formError: { color: colors.expenseRed, fontSize: 12, marginTop: 10 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  sheetBtn: { flex: 1, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sheetCancel: { backgroundColor: colors.trackBg },
  sheetCancelText: { color: colors.primaryDark, fontWeight: '700' },
  sheetSave: { backgroundColor: colors.primary },
  sheetSaveText: { color: colors.onPrimary, fontWeight: '700' },
});
