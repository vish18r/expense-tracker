import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { formatMoney, PAYMENT_METHODS, todayISO } from '../format';
import CategoryGlyph from '../ui/CategoryGlyph';
import { colors } from '../theme/colors';
import { parseQuickEntry } from '../quickEntry';
import SegmentedControl from '../components/insights/SegmentedControl';
import PressableScale from '../ui/PressableScale';
import Stagger from '../ui/Stagger';
import HeaderGradient from '../ui/HeaderGradient';
import { haptic } from '../ui/motion';

const GRID_COLUMNS = 4;
const GRID_GAP = 8;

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
    amount?: string;
    merchant?: string;
    date?: string;
    category?: string;
  }>();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  // Exactly four tiles per row: screen width minus side padding (2 x 20) minus three gaps of 8.
  const tileWidth = Math.floor((windowWidth - 40 - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);
  const editingId = params.id ? Number(params.id) : undefined;

  const [type, setType] = useState<TxType>(params.prefillType ?? 'expense');
  const [amount, setAmount] = useState(params.amount ?? params.prefillAmount ?? '');
  const [category, setCategory] = useState(params.category ?? params.prefillCategory ?? '');
  const [note, setNote] = useState(params.merchant ?? params.prefillNote ?? '');
  const [payment, setPayment] = useState<string>(params.prefillPayment ?? 'UPI');
  const [date, setDate] = useState(params.date ?? params.prefillDate ?? todayISO());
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

  // Suggest a category from the note using the same keyword rules as the quick-entry bar.
  const detectedCategory = useMemo(() => {
    if (!note.trim()) return null;
    const parsed = parseQuickEntry(`${note} 1`);
    if (!parsed.ok || parsed.category === 'Other') return null;
    return categories.some((c) => c.name === parsed.category) ? parsed.category : null;
  }, [note, categories]);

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
    haptic.success();
    if (editingId) {
      router.back();
    } else {
      router.replace({ pathname: '/success', params: { amount: String(value), type, category, date } });
    }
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
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeaderGradient />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.headerBtn}>
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </PressableScale>
          <Text style={styles.headerTitle} accessibilityRole="header">
            {editingId ? 'Edit Transaction' : 'Add Transaction'}
          </Text>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Scan a receipt"
            onPress={() => router.push('/scan-receipt')}
            style={styles.headerBtn}
          >
            <Ionicons name="scan-outline" size={22} color={colors.textPrimary} />
          </PressableScale>
        </View>

        <Stagger index={0}>
          <SegmentedControl
            options={[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
            ]}
            value={type}
            onChange={changeType}
          />
        </Stagger>

        <Stagger index={1} style={styles.amountBlock}>
          <Text style={styles.amountLabel}>Enter amount</Text>
          <View style={styles.amountRow}>
            <Text style={styles.amountPrefix}>₹</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.textSecondary}
              style={[styles.amountInput, { width: Math.max(amount.length, 1) * 29 + 6 }]}
              accessibilityLabel="Amount"
            />
          </View>
          {detectedCategory && detectedCategory !== category ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`Auto-detected category ${detectedCategory}. Tap to use`}
              onPress={() => {
                haptic.light();
                setCategory(detectedCategory);
              }}
              style={styles.detectChip}
            >
              <Ionicons name="sparkles" size={14} color={colors.primary} />
              <Text style={styles.detectText}>Auto-detected: {detectedCategory}</Text>
            </PressableScale>
          ) : null}
        </Stagger>

        <View>
          <Text style={styles.sectionLabel}>Category</Text>
          <View style={styles.categoryGrid}>
            {categories.map((c) => {
              const active = category === c.name;
              return (
                <PressableScale
                  key={c.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={c.name}
                  onPress={() => {
                    haptic.light();
                    setCategory(c.name);
                  }}
                  style={[styles.categoryTile, { width: tileWidth }, active && styles.categoryTileActive]}
                >
                  <CategoryGlyph name={c.name} size={24} color={active ? colors.onPrimary : colors.primary} />
                  <Text
                    style={[styles.categoryTileText, active && styles.categoryTileTextActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    {c.name}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        <View style={styles.rows}>
          <View style={styles.infoRow}>
            <Ionicons name="calendar-outline" size={18} color={colors.textSecondary} />
            <TextInput
              value={date}
              onChangeText={setDate}
              style={styles.rowInput}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Date"
            />
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="card-outline" size={18} color={colors.textSecondary} />
            <View style={styles.chips}>
              {PAYMENT_METHODS.map((p) => (
                <Pressable
                  key={p}
                  accessibilityRole="button"
                  accessibilityState={{ selected: payment === p }}
                  onPress={() => setPayment(p)}
                  style={[styles.chip, payment === p && styles.chipActive]}
                >
                  <Text style={[styles.chipText, payment === p && styles.chipTextActive]}>{p}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="document-text-outline" size={18} color={colors.textSecondary} />
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Add a note (e.g. weekly groceries)"
              placeholderTextColor={colors.textSecondary}
              style={styles.rowInput}
              accessibilityLabel="Note"
            />
          </View>
        </View>

        <View>
          <Text style={styles.sectionLabel}>Bill / receipt (optional)</Text>
          {receiptUri ? (
            <View style={styles.receiptPreviewWrap}>
              {isPdf(receiptUri) ? (
                <View style={[styles.receiptPreview, styles.receiptPdfPlaceholder]}>
                  <Text style={styles.receiptPdfText}>📄 PDF attached</Text>
                </View>
              ) : (
                <Image source={{ uri: receiptUri }} style={styles.receiptPreview} resizeMode="cover" />
              )}
              {scanningReceipt ? <Text style={styles.receiptScanningText}>Scanning for amount…</Text> : null}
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
                <Text style={styles.receiptBtnText}>🖼 Gallery</Text>
              </Pressable>
            </View>
          )}
        </View>

        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}

        <PressableScale accessibilityRole="button" onPress={save} style={styles.saveBtn}>
          <Text style={styles.saveText}>
            {editingId ? 'Update Transaction' : 'Save Transaction'}
            {amount && !Number.isNaN(Number(amount)) ? ` • ${formatMoney(Number(amount))}` : ''}
          </Text>
        </PressableScale>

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
  screen: { flex: 1, backgroundColor: colors.screenBg },
  content: { paddingHorizontal: 20, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cardBg, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  amountBlock: { alignItems: 'center', paddingVertical: 8 },
  amountLabel: { fontSize: 13, color: colors.textSecondary },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  amountPrefix: { fontSize: 40, fontWeight: '800', color: colors.textPrimary, marginRight: 6 },
  amountInput: { fontSize: 48, fontWeight: '800', color: colors.textPrimary, textAlign: 'left', padding: 0 },
  detectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    marginTop: 6,
    borderRadius: 22,
    backgroundColor: colors.trackBg,
  },
  detectText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  sectionLabel: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 10 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  categoryTile: {
    minHeight: 72,
    paddingHorizontal: 4,
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  categoryTileActive: { backgroundColor: colors.trackBg, borderColor: colors.primary },
  categoryTileIcon: { fontSize: 22 },
  categoryTileText: { fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  categoryTileTextActive: { color: colors.primary },
  rows: { gap: 10 },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  rowInput: { flex: 1, fontSize: 15, color: colors.textPrimary, minHeight: 44, padding: 0 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 6 },
  chip: { minHeight: 36, justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 18, paddingHorizontal: 14 },
  chipActive: { backgroundColor: colors.primaryPale, borderColor: colors.primaryPale },
  chipText: { color: colors.textPrimary, fontSize: 13 },
  chipTextActive: { color: colors.primaryDark, fontWeight: '600' },
  error: { color: colors.expenseRed },
  receiptButtonsRow: { flexDirection: 'row', gap: 10 },
  receiptBtn: { flex: 1, minHeight: 48, backgroundColor: colors.cardBg, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  receiptBtnText: { color: colors.textPrimary, fontWeight: '600' },
  receiptPreviewWrap: { alignItems: 'flex-start' },
  receiptPreview: { width: 140, height: 140, borderRadius: 12, backgroundColor: colors.trackBg },
  receiptPdfPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  receiptPdfText: { fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
  receiptRemoveBtn: { minHeight: 44, justifyContent: 'center' },
  receiptRemoveText: { color: colors.expenseRed, fontWeight: '600' },
  receiptScanningText: { color: colors.textSecondary, fontSize: 12, marginTop: 6 },
  saveBtn: {
    minHeight: 52,
    backgroundColor: colors.primary,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  saveText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  deleteBtn: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  deleteText: { color: colors.expenseRed, fontWeight: '600' },
});
