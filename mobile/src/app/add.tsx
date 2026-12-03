import { useEffect, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { scanReceipt } from '../receiptOcr';
import { persistReceiptFile } from '../receiptStorage';
import {
  deleteTransaction,
  getTransaction,
  listCategories,
  saveTransaction,
  type Category,
  type TxType,
} from '../db';
import { PAYMENT_METHODS, todayISO } from '../format';

function isPdf(uri: string): boolean {
  return uri.split('.').pop()?.split('?')[0]?.toLowerCase() === 'pdf';
}

export default function AddScreen() {
  const params = useLocalSearchParams<{
    id?: string;
    prefillReceiptUri?: string;
    prefillAmount?: string;
    prefillNote?: string;
    prefillCategory?: string;
    prefillPayment?: string;
    prefillDate?: string;
    prefillType?: TxType;
  }>();
  const editingId = params.id ? Number(params.id) : undefined;

  const [type, setType] = useState<TxType>(params.prefillType ?? 'expense');
  const [amount, setAmount] = useState(params.prefillAmount ?? '');
  const [category, setCategory] = useState(params.prefillCategory ?? '');
  const [note, setNote] = useState(params.prefillNote ?? '');
  const [payment, setPayment] = useState<string>(params.prefillPayment ?? 'UPI');
  const [date, setDate] = useState(params.prefillDate ?? todayISO());
  const [categories, setCategories] = useState<Category[]>([]);
  const [receiptUri, setReceiptUri] = useState<string | null>(params.prefillReceiptUri ?? null);
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [error, setError] = useState('');

  // Load the entry when editing
  useEffect(() => {
    if (!editingId) return;
    getTransaction(editingId).then((t) => {
      if (!t) return;
      setType(t.type);
      setAmount(String(t.amount));
      setCategory(t.category);
      setNote(t.note);
      setPayment(t.payment);
      setDate(t.date);
      setReceiptUri(t.receiptUri);
    });
  }, [editingId]);

  // Show the categories that match the chosen type
  useEffect(() => {
    listCategories(type).then(setCategories);
  }, [type]);

  const changeType = (next: TxType) => {
    if (next === type) return;
    setType(next);
    setCategory('');
  };

  const scanReceiptAndFillFields = async (uri: string) => {
    setScanningReceipt(true);
    try {
      const { amount: detectedAmount, merchant } = await scanReceipt(uri);
      if (detectedAmount !== null) {
        setAmount(String(detectedAmount));
      }
      if (merchant) {
        setNote((prev) => (prev.trim() ? prev : merchant));
      }
    } catch {
      // OCR failing shouldn't block attaching the photo; the user can still enter the details manually.
    } finally {
      setScanningReceipt(false);
    }
  };

  const pickReceiptFromLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to attach a bill screenshot.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      const stored = await persistReceiptFile(result.assets[0].uri);
      setReceiptUri(stored);
      await scanReceiptAndFillFields(stored);
    }
  };

  const captureReceiptWithCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow camera access to photograph the bill.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets[0]) {
      const stored = await persistReceiptFile(result.assets[0].uri);
      setReceiptUri(stored);
      await scanReceiptAndFillFields(stored);
    }
  };

  const removeReceipt = () => setReceiptUri(null);

  const save = async () => {
    const value = Number(amount);
    if (!amount || Number.isNaN(value) || value <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!category) {
      setError('Choose a category.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Date must look like 2026-11-24.');
      return;
    }
    await saveTransaction({
      id: editingId,
      type,
      amount: value,
      category,
      note: note.trim(),
      payment,
      date,
      receiptUri,
    });
    router.back();
  };

  const remove = () => {
    if (!editingId) return;
    Alert.alert('Delete entry?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTransaction(editingId);
          router.back();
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
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.segment}>
        {(['expense', 'income'] as TxType[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => changeType(t)}
            style={[styles.segBtn, type === t && styles.segBtnActive]}
          >
            <Text style={[styles.segText, type === t && styles.segTextActive]}>
              {t === 'expense' ? 'Expense' : 'Income'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Amount (₹)</Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor="#888"
        style={[styles.input, styles.amountInput]}
      />

      <Text style={styles.label}>Category</Text>
      <View style={styles.chips}>
        {categories.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => setCategory(c.name)}
            style={[styles.chip, category === c.name && styles.chipActive]}
          >
            <Text style={[styles.chipText, category === c.name && styles.chipTextActive]}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Payment method</Text>
      <View style={styles.chips}>
        {PAYMENT_METHODS.map((p) => (
          <Pressable
            key={p}
            onPress={() => setPayment(p)}
            style={[styles.chip, payment === p && styles.chipActive]}
          >
            <Text style={[styles.chipText, payment === p && styles.chipTextActive]}>{p}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
      <TextInput value={date} onChangeText={setDate} style={styles.input} placeholderTextColor="#888" />

      <Text style={styles.label}>Note (optional)</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="e.g. lunch with team"
        placeholderTextColor="#888"
        style={styles.input}
      />

      <Text style={styles.label}>Bill / receipt (optional)</Text>
      {receiptUri ? (
        <View style={styles.receiptPreviewWrap}>
          {isPdf(receiptUri) ? (
            <View style={[styles.receiptPreview, styles.receiptPdfPlaceholder]}>
              <Text style={styles.receiptPdfText}>📄 PDF attached</Text>
            </View>
          ) : (
            <Image source={{ uri: receiptUri }} style={styles.receiptPreview} resizeMode="cover" />
          )}
          {scanningReceipt ? (
            <Text style={styles.receiptScanningText}>Scanning for amount…</Text>
          ) : null}
          <Pressable onPress={removeReceipt} style={styles.receiptRemoveBtn}>
            <Text style={styles.receiptRemoveText}>Remove</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.receiptButtonsRow}>
          <Pressable onPress={captureReceiptWithCamera} style={styles.receiptBtn}>
            <Text style={styles.receiptBtnText}>📷 Take photo</Text>
          </Pressable>
          <Pressable onPress={pickReceiptFromLibrary} style={styles.receiptBtn}>
            <Text style={styles.receiptBtnText}>🖼 Choose from gallery</Text>
          </Pressable>
        </View>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable onPress={save} style={styles.saveBtn}>
        <Text style={styles.saveText}>{editingId ? 'Update entry' : 'Save entry'}</Text>
      </Pressable>

      {editingId ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Text style={styles.deleteText}>Delete entry</Text>
        </Pressable>
      ) : null}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa' },
  content: { padding: 16, paddingBottom: 40 },
  segment: { flexDirection: 'row', backgroundColor: '#eaeef2', borderRadius: 10, padding: 4, marginBottom: 16 },
  segBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  segBtnActive: { backgroundColor: '#fff' },
  segText: { color: '#57606a', fontWeight: '600' },
  segTextActive: { color: '#111' },
  label: { fontSize: 13, color: '#57606a', marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#111',
  },
  amountInput: { fontSize: 28, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#d0d7de',
  },
  chipActive: { backgroundColor: '#1f6feb', borderColor: '#1f6feb' },
  chipText: { color: '#333' },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  error: { color: '#cf222e', marginTop: 12 },
  receiptButtonsRow: { flexDirection: 'row', gap: 10 },
  receiptBtn: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    paddingVertical: 12,
    alignItems: 'center',
  },
  receiptBtnText: { color: '#333', fontWeight: '600' },
  receiptPreviewWrap: { alignItems: 'flex-start' },
  receiptPreview: { width: 140, height: 140, borderRadius: 10, backgroundColor: '#eaeef2' },
  receiptPdfPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  receiptPdfText: { fontSize: 13, color: '#57606a', textAlign: 'center' },
  receiptRemoveBtn: { marginTop: 8 },
  receiptRemoveText: { color: '#cf222e', fontWeight: '600' },
  receiptScanningText: { color: '#57606a', fontSize: 12, marginTop: 6 },
  saveBtn: { backgroundColor: '#1f6feb', borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  deleteBtn: { alignItems: 'center', paddingVertical: 14, marginTop: 8 },
  deleteText: { color: '#cf222e', fontWeight: '600' },
});
