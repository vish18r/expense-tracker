import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { contributeToGoal, createGoal, deleteGoal, fetchGoals, goalEmoji, GOAL_ICONS, updateGoal, type Goal, type GoalsResponse } from '../api/goals';
import { formatMoney } from '../format';
import { colors } from '../theme/colors';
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

export default function SavingsGoalsScreen() {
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
      setError("Couldn't load your goals. Check your connection and try again.");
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
    <View style={styles.screen}>
      <View style={styles.navRow}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.navBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </PressableScale>
        <Text style={styles.navTitle} accessibilityRole="header">Savings Goals</Text>
        <PressableScale accessibilityRole="button" accessibilityLabel="Add goal" onPress={() => openForm(null)} style={styles.navBtn}>
          <Ionicons name="add" size={24} color={colors.primary} />
        </PressableScale>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <>
            <Skeleton height={160} radius={24} />
            <Skeleton height={110} radius={18} style={{ marginTop: 14 }} />
          </>
        ) : error ? (
          <View style={styles.message}>
            <Ionicons name="cloud-offline-outline" size={32} color={colors.textSecondary} />
            <Text style={styles.messageText}>{error}</Text>
            <PressableScale accessibilityRole="button" onPress={() => { setLoading(true); load(); }} style={styles.primaryBtnSmall}>
              <Text style={styles.primaryBtnText}>Try again</Text>
            </PressableScale>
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

            {goals.length === 0 ? (
              <View style={styles.message}>
                <Text style={{ fontSize: 34 }}>🎯</Text>
                <Text style={styles.messageText}>No goals yet. Create one to start saving towards it.</Text>
              </View>
            ) : (
              goals.map((g, i) => {
                const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
                return (
                  <Stagger key={g.id} index={i + 2}>
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel={`${g.name}, ${pct} percent saved. Tap for options`}
                      onPress={() => setSheet({ kind: 'actions', goal: g })}
                      style={styles.card}
                    >
                      <View style={styles.cardTop}>
                        <View style={styles.iconBubble}>
                          <Text style={{ fontSize: 20 }}>{goalEmoji(g.icon)}</Text>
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
              })
            )}

            <PressableScale accessibilityRole="button" onPress={() => openForm(null)} style={styles.createBtn}>
              <Text style={styles.primaryBtnText}>Create New Goal</Text>
            </PressableScale>
          </>
        )}
      </ScrollView>

      <Modal visible={sheet !== null} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
          {sheet?.kind === 'actions' ? (
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>{goalEmoji(sheet.goal.icon)} {sheet.goal.name}</Text>
              <PressableScale accessibilityRole="button" onPress={() => openContribute(sheet.goal)} style={[styles.sheetBtn, styles.sheetSave, styles.gap]}>
                <Text style={styles.primaryBtnText}>Add money</Text>
              </PressableScale>
              <PressableScale accessibilityRole="button" onPress={() => openForm(sheet.goal)} style={[styles.sheetBtn, styles.sheetCancel, styles.gap]}>
                <Text style={styles.sheetCancelText}>Edit</Text>
              </PressableScale>
              <PressableScale accessibilityRole="button" onPress={() => confirmDelete(sheet.goal)} style={[styles.sheetBtn, styles.sheetCancel, styles.gap]}>
                <Text style={[styles.sheetCancelText, { color: colors.expenseRed }]}>Delete</Text>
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
                <PressableScale accessibilityRole="button" onPress={() => setSheet(null)} style={[styles.sheetBtn, styles.sheetCancel, { flex: 1 }]}>
                  <Text style={styles.sheetCancelText}>Cancel</Text>
                </PressableScale>
                <PressableScale accessibilityRole="button" disabled={busy} onPress={() => submitContribution(sheet.goal)} style={[styles.sheetBtn, styles.sheetSave, { flex: 1 }]}>
                  {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.primaryBtnText}>Add</Text>}
                </PressableScale>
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
                    <Text style={{ fontSize: 20 }}>{emoji}</Text>
                  </PressableScale>
                ))}
              </View>
              {formError ? <Text style={styles.formError}>{formError}</Text> : null}
              <View style={styles.sheetActions}>
                <PressableScale accessibilityRole="button" onPress={() => setSheet(null)} style={[styles.sheetBtn, styles.sheetCancel, { flex: 1 }]}>
                  <Text style={styles.sheetCancelText}>Cancel</Text>
                </PressableScale>
                <PressableScale accessibilityRole="button" disabled={busy} onPress={() => submitForm(sheet.goal)} style={[styles.sheetBtn, styles.sheetSave, { flex: 1 }]}>
                  {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.primaryBtnText}>Save</Text>}
                </PressableScale>
              </View>
            </View>
          ) : null}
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
  hero: { backgroundColor: colors.cardBg, borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 18 },
  ringWrap: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  heroLabel: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  heroAmount: { fontSize: 26, fontWeight: '800', color: colors.textPrimary, marginTop: 2 },
  heroSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 12 },
  tile: { flex: 1, backgroundColor: colors.cardBg, borderRadius: 16, padding: 12 },
  tileValue: { fontSize: 17, fontWeight: '800', color: colors.primary },
  tileLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  card: { backgroundColor: colors.cardBg, borderRadius: 18, padding: 14, marginTop: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBubble: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.trackBg, alignItems: 'center', justifyContent: 'center' },
  cardName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  cardSub: { fontSize: 12, color: colors.textSecondary },
  cardPct: { fontSize: 15, fontWeight: '800', color: colors.primary },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.trackBg, marginTop: 12, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  saved: { fontSize: 12, fontWeight: '700', color: colors.incomeGreen },
  createBtn: { backgroundColor: colors.primary, borderRadius: 16, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  primaryBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
  primaryBtnSmall: { backgroundColor: colors.primary, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 10 },
  message: { alignItems: 'center', gap: 10, padding: 24 },
  messageText: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 18 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.textPrimary },
  iconRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  iconChoice: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.trackBg, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  iconChoiceActive: { borderColor: colors.primary },
  formError: { color: colors.expenseRed, fontSize: 12, marginTop: 10 },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  sheetBtn: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  gap: { marginTop: 10 },
  sheetCancel: { backgroundColor: colors.trackBg },
  sheetCancelText: { color: colors.primaryDark, fontWeight: '700' },
  cancelPlain: { color: colors.textSecondary, fontWeight: '600' },
  sheetSave: { backgroundColor: colors.primary },
});
