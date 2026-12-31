import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import Overlay from '../ui/Overlay';
import SearchResults from '../components/SearchResults';
import SearchBar,{Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import {useState as useQueryState} from 'react';
import { useCallback, useState } from 'react';
import RoleGuard from '../components/RoleGuard';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import Stagger from '../ui/Stagger';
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
import { fonts, type Palette } from '../theme';
import { SectionTitle } from '../ui/kit';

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
  const [payees,setPayees]=useState(false);
  const [query,setQuery]=useQueryState('');
  const matches=matcher(query);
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

  const found=sections.map(g=>({...g,data:g.data.filter(x=>matches(x.name))})).filter(g=>g.data.length);
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <View style={{flexDirection:'row',gap:10,padding:12}}>
        <Chip label="Categories" selected={!payees} onPress={()=>setPayees(false)}/>
        <Chip label="Payees" selected={payees} onPress={()=>setPayees(true)}/>
      </View>
      {payees?<SearchResults scope="Payees" browse/>:<>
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

      <SearchBar label="Search categories" onChange={setQuery} empty={!found.length}/>
      <SectionList
        sections={found}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={{ padding: 20, paddingTop: 0 }}
        keyboardShouldPersistTaps="handled"
        renderSectionHeader={({ section }) => (
          <SectionTitle>{section.title}</SectionTitle>
        )}
        renderItem={({ item, index }) => (
          <Stagger index={index}><View style={styles.row}>
            <View style={styles.avatar}>
              <CategoryGlyph name={item.name} size={22} />
            </View>
            <Text style={[styles.rowText, { marginLeft: 10 }]}><Highlight query={query} text={item.name}/></Text>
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
          </View></Stagger>
        )}
      />

      <Overlay visible={editing !== null} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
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
      </Overlay>
      </>}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  addBox: { gap: 12, margin: space.sm, padding: space.sm, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder },
  addRow: { flexDirection: 'row', gap: space.xs, alignItems: 'center' },
  pickerLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  picker: { flexGrow: 0 },
  pickerItem: {
    width: 44,
    height: 44,
    borderRadius: 14,
    marginRight: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  input: {
    flex: 1,
    backgroundColor: colors.inputBackground,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontWeight: fonts.regular,
    fontSize: typeScale.body,
    color: colors.textPrimary,
  },
  modalInput: { backgroundColor: colors.inputBackground, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 12, minHeight: 48, fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textPrimary },
  addBtn: { width: undefined, minHeight: 44, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, paddingLeft: 12, paddingRight: space.xxs, minHeight: 64, marginBottom: space.xs },
  avatar: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  rowActions: { flexDirection: 'row' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: space.md },
  modal: { width: '100%', backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.md },
  modalTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary, marginBottom: space.sm },
  modalHint: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xs },
  error: { fontWeight: fonts.medium, color: colors.expense, fontSize: typeScale.caption, marginTop: 6 },
  modalActions: { gap: space.xs, marginTop: space.sm },
});

function CategoriesScreen() {
  return (
    <RoleGuard>
      <CategoriesScreenInner />
    </RoleGuard>
  );
}

export default withScreen(CategoriesScreen, { bottom:true, keyboard:true });
