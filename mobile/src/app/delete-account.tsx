import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import PasswordField from '../components/PasswordField';
import TextField from '../components/TextField';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { colors } from '../theme/colors';
import { CONFIRM_WORD, canDeleteAccount, runAccountDeletion } from '../accountDeletion';
import { realDeleteFlowDeps } from '../accountWipe';
import { fetchBackupJson } from '../api/account';

const WILL_BE_DELETED = [
  'All your entries (income and expenses)',
  'Your budgets, categories and savings goals',
  'Your chat history with the assistant',
  'Your reminders and settings',
  'All data stored on this phone, including receipts and your profile photo',
];

const BACKUP_FILE = () => `${FileSystem.cacheDirectory}expense-tracker-backup.json`;

export default function DeleteAccountScreen() {
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);

  const enabled = canDeleteAccount(password, typed) && !busy;

  const downloadData = useCallback(async () => {
    setBackingUp(true);
    setError(null);
    try {
      const json = await fetchBackupJson();
      const uri = BACKUP_FILE();
      await FileSystem.writeAsStringAsync(uri, json);
      await Share.share(Platform.OS === 'ios' ? { url: uri } : { message: json, title: 'Expense Tracker data' });
    } catch {
      setError('Could not download your data. Check your connection and try again.');
      setRetryable(false);
    } finally {
      setBackingUp(false);
    }
  }, []);

  const submit = useCallback(async () => {
    if (!canDeleteAccount(password, typed)) return;
    setBusy(true);
    setError(null);
    setRetryable(false);
    try {
      const result = await runAccountDeletion(password, realDeleteFlowDeps);
      if (result.status === 'deleted') {
        haptic.success();
        router.replace({ pathname: '/onboarding', params: { deleted: '1' } });
        return;
      }
      haptic.warning();
      setError(result.message);
      setRetryable(result.status === 'failed' && result.retryable);
    } finally {
      setBusy(false);
    }
  }, [password, typed]);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.warning} accessibilityRole="alert">
          <View style={styles.warningHead}>
            <Ionicons name="warning" size={22} color={colors.expense} />
            <Text style={styles.warningTitle}>This permanently deletes your account</Text>
          </View>
          <Text style={styles.warningText}>The following will be deleted and cannot be recovered:</Text>
          {WILL_BE_DELETED.map((line) => (
            <View key={line} style={styles.bulletRow}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.bulletText}>{line}</Text>
            </View>
          ))}
          <Text style={styles.warningStrong}>This cannot be undone.</Text>
        </View>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Download my data first"
          onPress={downloadData}
          disabled={backingUp || busy}
          style={styles.secondaryBtn}
        >
          {backingUp ? (
            <ActivityIndicator color={colors.primaryButton} />
          ) : (
            <>
              <Ionicons name="download-outline" size={20} color={colors.primaryButton} />
              <Text style={styles.secondaryText}>Download my data first</Text>
            </>
          )}
        </PressableScale>

        <PasswordField
          label="Your password"
          value={password}
          onChangeText={setPassword}
          placeholder="Enter your current password"
        />
        <TextField
          label={`Type ${CONFIRM_WORD} to confirm`}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={CONFIRM_WORD}
        />

        {error ? (
          <View style={styles.errorBox} accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text style={styles.errorText}>{error}</Text>
            {retryable ? (
              <PressableScale accessibilityRole="button" accessibilityLabel="Retry" onPress={submit} style={styles.retryBtn}>
                <Text style={styles.retryText}>Retry</Text>
              </PressableScale>
            ) : null}
          </View>
        ) : null}

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Delete my account permanently"
          accessibilityState={{ disabled: !enabled, busy }}
          onPress={submit}
          disabled={!enabled}
          style={[styles.deleteBtn, !enabled && styles.deleteBtnDisabled]}
        >
          {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.deleteText}>Delete my account permanently</Text>}
        </PressableScale>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  warning: { backgroundColor: colors.expensePale, borderRadius: 14, padding: 14, gap: 6 },
  warningHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  warningTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  warningText: { fontSize: 13, color: colors.textPrimary, marginTop: 2 },
  bulletRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  bullet: { fontSize: 14, color: colors.textPrimary },
  bulletText: { flex: 1, fontSize: 14, color: colors.textPrimary },
  warningStrong: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginTop: 4 },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryText: { color: colors.primaryButton, fontWeight: '700' },
  errorBox: { backgroundColor: colors.expensePale, borderRadius: 12, padding: 12, gap: 8 },
  errorText: { color: colors.textPrimary, fontSize: 14 },
  retryBtn: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.expense,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { color: colors.expense, fontWeight: '700' },
  deleteBtn: { minHeight: 52, borderRadius: 12, backgroundColor: colors.expense, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  deleteBtnDisabled: { opacity: 0.4 },
  deleteText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});
