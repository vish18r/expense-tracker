import { EmptyState } from '../ui/kit';
import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import Overlay from '../ui/Overlay';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { contributeToGoal, createGoal, deleteGoal, fetchGoals, goalEmoji, GOAL_ICONS, GOALS_CACHE_KEY, updateGoal, type Goal, type GoalsResponse } from '../api/goals';
import { loadOfflineCache } from '../offlineCache';
import { formatMoney } from '../format';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import Button from '../components/Button';
import PressableScale from '../ui/PressableScale';
import Skeleton from '../ui/Skeleton';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-03-01" -> "Mar 2027" */
function dateLabel(d: string | null): string {
  if (!d) return 'No date';
  const [y, m] = d.split('-').map(Number);
  return `${SHORT_MONTHS[m - 1]} ${y}`;
}

const RING = 120;
const STROKE = 12;

function Ring({ percent, saved, target }: { percent: number; saved: number; target: number }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const r = (RING - STROKE) / 2;
  const circ = 2 * Math.PI * r;
  const filled = (Math.min(100, Math.max(0, percent)) / 100) * circ;
  return (
    <View style={styles.ringWrap} accessible accessibilityLabel={`${percent} percent saved. ${formatMoney(saved)} of ${formatMoney(target)}`}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.trackBg} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={r}
          stroke={colors.primary}
          strokeWidth={STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circ}`}
          rotation={-90}
          origin={`${RING / 2}, ${RING / 2}`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringPct}>{percent}%</Text>
      </View>
    </View>
  );
}

type Sheet = null | { kind: 'form'; goal: Goal | null } | { kind: 'actions'; goal: Goal } | { kind: 'contribute'; goal: Goal };

function SavingsGoalsScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [data, setData] = useState<GoalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);

  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [month, setMonth] = useState(''); // YYYY-MM, optional
  const [icon, setIcon] = useState('shield');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await fetchGoals());
      setError('');
    } catch {
      // Offline: show the copy saved on this phone, if there is one.
      const cached = await loadOfflineCache<GoalsResponse>(GOALS_CACHE_KEY).catch(() => null);
      if (cached) {
        setData(cached.value);
        setError('Offline: showing goals saved on this phone.');
      } else {
        setError("Couldn't load your goals. Check your connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openForm = (goal: Goal | null) => {
    setName(goal?.name ?? '');
    setTarget(goal ? String(goal.targetAmount) : '');
    setMonth(goal?.targetDate ? goal.targetDate.slice(0, 7) : '');
    setIcon(goal?.icon ?? 'shield');
    setFormError('');
    setSheet({ kind: 'form', goal });
  };

  const openContribute = (goal: Goal) => {
    setAmount('');
    setFormError('');
    setSheet({ kind: 'contribute', goal });
  };

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setFormError('');
    try {
      await action();
      haptic.success();
      setSheet(null);
      await load();
    } catch {
      setFormError("Couldn't save. You need to be online to change goals.");
    } finally {
      setBusy(false);
    }
  };

  const submitForm = (goal: Goal | null) => {
    const targetAmount = Number(target.replace(/,/g, ''));
    if (!name.trim()) return setFormError('Give your goal a name.');
    if (!Number.isFinite(targetAmount) || targetAmount <= 0) return setFormError('Enter a target amount greater than 0.');
    if (month.trim() && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month.trim())) return setFormError('Use the month format YYYY-MM, e.g. 2027-03.');
    const input = {
      name: name.trim(),
      icon,
      targetAmount,
      targetDate: month.trim() ? `${month.trim()}-01` : null,
    };
    run(() => (goal ? updateGoal(goal.id, input) : createGoal(input)));
  };

  const submitContribution = (goal: Goal) => {
    const value = Number(amount.replace(/,/g, ''));
    if (!Number.isFinite(value) || value <= 0) return setFormError('Enter an amount greater than 0.');
    run(() => contributeToGoal(goal.id, value));
  };

  const confirmDelete = (goal: Goal) => {
    setSheet(null);
    Alert.alert('Delete goal?', `"${goal.name}" and its saved progress will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteGoal(goal.id);
            haptic.warning();
            await load();
          } catch {
            Alert.alert("Couldn't delete", 'You need to be online to delete a goal.');
          }
        },
      },
    ]);
  };

  const goals = data?.goals ?? [];
  const totalSaved = data?.totalSaved ?? 0;
  const totalTarget = data?.totalTarget ?? 0;
  const percent = data?.percent ?? 0;

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader style={styles.navRow}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>Savings Goals</HeaderTitle>
        <PressableScale accessibilityRole="button" accessibilityLabel="Add goal" onPress={() => openForm(null)} style={styles.navBtn}>
          <Ionicons name="add" size={24} color={colors.primary} />
        </PressableScale>
      </ScreenHeader>

      <FlatList<Goal>
        style={styles.list}
        contentContainerStyle={styles.content}
        data={loading || error ? [] : goals}
        keyExtractor={goal => String(goal.id)}
        showsVerticalScrollIndicator
        ListHeaderComponent={loading ? (
          <>
            <Skeleton height={160} radius={24} />
            <Skeleton height={110} radius={18} style={{ marginTop: 14 }} />
          </>
        ) : error ? (
          <View style={styles.message}>
            <Ionicons name="cloud-offline-outline" size={32} color={colors.textSecondary} />
            <Text style={styles.messageText}>{error}</Text>
            <Button label="Try again" onPress={() => { setLoading(true); load(); }} style={styles.retryBtn} />
          </View>
        ) : (
          <>
            <Stagger index={0}>
              <View style={styles.hero}>
                <Ring percent={percent} saved={totalSaved} target={totalTarget} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroLabel}>Total saved</Text>
                  <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(totalSaved)}</Text>
                  <Text style={styles.heroSub}>of {formatMoney(totalTarget)}</Text>
                </View>
              </View>
            </Stagger>

            <Stagger index={1} style={styles.tiles}>
              <View style={styles.tile}>
                <Text style={styles.tileValue}>{goals.length}</Text>
                <Text style={styles.tileLabel}>Active goals</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileValue}>{percent}%</Text>
                <Text style={styles.tileLabel}>Overall</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(Math.max(0, totalTarget - totalSaved))}</Text>
                <Text style={styles.tileLabel}>Left to go</Text>
              </View>
            </Stagger>
          </>
        )}
        ListEmptyComponent={!loading && !error ? (
          <EmptyState icon="flag-outline" title="No goals yet." body="Create one to start saving towards it." />
        ) : undefined}
        renderItem={({ item: g, index: i }) => {
          const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
          return (
            <Stagger index={Math.min(i + 2, 5)}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`${g.name}, ${pct} percent saved. Tap for options`}
                onPress={() => setSheet({ kind: 'actions', goal: g })}
                style={styles.card}
              >
                <View style={styles.cardTop}>
                  <View style={styles.iconBubble}>
                    <Text style={{ fontSize: typeScale.heading }}>{goalEmoji(g.icon)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardName}>{g.name}</Text>
                    <Text style={styles.cardSub}>Target · {dateLabel(g.targetDate)}</Text>
                  </View>
                  <Text style={styles.cardPct}>{pct}%</Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%` }]} />
                </View>
                <View style={styles.cardBottom}>
                  <Text style={styles.saved}>{formatMoney(g.savedAmount)} saved</Text>
                  <Text style={styles.cardSub}>{formatMoney(Math.max(0, g.targetAmount - g.savedAmount))} to go</Text>
                </View>
              </PressableScale>
            </Stagger>
          );
        }}
        ListFooterComponent={!loading && !error ? (
          <Button label="Create New Goal" onPress={() => openForm(null)} style={styles.createBtn} />
        ) : undefined}
      />

      <Overlay visible={sheet !== null} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.backdrop}>
          <ScrollView
            key={sheet?.kind}
            contentContainerStyle={styles.sheetContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator
          >
            {sheet?.kind === 'actions' ? (
              <View style={styles.sheet}>
                <Text style={styles.sheetTitle}>{goalEmoji(sheet.goal.icon)} {sheet.goal.name}</Text>
                <Button label="Add money" onPress={() => openContribute(sheet.goal)} style={styles.gap} />
                <Button label="Edit" variant="outline" onPress={() => openForm(sheet.goal)} style={styles.gap} />
                <PressableScale accessibilityRole="button" onPress={() => confirmDelete(sheet.goal)} style={[styles.sheetBtn, styles.sheetCancel, styles.gap]}>
                  <Text style={[styles.sheetCancelText, { color: colors.expense }]}>Delete</Text>
                </PressableScale>
                <PressableScale accessibilityRole="button" onPress={() => setSheet(null)} style={[styles.sheetBtn, styles.gap]}>
                  <Text style={styles.cancelPlain}>Cancel</Text>
                </PressableScale>
              </View>
            ) : sheet?.kind === 'contribute' ? (
              <View style={styles.sheet}>
                <Text style={styles.sheetTitle}>Add money to {sheet.goal.name}</Text>
                <Text style={styles.fieldLabel}>Amount</Text>
                <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.helperGrey} autoFocus />
                {formError ? <Text style={styles.formError}>{formError}</Text> : null}
                <View style={styles.sheetActions}>
                  <Button label="Cancel" variant="outline" onPress={() => setSheet(null)} style={styles.half} />
                  <Button label="Add" disabled={busy} loading={busy} onPress={() => submitContribution(sheet.goal)} style={styles.half} />
                </View>
              </View>
            ) : sheet?.kind === 'form' ? (
              <View style={styles.sheet}>
                <Text style={styles.sheetTitle}>{sheet.goal ? 'Edit goal' : 'New goal'}</Text>
                <Text style={styles.fieldLabel}>Name</Text>
                <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Emergency Fund" placeholderTextColor={colors.helperGrey} maxLength={100} />
                <Text style={styles.fieldLabel}>Target amount</Text>
                <TextInput style={styles.input} value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.helperGrey} />
                <Text style={styles.fieldLabel}>Target month (optional, YYYY-MM)</Text>
                <TextInput style={styles.input} value={month} onChangeText={setMonth} placeholder="2027-03" placeholderTextColor={colors.helperGrey} maxLength={7} keyboardType="numbers-and-punctuation" />
                <Text style={styles.fieldLabel}>Icon</Text>
                <View style={styles.iconRow}>
                  {Object.entries(GOAL_ICONS).map(([key, emoji]) => (
                    <PressableScale
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={key}
                      accessibilityState={{ selected: icon === key }}
                      onPress={() => setIcon(key)}
                      style={[styles.iconChoice, icon === key && styles.iconChoiceActive]}
                    >
                      <Text style={{ fontSize: typeScale.heading }}>{emoji}</Text>
                    </PressableScale>
                  ))}
                </View>
                {formError ? <Text style={styles.formError}>{formError}</Text> : null}
                <View style={styles.sheetActions}>
                  <Button label="Cancel" variant="outline" onPress={() => setSheet(null)} style={styles.half} />
                  <Button label="Save" disabled={busy} loading={busy} onPress={() => submitForm(sheet.goal)} style={styles.half} />
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Overlay>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingTop: space.xs },
  list: { flex: 1 },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  content: { padding: 20, paddingBottom: space.md },
  hero: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 20, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  ringWrap: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontWeight: fonts.bold, fontSize: typeScale.title, color: colors.textPrimary },
  heroLabel: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textSecondary },
  heroAmount: { fontWeight: fonts.bold, fontSize: typeScale.title, color: colors.textPrimary, marginTop: 2, fontVariant: ['tabular-nums'] },
  heroSub: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 2 },
  tiles: { flexDirection: 'row', gap: space.xs, marginTop: space.xs },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, padding: 12 },
  tileValue: { fontWeight: fonts.bold, fontSize: typeScale.body, color: colors.primary, fontVariant: ['tabular-nums'] },
  tileLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, marginTop: space.xs },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBubble: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  cardName: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  cardSub: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  cardPct: { fontWeight: fonts.bold, fontSize: typeScale.body, color: colors.primary },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.primaryPale, marginTop: space.sm, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
  saved: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: colors.income, fontVariant: ['tabular-nums'] },
  createBtn: { marginTop: space.md },
  retryBtn: { width: undefined, paddingHorizontal: 20 },
  half: { flex: 1, width: undefined },
  message: { alignItems: 'center', gap: 12, padding: space.md },
  messageText: { fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textSecondary, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheetContent: { flexGrow: 1, justifyContent: 'center', padding: space.sm },
  sheet: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.md },
  sheetTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  fieldLabel: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.sm, marginBottom: space.xs },
  input: { backgroundColor: colors.inputBackground, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textPrimary },
  iconRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  iconChoice: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  iconChoiceActive: { borderColor: colors.primary, backgroundColor: colors.primaryPale },
  formError: { fontWeight: fonts.medium, color: colors.expense, fontSize: typeScale.caption, marginTop: 12 },
  sheetActions: { flexDirection: 'row', gap: space.xs, marginTop: space.md },
  sheetBtn: { height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  gap: { marginTop: space.xs },
  sheetCancel: { backgroundColor: colors.surface },
  sheetCancelText: { fontWeight: fonts.semiBold, color: colors.expense, fontSize: typeScale.body },
  cancelPlain: { fontWeight: fonts.semiBold, color: colors.textSecondary, fontSize: typeScale.body },
});

export default withScreen(SavingsGoalsScreen);
