import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { closeRename, refreshPayeeNames, savePayeeRename, usePayeeNames, useRenameTarget } from '../payeeStore';
import { colors } from '../theme/colors';
import { displayNameFor } from '../utils/payee';

/** Mounted once (tabs layout). Opened by long-pressing a payee name in any list. */
export default function RenamePayeeHost() {
  const raw = useRenameTarget();
  const names = usePayeeNames();
  const [value, setValue] = useState('');

  useEffect(() => {
    void refreshPayeeNames();
  }, []);
  useEffect(() => {
    if (raw !== null) setValue(displayNameFor(raw, names));
    // only reset when a new target opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);

  if (raw === null) return null;

  const save = async () => {
    await savePayeeRename(raw, value);
    closeRename();
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={closeRename}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Rename payee</Text>
          <Text style={styles.sub} numberOfLines={2}>Original name: {raw}</Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            autoFocus
            selectTextOnFocus
            placeholder="Display name"
            accessibilityLabel="Display name"
            style={styles.input}
          />
          <View style={styles.row}>
            <Pressable accessibilityRole="button" onPress={closeRename} style={styles.btn}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={save} style={[styles.btn, styles.save]}>
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.cardBg, borderRadius: 20, padding: 20 },
  title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 4, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 16, color: colors.textPrimary },
  row: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16, gap: 8 },
  btn: { minHeight: 44, minWidth: 80, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cancel: { color: colors.textSecondary, fontWeight: '600' },
  save: { backgroundColor: colors.primary },
  saveText: { color: colors.white, fontWeight: '700' },
});
