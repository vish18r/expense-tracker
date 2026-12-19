import { useCallback, useState } from 'react';
import RoleGuard from '../components/RoleGuard';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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
  refreshCategoryIcons,
  renameCategory,
  setCategoryIcon,
  type Category,
  type TxType,
} from '../db';
import { CATEGORY_ICON_CHOICES, categoryGlyphName, isGlyphName, suggestCategoryIcon, type GlyphName } from '../categoryIcons';
import CategoryGlyph from '../ui/CategoryGlyph';
import Button from '../components/Button';
import Chip from '../ui/Chip';
import { categoryStyle } from '../categoryStyle';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

type Section = { title: string; type: TxType; data: Category[] };

/** Horizontal strip of icons. `selected` is the icon in use; the suggestion is shown until the user picks one. */
function IconPicker({ name, selected, onPick }: { name: string; selected: GlyphName; onPick: (g: GlyphName) => void }) {
  const styles = useStyles(makeStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.picker}>
      {CATEGORY_ICON_CHOICES.map((c) => {
        const active = c.glyph === selected;
        const style = categoryStyle(name, c.glyph);
        return (
          <Pressable
            key={c.glyph}
            onPress={() => onPick(c.glyph)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Icon: ${c.label}`}
            style={[styles.pickerItem, active && { backgroundColor: style.color, borderColor: style.color }]}
          >
            <Ionicons name={c.glyph} size={22} color={active ? style.onColor : style.color} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function CategoriesScreenInner() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [sections, setSections] = useState<Section[]>([]);
  const [name, setName] = useState('');
  const [newType, setNewType] = useState<TxType>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState('');
  /** The icon the user picked for the new category; null means "use the suggestion from the name". */
  const [newIcon, setNewIcon] = useState<GlyphName | null>(null);
  const [editPick, setEditPick] = useState<GlyphName | null>(null);

  const load = useCallback(async () => {
    await refreshCategoryIcons();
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
    await addCategory(name, newType, newIcon);
    setName('');
    setNewIcon(null);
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
    setEditPick(isGlyphName(c.icon) ? c.icon : null);
    setEditError('');
  };

  const saveEdit = async () => {
    if (!editing) return;
    const result = await renameCategory(editing.id, editName);
    if (!result.ok) {
      setEditError(result.message);
      return;
    }
    await setCategoryIcon(editing.id, editPick);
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
        <View style={styles.addRow}>
          <CategoryGlyph name={name} size={26} />
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="New category name"
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            accessibilityLabel="New category name"
          />
          <Chip
            label={newType === 'expense' ? 'Expense' : 'Income'}
            selected
            onPress={() => setNewType(newType === 'expense' ? 'income' : 'expense')}
          />
          <Button label="Add" onPress={add} variant="solid" accessibilityLabel="Add category" style={styles.addBtn} />
        </View>
        <Text style={styles.pickerLabel}>Icon (suggested from the name until you pick one)</Text>
        <IconPicker name={name} selected={categoryGlyphName(name, newIcon)} onPick={setNewIcon} />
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
            <CategoryGlyph name={item.name} size={22} />
            <Text style={[styles.rowText, { marginLeft: 10 }]}>{item.name}</Text>
            <View style={styles.rowActions}>
              <Pressable
                onPress={() => startEdit(item)}
                style={styles.iconBtn}
                accessibilityRole="button"
                accessibilityLabel={`Rename ${item.name}`}
              >
                <Ionicons name="create-outline" size={20} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => remove(item)}
                style={styles.iconBtn}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${item.name}`}
              >
                <Ionicons name="trash-outline" size={20} color={colors.expense} />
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
            <Text style={styles.pickerLabel}>Icon</Text>
            <IconPicker name={editName} selected={categoryGlyphName(editName, editPick)} onPick={setEditPick} />
            <Text style={styles.modalHint}>Entries that use this category are renamed too.</Text>
            <View style={styles.modalActions}>
              <Button label="Save" onPress={saveEdit} variant="solid" />
              <Button label="Cancel" onPress={() => setEditing(null)} variant="ghost" />
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  addBox: { gap: 8, padding: 16 },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  pickerLabel: { fontSize: 12, color: colors.textSecondary },
  picker: { flexGrow: 0 },
  pickerItem: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.textPrimary,
  },
  modalInput: { backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, minHeight: 48, fontSize: 15, color: colors.textPrimary },
  addBtn: { width: undefined, height: 44, paddingHorizontal: 14 },
  sectionTitle: { fontWeight: '700', color: colors.textSecondary, marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderRadius: 10, paddingLeft: 12, paddingRight: 4, minHeight: 52, marginBottom: 6 },
  rowText: { flex: 1, fontSize: 15, color: colors.textPrimary },
  rowActions: { flexDirection: 'row' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', backgroundColor: colors.card, borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 },
  modalHint: { fontSize: 12, color: colors.textSecondary, marginTop: 8 },
  error: { color: colors.expense, fontSize: 13, marginTop: 6 },
  modalActions: { gap: 10, marginTop: 16 },
});

export default function CategoriesScreen() {
  return (
    <RoleGuard>
      <CategoriesScreenInner />
    </RoleGuard>
  );
}
