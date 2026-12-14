import { memo, ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AdminScreen, { ErrorNote } from '../components/admin/AdminScreen';
import { handleForbidden } from '../components/admin/adminFailure';
import PasswordField from '../components/PasswordField';
import TextField from '../components/TextField';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { createStaffUser, deleteUser, fetchAdminUsers, resetUserPassword, setUserEnabled } from '../api/admin';
import { failureText } from '../api/authedRequest';
import { validatePasswordRules } from '../passwordRules';
import { roleLabel } from '../menuItems';
import type { AdminUser } from '../adminTypes';
import { colors } from '../theme/colors';

type Dialog = { kind: 'add' } | { kind: 'reset'; user: AdminUser } | { kind: 'delete'; user: AdminUser } | null;

const UserRow = memo(function UserRow({
  user,
  onToggle,
  onReset,
  onDelete,
}: {
  user: AdminUser;
  onToggle: (u: AdminUser) => void;
  onReset: (u: AdminUser) => void;
  onDelete: (u: AdminUser) => void;
}) {
  const isAdmin = user.role === 'SUPER_ADMIN';
  const locked = user.lockedUntil && Date.parse(user.lockedUntil) > Date.now();
  return (
    <View style={[styles.row, !user.enabled && styles.rowDisabled]}>
      <View style={styles.rowTop}>
        <Text style={styles.name} numberOfLines={1}>
          {user.name || user.email}
        </Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>{roleLabel(user.role)}</Text>
        </View>
      </View>
      <Text style={styles.meta} numberOfLines={1}>
        {user.email}
        {user.phone ? `  ${user.phone}` : ''}
      </Text>
      <View style={styles.flags}>
        {!user.enabled ? <Text style={[styles.flag, styles.flagBad]}>Disabled</Text> : null}
        {locked ? <Text style={[styles.flag, styles.flagBad]}>Locked</Text> : null}
        {user.mustChangePassword ? <Text style={styles.flag}>Must change password</Text> : null}
      </View>
      {isAdmin ? null : (
        <View style={styles.actions}>
          <ActionButton label={user.enabled ? 'Disable' : 'Enable'} onPress={() => onToggle(user)} />
          <ActionButton label="Reset password" onPress={() => onReset(user)} />
          {user.role === 'STAFF' ? <ActionButton label="Delete" danger onPress={() => onDelete(user)} /> : null}
        </View>
      )}
    </View>
  );
});

function ActionButton({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, danger && styles.actionDanger]}>
      <Text style={[styles.actionText, danger && { color: colors.expense }]}>{label}</Text>
    </PressableScale>
  );
}

function FormModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </PressableScale>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SubmitButton({ label, onPress, disabled, busy, danger }: { label: string; onPress: () => void; disabled: boolean; busy: boolean; danger?: boolean }) {
  const off = disabled || busy;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      onPress={off ? undefined : onPress}
      style={[styles.submit, danger ? styles.submitDanger : styles.submitPrimary, off && styles.submitOff]}
    >
      {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitText}>{label}</Text>}
    </PressableScale>
  );
}

