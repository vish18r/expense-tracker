import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen, ScreenHeader } from '../ui/Screen';
import { setAddOpen } from '../addOpenStore';
import SearchBar, {Highlight} from '../components/SearchBar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getSyncSnapshot } from '../syncStatus';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import { parseQuickEntry } from '../quickEntry';
import SegmentedControl from '../components/insights/SegmentedControl';
import PressableScale from '../ui/PressableScale';
import Button from '../components/Button';
import Chip from '../ui/Chip';
import { categoryStyle } from '../categoryStyle';
import Stagger from '../ui/Stagger';
import { haptic } from '../ui/motion';

const GRID_COLUMNS = 4;
const GRID_GAP = 8;
const SIDE_PADDING = 20;

function isPdf(uri: string): boolean {
  return uri.split('.').pop()?.split('?')[0]?.toLowerCase() === 'pdf';
}

/** The day before an ISO date (YYYY-MM-DD), computed in UTC so the time zone cannot shift it. */
function previousDayISO(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

function AddScreen() {
  useEffect(() => {
    setAddOpen(true);
    return () => setAddOpen(false);
  }, []);
  const [query, setQuery] = useState('');
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
  // Exactly four tiles per row: screen width minus side padding (2 x 16) minus three gaps of 8.
  const tileWidth = Math.floor((windowWidth - SIDE_PADDING * 2 - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);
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
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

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

  // Category tiles narrowed by the search box. The text is a regular expression (case-insensitive);
  // if it is not a valid pattern yet (e.g. "(fo"), it is matched as plain text instead.
  const matchingCategories = useMemo(() => {
    const q = query.trim();
    if (!q) return categories;
    let test: (name: string) => boolean;
    try {
      const re = new RegExp(q, 'i');
      test = (name) => re.test(name);
    } catch {
      const lower = q.toLowerCase();
      test = (name) => name.toLowerCase().includes(lower);
    }
    return categories.filter((c) => test(c.name));
  }, [categories, query]);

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
    const ImagePicker = await import('expo-image-picker');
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
    const ImagePicker = await import('expo-image-picker');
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
    if (savingRef.current) return;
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
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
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
    } catch {
      // Nothing was saved, so no success animation. The user can tap Save again to retry.
      savingRef.current = false;
      setSaving(false);
      setError('Could not save this transaction. Tap Save to try again.');
      return;
    }
    haptic.success();
    if (editingId) {
      router.back();
    } else {
      // Saved on this phone first. "offline" means the phone has no connection, so sync is pending.
      const status = getSyncSnapshot().state === 'offline' ? 'offline' : 'pending';
      router.replace({ pathname: '/success', params: { amount: String(value), type, category, date, status } });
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

  const today = todayISO();
  const yesterday = previousDayISO(today);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader style={[styles.header,{paddingHorizontal:0}]}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.headerBtn}>
            <Ionicons name="close" size={24} color={colors.textPrimary} />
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
            <Ionicons name="scan-outline" size={24} color={colors.textPrimary} />
          </PressableScale>
        </ScreenHeader>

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
              style={[styles.amountInput, { width: Math.max(amount.length, 1) * 22 + 8 }]}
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
              <Ionicons name="sparkles" size={16} color={colors.primary} />
              <Text style={styles.detectText}>Auto-detected: {detectedCategory}</Text>
            </PressableScale>
          ) : null}
        </Stagger>

        <View>
          <Text style={styles.sectionLabel}>Category</Text>
          <SearchBar onChange={setQuery} label="Search categories" />
          {query.trim() && !matchingCategories.length ? (
            <Text style={styles.noMatch}>No category matches "{query.trim()}"</Text>
          ) : null}
          <View style={styles.categoryGrid}>
            {matchingCategories.map((c) => {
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
                  style={[styles.categoryTile, { width: tileWidth }, active && { backgroundColor: colors.primaryPale, borderColor: categoryStyle(c.name).color }]}
                >
                  <CategoryGlyph name={c.name} size={24} />
                  <Text
                    style={[styles.categoryTileText, active && styles.categoryTileTextActive]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    <Highlight query={query} text={c.name}/>
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        <View>
          <Text style={styles.sectionLabel}>Date</Text>
          <View style={styles.dateChips}>
            <Chip label="Today" selected={date === today} onPress={() => setDate(today)} />
            <Chip label="Yesterday" selected={date === yesterday} onPress={() => setDate(yesterday)} />
          </View>
        </View>

        <View style={styles.rows}>
          <View style={styles.infoRow}>
            <Ionicons name="calendar-outline" size={20} color={colors.textSecondary} />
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
            <Ionicons name="card-outline" size={20} color={colors.textSecondary} />
            <View style={styles.chips}>
              {PAYMENT_METHODS.map((p) => (
                <Chip key={p} label={p} selected={payment === p} onPress={() => setPayment(p)} />
              ))}
            </View>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="document-text-outline" size={20} color={colors.textSecondary} />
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

        <Button
          label={saving ? 'Saving transaction…' : `${editingId ? 'Update Transaction' : 'Save Transaction'}${amount && !Number.isNaN(Number(amount)) ? ` • ${formatMoney(Number(amount))}` : ''}`}
          onPress={save}
          loading={saving}
          disabled={saving}
        />

        {editingId ? (
          <Pressable onPress={remove} style={styles.deleteBtn}>
            <Text style={styles.deleteText}>Delete entry</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: SIDE_PADDING, gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  amountBlock: { alignItems: 'center', gap: space.xxs, paddingVertical: space.xs },
  amountLabel: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  amountPrefix: { fontWeight: fonts.bold, fontSize: typeScale.display, color: colors.textPrimary, marginRight: 6 },
  amountInput: { fontWeight: fonts.bold, fontSize: typeScale.display, color: colors.textPrimary, textAlign: 'left', padding: 0, fontVariant: ['tabular-nums'] },
  detectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 20,
    marginTop: space.xs,
    borderRadius: 999,
    backgroundColor: colors.primaryPale,
  },
  detectText: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: colors.primary },
  sectionLabel: { fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary, marginBottom: space.xs },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, marginTop: 12 },
  noMatch: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xs },
  categoryTile: {
    minHeight: 72,
    paddingHorizontal: space.xxs,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingVertical: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xxs,
  },
  categoryTileText: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  categoryTileTextActive: { fontWeight: fonts.semiBold, color: colors.primary },
  dateChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginBottom: space.xs },
  rows: { gap: space.xs },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 20,
  },
  rowInput: { flex: 1, fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textPrimary, minHeight: 44, padding: 0 },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingVertical: space.xs },
  error: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.expense },
  receiptButtonsRow: { flexDirection: 'row', gap: space.xs },
  receiptBtn: { flex: 1, minHeight: 52, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  receiptBtnText: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textPrimary },
  receiptPreviewWrap: { alignItems: 'flex-start', gap: space.xxs },
  receiptPreview: { width: 140, height: 140, borderRadius: 16, backgroundColor: colors.primaryPale },
  receiptPdfPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  receiptPdfText: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, textAlign: 'center' },
  receiptRemoveBtn: { minHeight: 44, justifyContent: 'center' },
  receiptRemoveText: { fontWeight: fonts.semiBold, color: colors.expense },
  receiptScanningText: { fontWeight: fonts.regular, color: colors.textSecondary, fontSize: typeScale.caption, marginTop: space.xxs },
  deleteBtn: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  deleteText: { fontWeight: fonts.semiBold, color: colors.expense },
});

export default withScreen(AddScreen);
