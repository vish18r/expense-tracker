import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import Overlay from '../ui/Overlay';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { closeRename, refreshPayeeNames, savePayeeRename, usePayeeNames, useRenameTarget } from '../payeeStore';
import { displayNameFor } from '../utils/payee';
import { useStyles } from '../themeMode';
import type { Palette } from '../theme';

/** Mounted once (tabs layout). Opened by long-pressing a payee name in any list. */
export default function RenamePayeeHost() {
  const styles = useStyles(makeStyles);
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
    <Overlay transparent animationType="fade" visible onRequestClose={closeRename}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.backdrop}>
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
    </Overlay>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: space.md },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 20 },
  title: { fontSize: typeScale.heading, fontWeight: '700', color: colors.textPrimary },
  sub: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xxs, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: typeScale.body, color: colors.textPrimary },
  row: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: space.sm, gap: space.xs },
  btn: { minHeight: 44, minWidth: 80, paddingHorizontal: 20, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cancel: { color: colors.textSecondary, fontWeight: '600' },
  save: { backgroundColor: colors.primary },
  saveText: { color: colors.onPrimary, fontWeight: '700' },
});
