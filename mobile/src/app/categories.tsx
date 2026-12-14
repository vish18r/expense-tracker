import { useCallback, useState } from 'react';
import RoleGuard from '../components/RoleGuard';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import {
  addCategory,
  countTransactionsInCategory,
  deleteCategory,
  listCategories,
  renameCategory,
  type Category,
  type TxType,
} from '../db';
import { colors } from '../theme/colors';

type Section = { title: string; type: TxType; data: Category[] };

function CategoriesScreenInner() {
  const [sections, setSections] = useState<Section[]>([]);
  const [name, setName] = useState('');
  const [newType, setNewType] = useState<TxType>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState('');

  const load = useCallback(async () => {
    const [expense, income] = await Promise.all([
      listCategories('expense'),
      listCategories('income'),
    ]);
    setSections([
      { title: 'Expense categories', type: 'expense', data: expense },
      { title: 'Income categories', type: 'income', data: income },
    ]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const add = async () => {
    if (!name.trim()) return;
    await addCategory(name, newType);
    setName('');
    load();
  };

  const remove = async (c: Category) => {
    const used = await countTransactionsInCategory(c.name, c.type);
    const usage =
      used === 0
        ? 'No entries use it.'
        : `${used} ${used === 1 ? 'entry uses' : 'entries use'} it. They keep the name "${c.name}".`;
    Alert.alert('Delete category?', `"${c.name}" will be removed from the list. ${usage}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteCategory(c.id);
          load();
        },
      },
    ]);
  };

  const startEdit = (c: Category) => {
    setEditing(c);
    setEditName(c.name);
    setEditError('');
  };

  const saveEdit = async () => {
    if (!editing) return;
    const result = await renameCategory(editing.id, editName);
    if (!result.ok) {
      setEditError(result.message);
      return;
    }
    setEditing(null);
    load();
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <View style={styles.addBox}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="New category name"
          placeholderTextColor={colors.textSecondary}
          style={styles.input}
          accessibilityLabel="New category name"
        />
        <Pressable
          onPress={() => setNewType(newType === 'expense' ? 'income' : 'expense')}
          style={styles.typeBtn}
          accessibilityRole="button"
          accessibilityLabel={`Category type: ${newType}. Tap to switch`}
        >
          <Text style={styles.typeText}>{newType === 'expense' ? 'Expense' : 'Income'}</Text>
        </Pressable>
        <Pressable onPress={add} style={styles.addBtn} accessibilityRole="button" accessibilityLabel="Add category">
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={{ padding: 16, paddingTop: 0 }}
        keyboardShouldPersistTaps="handled"
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.rowText}>{item.name}</Text>
            <View style={styles.rowActions}>
              <Pressable
                onPress={() => startEdit(item)}
                style={styles.iconBtn}
                accessibilityRole="button"
                accessibilityLabel={`Rename ${item.name}`}
              >
                <Ionicons name="create-outline" size={20} color={colors.primaryButton} />
              </Pressable>
              <Pressable
                onPress={() => remove(item)}
                style={styles.iconBtn}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${item.name}`}
              >
                <Ionicons name="trash-outline" size={20} color={colors.expenseRed} />
              </Pressable>
            </View>
          </View>
        )}
      />

      <Modal visible={editing !== null} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Rename category</Text>
            <TextInput
              value={editName}
              onChangeText={(t) => {
                setEditName(t);
                setEditError('');
              }}
              style={styles.modalInput}
              autoFocus
              placeholder="Category name"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Category name"
            />
            {editError ? <Text style={styles.error}>{editError}</Text> : null}
            <Text style={styles.modalHint}>Entries that use this category are renamed too.</Text>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditing(null)} style={styles.modalBtn} accessibilityRole="button">
                <Text style={styles.modalCancel}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveEdit} style={[styles.modalBtn, styles.modalSave]} accessibilityRole="button">
                <Text style={styles.addText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  addBox: { flexDirection: 'row', gap: 8, padding: 16, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.textPrimary,
  },
  modalInput: { backgroundColor: colors.white, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, minHeight: 48, fontSize: 15, color: colors.textPrimary },
  typeBtn: { minHeight: 44, justifyContent: 'center', backgroundColor: colors.white, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10 },
  typeText: { color: colors.primaryButton, fontWeight: '600' },
  addBtn: { minHeight: 44, justifyContent: 'center', backgroundColor: colors.primaryButton, borderRadius: 10, paddingHorizontal: 14 },
  addText: { color: colors.white, fontWeight: '700' },
  sectionTitle: { fontWeight: '700', color: colors.textSecondary, marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.white, borderRadius: 10, paddingLeft: 12, paddingRight: 4, minHeight: 52, marginBottom: 6 },
  rowText: { flex: 1, fontSize: 15, color: colors.textPrimary },
  rowActions: { flexDirection: 'row' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', backgroundColor: colors.white, borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 },
  modalHint: { fontSize: 12, color: colors.textSecondary, marginTop: 8 },
  error: { color: colors.expenseRed, fontSize: 13, marginTop: 6 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  modalBtn: { minHeight: 44, minWidth: 80, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  modalSave: { backgroundColor: colors.primaryButton },
  modalCancel: { color: colors.textSecondary, fontWeight: '600' },
});

export default function CategoriesScreen() {
  return (
    <RoleGuard>
      <CategoriesScreenInner />
    </RoleGuard>
  );
}
