import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { addCategory, deleteCategory, listCategories, type Category, type TxType } from '../db';

type Section = { title: string; type: TxType; data: Category[] };

export default function CategoriesScreen() {
  const [sections, setSections] = useState<Section[]>([]);
  const [name, setName] = useState('');
  const [newType, setNewType] = useState<TxType>('expense');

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

  const remove = (c: Category) => {
    Alert.alert('Delete category?', `"${c.name}" will be removed from the list. Existing entries keep their label.`, [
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
          placeholderTextColor="#888"
          style={styles.input}
        />
        <Pressable
          onPress={() => setNewType(newType === 'expense' ? 'income' : 'expense')}
          style={styles.typeBtn}
        >
          <Text style={styles.typeText}>{newType === 'expense' ? 'Expense' : 'Income'}</Text>
        </Pressable>
        <Pressable onPress={add} style={styles.addBtn}>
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
          <Pressable onLongPress={() => remove(item)} style={styles.row}>
            <Text style={styles.rowText}>{item.name}</Text>
            <Text style={styles.hint}>hold to delete</Text>
          </Pressable>
        )}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa' },
  addBox: { flexDirection: 'row', gap: 8, padding: 16, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111',
  },
  typeBtn: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#d0d7de', paddingHorizontal: 10, paddingVertical: 10 },
  typeText: { color: '#1f6feb', fontWeight: '600' },
  addBtn: { backgroundColor: '#1f6feb', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  addText: { color: '#fff', fontWeight: '700' },
  sectionTitle: { fontWeight: '700', color: '#57606a', marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 6 },
  rowText: { fontSize: 15, color: '#111' },
  hint: { fontSize: 12, color: '#888' },
});
