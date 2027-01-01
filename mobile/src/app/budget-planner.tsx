import {actionSurface} from '../theme';
import {scale as typeScale} from '../typography';
import { space } from '../ui/designTokens';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import Overlay from '../ui/Overlay';
import {Highlight} from '../components/SearchBar';
import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Chip from '../ui/Chip';
import Button from '../components/Button';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { budgetCacheKey, createBudget, fetchBudgetStatus, updateBudget, type BudgetStatus } from '../api/budgets';
import { loadOfflineCache } from '../offlineCache';
import CategoryGlyph from '../ui/CategoryGlyph';
import { listCategories } from '../db';
import { currentMonth, formatMoney, monthLabel } from '../format';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import AnimatedNumber from '../ui/AnimatedNumber';
import PressableScale from '../ui/PressableScale';
import Skeleton from '../ui/Skeleton';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

function statusOf(pct: number, colors: Palette): { text: string; color: string } {
  if (pct > 100) return { text: 'Over budget', color: colors.expense };
  if (pct >= 90) return { text: 'Almost over limit', color: colors.expense };
  return { text: 'On track', color: colors.income };
}

function BudgetPlannerScreen() {
  const query = '';
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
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
      // Offline: show the copy saved on this phone for this month, if there is one.
      const cached = await loadOfflineCache<BudgetStatus[]>(budgetCacheKey(month)).catch(() => null);
      if (cached) {
        setBudgets(cached.value);
        setError('Offline: showing budgets saved on this phone.');
      } else {
        setError("Couldn't load your budgets. Check your connection and try again.");
      }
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
      <ScreenHeader style={styles.navRow}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>Budget Planner</HeaderTitle>
        <PressableScale accessibilityRole="button" accessibilityLabel="Add budget" onPress={() => openForm(null)} style={styles.navBtn}>
          <Ionicons name="add" size={24} color={colors.primary} />
        </PressableScale>
      </ScreenHeader>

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
                    <View style={[styles.pill, remaining < 0 && { backgroundColor: colors.expensePale }]}>
                      <Text style={[styles.pillText, remaining < 0 && { color: colors.expense }]}>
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
                <Text style={{ fontSize: typeScale.display }}>🎯</Text>
                <Text style={styles.messageText}>No budgets yet. Set a monthly limit for a category to start tracking.</Text>
                <PressableScale accessibilityRole="button" onPress={() => openForm(null)} style={styles.retry}>
                  <Text style={styles.retryText}>Add a budget</Text>
                </PressableScale>
              </View>
            ) : (
              budgets.map((b, i) => {
                const pct = Math.round(b.percentUsed);
                const st = statusOf(b.percentUsed, colors);
                const bar = b.percentUsed >= 90 ? colors.expenseFill : colors.primary;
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
                          <CategoryGlyph name={b.category} size={20} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowName}><Highlight query={query} text={b.category}/></Text>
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

      <Overlay visible={formOpen} transparent animationType="fade" onRequestClose={() => setFormOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.backdrop}>
          <View style={{ flexShrink: 1 }}>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>{editing ? 'Edit budget' : 'Set a budget'}</Text>
              <ScrollView
                style={styles.formBody}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator
              >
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
                {!editing && suggestions.length > 0 ? (
                  <View>
                    <Text style={styles.fieldLabel}>Suggested categories</Text>
                    <View style={styles.chips}>
                      {suggestions.map((s) => (
                        <Chip key={s} label={s} selected={category === s} onPress={() => setCategory(s)} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </ScrollView>
              <View style={styles.sheetActions}>
                <Button label="Cancel" variant="outline" onPress={() => setFormOpen(false)} style={styles.half} />
                <Button label="Save" onPress={save} disabled={saving} loading={saving} style={styles.half} />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Overlay>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingTop: space.xs },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  content: { padding: 20, paddingBottom: space.md },
  hero: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 20 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { fontWeight: fonts.medium, color: colors.textSecondary, fontSize: typeScale.caption },
  pill: { backgroundColor: colors.incomePale, borderRadius: 999, paddingHorizontal: 12, paddingVertical: space.xxs },
  pillText: { fontWeight: fonts.semiBold, color: colors.income, fontSize: typeScale.caption },
  heroAmount: { fontWeight: fonts.bold, color: colors.textPrimary, fontSize: typeScale.display, marginTop: space.xxs, fontVariant: ['tabular-nums'] },
  tiles: { flexDirection: 'row', gap: space.xs, marginTop: space.sm },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 12 },
  tileLabel: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption },
  tileValue: { fontWeight: fonts.semiBold, color: colors.textPrimary, fontSize: typeScale.body, marginTop: 2, fontVariant: ['tabular-nums'] },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.md, marginBottom: space.xs },
  sectionTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  link: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.primary },
  row: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, marginTop: space.xs },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBubble: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  rowName: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  rowSub: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.primaryPale, marginTop: space.sm, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
  status: { fontWeight: fonts.semiBold, fontSize: typeScale.caption },
  message: { alignItems: 'center', gap: 12, padding: space.md },
  messageText: { fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center' },
  retry: { ...actionSurface(colors), borderRadius: 16, paddingHorizontal: 20, paddingVertical: 12 },
  retryText: { fontWeight: fonts.semiBold, color: colors.blackTheme ? colors.textPrimary : colors.onPrimary, fontSize: typeScale.body },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: space.sm },
  formBody: { flexGrow: 0, flexShrink: 1 },
  sheet: { maxHeight: '100%', flexShrink: 1, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.md },
  sheetTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  fieldLabel: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.sm, marginBottom: space.xs },
  input: { backgroundColor: colors.inputBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textPrimary },
  half: { flex: 1, width: undefined },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  formError: { fontWeight: fonts.medium, color: colors.expense, fontSize: typeScale.caption, marginTop: 12 },
  sheetActions: { flexDirection: 'row', gap: space.xs, marginTop: space.sm },
});

export default withScreen(BudgetPlannerScreen, { top:true, bottom:true });
