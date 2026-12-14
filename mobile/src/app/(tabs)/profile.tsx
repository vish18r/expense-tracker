import { useCallback, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Alert, Image, Modal, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthError, clearToken, fetchMe, type MeResponse } from '../../api/client';
import {
  getAiSuggestions,
  getBiometricLock,
  setAiSuggestions,
  setBiometricLock,
  updateProfileName,
  type ProfileStats,
} from '../../api/profile';
import { allTimeTotals, monthSummary } from '../../db';
import { currentMonth, formatMoney } from '../../format';
import { colors } from '../../theme/colors';
import { CoinMark, LogoHorizontal } from '../../ui/Logo';
import PressableScale from '../../ui/PressableScale';
import Stagger from '../../ui/Stagger';
import AnimatedNumber from '../../ui/AnimatedNumber';
import { haptic } from '../../ui/motion';
import OfflineBanner from '../../components/OfflineBanner';
import HamburgerButton from '../../components/HamburgerButton';

const PROFILE_CACHE_KEY = 'profile_cache_v1';
const PROFILE_PHOTO_PATH = FileSystem.documentDirectory + 'profile-photo.jpg';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

type RowProps = { icon: keyof typeof Ionicons.glyphMap; label: string; detail?: string; onPress?: () => void; right?: React.ReactNode };
function Row({ icon, label, detail, onPress, right }: RowProps) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={colors.textPrimary} />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      {right ?? <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />}
    </PressableScale>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [biometric, setBiometric] = useState(false);
  const [aiOn, setAiOn] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  const loadMe = useCallback(async () => {
    setLoadError(false);
    setSessionExpired(false);
    // Show the last known name/email right away so the screen is never blank while the server wakes up.
    try {
      const cached = await SecureStore.getItemAsync(PROFILE_CACHE_KEY);
      if (cached) {
        const m = JSON.parse(cached) as MeResponse;
        setMe((prev) => prev ?? m);
        setDisplayName((prev) => prev || `${m.firstName} ${m.lastName}`.trim());
      }
    } catch {
      // Ignore a corrupt cache.
    }
    try {
      const m = await fetchMe();
      setMe(m);
      setDisplayName(`${m.firstName} ${m.lastName}`.trim());
      SecureStore.setItemAsync(PROFILE_CACHE_KEY, JSON.stringify(m)).catch(() => {});
    } catch (e) {
      if (e instanceof AuthError) setSessionExpired(true);
      else setLoadError(true);
    }
  }, []);

  // The phone's database is the source of truth: the server's totals miss anything not synced yet.
  const loadStats = useCallback(async () => {
    const [summary, totals] = await Promise.all([monthSummary(currentMonth()), allTimeTotals()]);
    setStats({
      totalSavedThisMonth: summary.income - summary.expense,
      balance: totals.income - totals.expense,
      initials: '',
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadMe();
      loadStats().catch(() => {});
      getBiometricLock().then(setBiometric).catch(() => {});
      getAiSuggestions().then(setAiOn).catch(() => {});
      FileSystem.getInfoAsync(PROFILE_PHOTO_PATH).then((info) =>
        setPhoto(info.exists ? PROFILE_PHOTO_PATH + '?t=' + info.modificationTime : null),
      );
    }, [loadStats, loadMe]),
  );

  const toggleBiometric = async (next: boolean) => {
    if (next) {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw || !enrolled) {
        Alert.alert('Not available', 'Set up a fingerprint or face unlock in your phone settings first.');
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to turn on app lock' });
      if (!res.success) return;
    }
    haptic.light();
    setBiometric(next);
    await setBiometricLock(next);
  };

  const toggleAi = async (next: boolean) => {
    setAiOn(next);
    await setAiSuggestions(next);
  };

  const saveName = async () => {
    const name = nameDraft.trim();
    if (!name) return;
    setSaving(true);
    try {
      await updateProfileName(name);
      setDisplayName(name);
      setEditOpen(false);
      haptic.success();
    } catch {
      Alert.alert('Could not save', 'Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const savePickedPhoto = async (uri: string) => {
    await FileSystem.copyAsync({ from: uri, to: PROFILE_PHOTO_PATH });
    setPhoto(PROFILE_PHOTO_PATH + '?t=' + Date.now());
    haptic.success();
  };

  const choosePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to set a profile photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) await savePickedPhoto(result.assets[0].uri);
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow camera access to take a profile photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!result.canceled && result.assets[0]) await savePickedPhoto(result.assets[0].uri);
  };

  const removePhoto = async () => {
    await FileSystem.deleteAsync(PROFILE_PHOTO_PATH, { idempotent: true });
    setPhoto(null);
  };

  const editProfile = () => {
    const options: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [
      { text: 'Edit name', onPress: () => { setNameDraft(displayName); setEditOpen(true); } },
      { text: 'Choose photo', onPress: choosePhoto },
      { text: 'Take photo', onPress: takePhoto },
    ];
    if (photo) options.push({ text: 'Remove photo', style: 'destructive', onPress: removePhoto });
    options.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Edit profile', undefined, options);
  };

  const logout = () => {
    Alert.alert('Log out', 'Do you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          await clearToken();
          router.replace('/login');
        },
      },
    ]);
  };

  const version = Constants.expoConfig?.version ?? '1.0.0';
  const initials = initialsOf(displayName || stats?.initials || '');

  return (
    <View style={styles.screen}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={[colors.headerGradientTop, colors.headerGradientBottom]} style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <HamburgerButton onDark style={{ position: 'absolute', left: 16, top: insets.top + 8 }} />
          <CoinMark size={40} />
          <View style={styles.avatarWrap}>
            <View style={styles.avatar}>
              {photo ? <Image source={{ uri: photo }} style={styles.avatarImg} /> : <Text style={styles.avatarText}>{initials}</Text>}
            </View>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              onPress={editProfile}
              hitSlop={8}
              style={styles.editBadge}
            >
              <Ionicons name="pencil" size={14} color={colors.white} />
            </PressableScale>
          </View>
          <Text style={styles.name}>{displayName || 'Your profile'}</Text>
          <Text style={styles.email}>{me?.email ?? ''}</Text>
          {sessionExpired ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Log in again"
              onPress={async () => {
                await clearToken();
                router.replace('/login');
              }}
              style={styles.retry}
            >
              <Text style={styles.retryText}>Your session has expired. Tap to log in again</Text>
            </PressableScale>
          ) : loadError ? (
            <PressableScale accessibilityRole="button" accessibilityLabel="Retry loading profile" onPress={loadMe} style={styles.retry}>
              <Text style={styles.retryText}>Couldn't refresh your profile. Tap to retry</Text>
            </PressableScale>
          ) : null}
        </LinearGradient>

        <Stagger index={0} style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>Total saved this month</Text>
            <AnimatedNumber style={styles.statValue} value={stats?.totalSavedThisMonth ?? 0} format={formatMoney} />
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>Balance</Text>
            <AnimatedNumber style={styles.statValue} value={stats?.balance ?? 0} format={formatMoney} />
          </View>
        </Stagger>

        <Stagger index={1} style={styles.list}>
          <Row icon="person-outline" label="Personal information" onPress={() => { setNameDraft(displayName); setEditOpen(true); }} />
          <Row icon="notifications-outline" label="Notifications" onPress={() => router.push('/notifications')} />
          <Row
            icon="shield-checkmark-outline"
            label="Security and app lock"
            right={<Switch value={biometric} onValueChange={toggleBiometric} trackColor={{ true: colors.primary }} accessibilityLabel="App lock" />}
          />
          <Row
            icon="sparkles-outline"
            label="AI preferences"
            right={<Switch value={aiOn} onValueChange={toggleAi} trackColor={{ true: colors.primary }} accessibilityLabel="AI suggestions" />}
          />
          <Row icon="pie-chart-outline" label="Budget planner" onPress={() => router.push('/budget-planner')} />
          <Row icon="flag-outline" label="Savings goals" onPress={() => router.push('/savings-goals')} />
          <Row icon="options-outline" label="Settings" onPress={() => router.push('/settings')} />
          <Row
            icon="help-circle-outline"
            label="Help and support"
            onPress={() => Alert.alert('Help and support', 'Having a problem? Open Settings to check your server address and sync status, or contact the person who set up Expense Tracker for you.')}
          />
          <Row icon="information-circle-outline" label="About" detail={`v${version}`} onPress={() => router.push('/settings')} />
        </Stagger>

        <View style={styles.about}>
          <LogoHorizontal height={44} />
          <Text style={styles.aboutText}>Version {version}</Text>
        </View>

        <PressableScale accessibilityRole="button" onPress={logout} style={styles.logout}>
          <Ionicons name="log-out-outline" size={18} color={colors.primaryButton} />
          <Text style={styles.logoutText}>Log out</Text>
        </PressableScale>
      </ScrollView>

      <Modal visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Personal information</Text>
            <TextInput
              style={styles.modalInput}
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="Full name"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Full name"
              autoFocus
            />
            <View style={styles.modalActions}>
              <PressableScale onPress={() => setEditOpen(false)} style={styles.modalCancel} accessibilityRole="button">
                <Text style={styles.modalCancelText}>Cancel</Text>
              </PressableScale>
              <PressableScale onPress={saveName} disabled={saving} style={styles.modalSave} accessibilityRole="button">
                <Text style={styles.modalSaveText}>{saving ? 'Saving...' : 'Save'}</Text>
              </PressableScale>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.screenBg },
  hero: { alignItems: 'center', paddingBottom: 56, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  avatarWrap: { width: 84, height: 84, marginTop: 12 },
  editBadge: { position: 'absolute', right: -6, bottom: -6, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.ink, borderWidth: 3, borderColor: colors.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: 84, height: 84 },
  avatarText: { color: colors.white, fontSize: 28, fontWeight: '700' },
  name: { color: colors.textPrimary, fontSize: 20, fontWeight: '700', marginTop: 10 },
  retry: { marginTop: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: colors.primaryDark, fontSize: 12 },
  email: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginTop: -34 },
  stat: { flex: 1, backgroundColor: colors.ink, borderRadius: 18, padding: 14 },
  statLabel: { color: colors.inkMuted, fontSize: 12 },
  statValue: { color: colors.white, fontSize: 18, fontWeight: '700', marginTop: 4 },
  list: { margin: 16, backgroundColor: colors.white, borderRadius: 20, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 14, gap: 12 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.screenBg, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: 14, color: colors.textPrimary, fontWeight: '500' },
  rowDetail: { fontSize: 12, color: colors.textSecondary },
  about: { alignItems: 'center', marginTop: 4, marginBottom: 8 },
  aboutText: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  logout: { marginHorizontal: 16, marginTop: 8, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.primaryButton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.white },
  logoutText: { color: colors.primaryButton, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', backgroundColor: colors.white, borderRadius: 20, padding: 20 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 },
  modalInput: { minHeight: 48, borderRadius: 12, backgroundColor: colors.screenBg, paddingHorizontal: 14, color: colors.textPrimary, fontSize: 15 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  modalCancel: { minHeight: 44, paddingHorizontal: 18, justifyContent: 'center' },
  modalCancelText: { color: colors.textSecondary, fontWeight: '600' },
  modalSave: { minHeight: 44, paddingHorizontal: 22, borderRadius: 22, backgroundColor: colors.primary, justifyContent: 'center' },
  modalSaveText: { color: colors.white, fontWeight: '700' },
});