export default function AdminUsersScreen() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; expired: boolean } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = useCallback(async (reset: boolean, nextPage = 0) => {
    setLoading(true);
    const res = await fetchAdminUsers(nextPage, 50);
    setLoading(false);
    if (res.kind === 'ok') {
      setError(null);
      setUsers((prev) => (reset ? res.data.items : [...prev, ...res.data.items]));
      setPage(res.data.page);
      setHasNext(res.data.hasNext);
      return;
    }
    if (handleForbidden(res)) return;
    setError({ text: failureText(res), expired: res.kind === 'expired' });
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(true);
    }, [load]),
  );

  const toggle = useCallback(
    (u: AdminUser) => {
      const next = !u.enabled;
      Alert.alert(next ? 'Enable account?' : 'Disable account?', next ? `${u.name || u.email} will be able to log in again.` : `${u.name || u.email} will be logged out and cannot log in until you enable the account.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: next ? 'Enable' : 'Disable',
          style: next ? 'default' : 'destructive',
          onPress: async () => {
            const res = await setUserEnabled(u.id, next);
            if (res.kind === 'ok') {
              haptic.success();
              setUsers((prev) => prev.map((x) => (x.id === u.id ? res.data : x)));
              return;
            }
            if (handleForbidden(res)) return;
            Alert.alert('Could not update', failureText(res));
          },
        },
      ]);
    },
    [],
  );

  return (
    <AdminScreen
      title="Users"
      right={
        <PressableScale accessibilityRole="button" accessibilityLabel="Add staff user" onPress={() => setDialog({ kind: 'add' })} style={styles.addBtn}>
          <Ionicons name="person-add-outline" size={20} color={colors.white} />
        </PressableScale>
      }
    >
      {error ? <ErrorNote message={error.text} expired={error.expired} onRetry={() => load(true)} /> : null}
      <FlatList
        data={users}
        keyExtractor={(u) => u.id}
        renderItem={({ item }) => (
          <UserRow user={item} onToggle={toggle} onReset={(u) => setDialog({ kind: 'reset', user: u })} onDelete={(u) => setDialog({ kind: 'delete', user: u })} />
        )}
        contentContainerStyle={styles.list}
        refreshing={loading && users.length === 0}
        onRefresh={() => load(true)}
        ListEmptyComponent={loading ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.empty}>No users.</Text>}
        ListFooterComponent={
          hasNext ? (
            <PressableScale accessibilityRole="button" onPress={() => load(false, page + 1)} style={styles.more}>
              <Text style={styles.moreText}>{loading ? 'Loading...' : 'Load more'}</Text>
            </PressableScale>
          ) : undefined
        }
      />

      {dialog?.kind === 'add' ? <AddStaffDialog onClose={() => setDialog(null)} onDone={() => { setDialog(null); load(true); }} /> : null}
      {dialog?.kind === 'reset' ? <ResetDialog user={dialog.user} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'delete' ? <DeleteDialog user={dialog.user} onClose={() => setDialog(null)} onDone={() => { setDialog(null); load(true); }} /> : null}
    </AdminScreen>
  );
}

function AddStaffDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = validatePasswordRules(password);
  const valid = name.trim().length > 0 && phone.trim().length > 0 && /\S+@\S+\.\S+/.test(email.trim()) && rules.ok;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await createStaffUser({ name: name.trim(), phone: phone.trim(), email: email.trim(), temporaryPassword: password });
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      Alert.alert('Staff user created', 'They must set a new password the first time they log in.');
      onDone();
      return;
    }
    if (handleForbidden(res)) return;
    setError(failureText(res, 'Could not create the user.'));
  };

  return (
    <FormModal title="Add staff user" onClose={onClose}>
      <TextField label="Name" value={name} onChangeText={setName} placeholder="Full name" />
      <TextField label="Phone" value={phone} onChangeText={setPhone} placeholder="Phone number" keyboardType="phone-pad" />
      <TextField label="Email" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" />
      <PasswordField label="Temporary password" value={password} onChangeText={setPassword} placeholder="At least 10 characters, letters and numbers" />
      {password.length > 0 && !rules.ok ? <Text style={styles.hint}>{rules.problems.join(', ')}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <SubmitButton label="Create staff user" onPress={submit} disabled={!valid} busy={busy} />
    </FormModal>
  );
}

function ResetDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = validatePasswordRules(password);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await resetUserPassword(user.id, password);
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      Alert.alert('Password reset', 'Give them the temporary password. They must change it at their next login.');
      onClose();
      return;
    }
    if (handleForbidden(res)) return;
    setError(failureText(res, 'Could not reset the password.'));
  };

  return (
    <FormModal title={`Reset password: ${user.name || user.email}`} onClose={onClose}>
      <PasswordField label="New temporary password" value={password} onChangeText={setPassword} placeholder="At least 10 characters, letters and numbers" />
      {password.length > 0 && !rules.ok ? <Text style={styles.hint}>{rules.problems.join(', ')}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <SubmitButton label="Reset password" onPress={submit} disabled={!rules.ok} busy={busy} />
    </FormModal>
  );
}

function DeleteDialog({ user, onClose, onDone }: { user: AdminUser; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await deleteUser(user.id, password, reason.trim());
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      Alert.alert('User deleted', 'The account and its data were permanently deleted.');
      onDone();
      return;
    }
    if (handleForbidden(res)) return;
    setError(failureText(res, 'Could not delete the user.'));
  };

  return (
    <FormModal title={`Delete ${user.name || user.email}?`} onClose={onClose}>
      <Text style={styles.warn}>
        This permanently deletes this account and all of its data. Ledger entries they made stay in the books without their name. This cannot be undone.
      </Text>
      <TextField label="Reason" value={reason} onChangeText={setReason} placeholder="Why is this account being deleted?" maxLength={300} multiline />
      <PasswordField label="Your password" value={password} onChangeText={setPassword} placeholder="Your own admin password" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <SubmitButton label="Delete permanently" danger onPress={submit} disabled={reason.trim().length === 0 || password.length === 0} busy={busy} />
    </FormModal>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10, paddingBottom: 40 },
  row: { backgroundColor: colors.card, borderRadius: 14, padding: 12, gap: 6 },
  rowDisabled: { opacity: 0.7 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  roleBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.primaryPale },
  roleText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  meta: { fontSize: 12, color: colors.textSecondary },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flag: { fontSize: 11, color: colors.textSecondary, backgroundColor: colors.inputBackground, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  flagBad: { color: colors.expense, backgroundColor: colors.expensePale },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  actionDanger: { backgroundColor: colors.expensePale },
  actionText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  addBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
  more: { minHeight: 44, borderRadius: 22, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  moreText: { color: colors.primaryDark, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.card, borderRadius: 20, padding: 16, maxHeight: '90%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 },
  sheetTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  submit: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  submitPrimary: { backgroundColor: colors.primaryButton },
  submitDanger: { backgroundColor: colors.expense },
  submitOff: { opacity: 0.45 },
  submitText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  hint: { fontSize: 12, color: colors.textSecondary },
  error: { fontSize: 13, color: colors.expense },
  warn: { fontSize: 13, color: colors.textPrimary, backgroundColor: colors.expensePale, padding: 10, borderRadius: 10 },
});
