import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Button from '../components/Button';
import PasswordField from '../components/PasswordField';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { fonts } from '../theme';
import { canDeleteAccount, runAccountDeletion } from '../accountDeletion';
import { realDeleteFlowDeps } from '../accountWipe';
import { fetchBackupJson } from '../api/account';
import { APP_NAME } from '../brand';

const WILL_BE_DELETED = [
  'All your entries (income and expenses)',
  'Your budgets, categories and savings goals',
  'Your chat history with the assistant',
  'Your reminders and settings',
  'All data stored on this phone, including receipts and your profile photo',
];

const BACKUP_FILE = () => `${FileSystem.cacheDirectory}expense-tracker-backup.json`;

function DeleteAccountScreen() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);

  const enabled = canDeleteAccount(password) && !busy;

  const downloadData = useCallback(async () => {
    setBackingUp(true);
    setError(null);
    try {
      const json = await fetchBackupJson();
      const uri = BACKUP_FILE();
      await FileSystem.writeAsStringAsync(uri, json);
      await Share.share(Platform.OS === 'ios' ? { url: uri } : { message: json, title: `${APP_NAME} data` });
    } catch {
      setError('Could not download your data. Check your connection and try again.');
      setRetryable(false);
    } finally {
      setBackingUp(false);
    }
  }, []);

  const submit = useCallback(async () => {
    if (!canDeleteAccount(password)) return;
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
  }, [password]);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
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

        <Button
          label="Download my data first"
          accessibilityLabel="Download my data first"
          onPress={downloadData}
          disabled={backingUp || busy}
          loading={backingUp}
          variant="outline"
        />

        <PasswordField
          label="Your password"
          value={password}
          onChangeText={setPassword}
          placeholder="Enter your current password"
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
          {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.deleteText}>Delete my account permanently</Text>}
        </PressableScale>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, gap: space.sm, paddingBottom: space.md },
  warning: { backgroundColor: colors.expensePale, borderRadius: 20, padding: space.sm, gap: space.xs, borderWidth: 1, borderColor: colors.cardBorder },
  warningHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  warningTitle: { flex: 1, fontSize: typeScale.body, fontWeight: fonts.semiBold, color: colors.textPrimary },
  warningText: { fontSize: typeScale.caption, color: colors.textPrimary, marginTop: space.xxs },
  bulletRow: { flexDirection: 'row', gap: space.xs, paddingRight: space.xs },
  bullet: { fontSize: typeScale.body, color: colors.textPrimary },
  bulletText: { flex: 1, fontSize: typeScale.body, color: colors.textPrimary, lineHeight: 20 },
  warningStrong: { fontSize: typeScale.body, fontWeight: fonts.semiBold, color: colors.expense, marginTop: space.xxs },
  errorBox: { backgroundColor: colors.expensePale, borderRadius: 16, padding: space.sm, gap: space.xs },
  errorText: { color: colors.textPrimary, fontSize: typeScale.body, lineHeight: 20 },
  retryBtn: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.expense,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { color: colors.expense, fontWeight: fonts.semiBold },
  deleteBtn: { minHeight: 52, borderRadius: 16, backgroundColor: colors.expense, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  deleteBtnDisabled: { opacity: 0.4 },
  deleteText: { color: colors.onExpense, fontWeight: fonts.semiBold, fontSize: typeScale.body },
});

export default withScreen(DeleteAccountScreen, { bottom:true });
