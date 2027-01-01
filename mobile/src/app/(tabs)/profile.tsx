import {scale as typeScale} from '../../typography';
import AppSwitch from '../../ui/AppSwitch';
import { space } from '../../ui/designTokens';
import { AppText as Text, AppTextInput as TextInput } from '../../ui/AppText';
import {ListRow} from '../../ui/kit';
import { withScreen, useGrid, ScreenHeader, HeaderTitle } from '../../ui/Screen';
import Overlay from '../../ui/Overlay';
import {confirmLogout,exitAccount} from '../../components/confirmLogout';
import {checkForAppUpdateNow} from '../../appUpdate';
import { KeyboardAvoidingView, Platform } from 'react-native';
import {roleLabel} from '../../menuItems';
import {useWhoAmI} from '../../useRole';
import {Highlight} from '../../components/SearchBar';
import { useCallback, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as LocalAuthentication from 'expo-local-authentication';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthError, belongsToSignedInAccount, getToken, type MeResponse } from '../../api/client';
import { fetchMeCached as fetchMe } from '../../api/offlineReads';
import { syncProfilePhoto, setProfilePhotoFromUri, removeProfilePhoto } from '../../profilePhoto';
import { readLocalDataOwner, ApiError } from '../../api/client';

function photoError(e: unknown): string {
  if (e instanceof ApiError && e.status === 413) return 'This photo is larger than 6 MB. Pick a smaller one.';
  if (e instanceof ApiError && e.status === 404) return 'The server does not support profile photos yet. Please update the server.';
  if (e instanceof ApiError && e.status) return e.message;
  return 'No connection to the server. Check your internet and try again.';
}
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
import { useStyles, useTheme } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import Button from '../../components/Button';
import { CoinMark, LogoHorizontal } from '../../ui/Logo';
import PressableScale from '../../ui/PressableScale';
import Stagger from '../../ui/Stagger';
import AnimatedNumber from '../../ui/AnimatedNumber';
import { haptic } from '../../ui/motion';
import OfflineBanner from '../../components/OfflineBanner';
import HamburgerButton from '../../components/HamburgerButton';
import { APP_NAME } from '../../brand';

const PROFILE_CACHE_KEY = 'profile_cache_v1';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

type RowProps = { query:string; icon: keyof typeof Ionicons.glyphMap; label: string; detail?: string; onPress?: () => void; right?: React.ReactNode };
function Row({ query,icon, label, detail, onPress, right }: RowProps) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return <ListRow icon={icon} title={label} subtitle={detail} onPress={onPress} style={styles.row}
    trailing={right??<Ionicons name="chevron-forward" size={18} color={colors.textSecondary}/>}/>;
}

function ProfileScreen() {
  const grid = useGrid();
  const query = '';
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
        // Only show a cached profile that belongs to the account signed in now.
        if (await belongsToSignedInAccount(m.email)) {
          setMe(m);
          setDisplayName(`${m.firstName} ${m.lastName}`.trim());
        }
      }
    } catch {
      // Ignore a corrupt cache.
    }
    try {
      const token=await getToken();
      if(!token)return;
      const m = await fetchMe();
      if(token!==await getToken())return;
      if (!(await belongsToSignedInAccount(m.email))) return;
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
      syncProfilePhoto().then(setPhoto).catch(() => {});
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
    const owner = await readLocalDataOwner();
    if (!owner) return;
    try {
      setPhoto(await setProfilePhotoFromUri(uri, owner));
      haptic.success();
    } catch (e) {
      Alert.alert('Could not save photo', photoError(e));
    }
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
    const owner = await readLocalDataOwner();
    if (!owner) return;
    try {
      await removeProfilePhoto(owner);
      setPhoto(null);
    } catch {
      Alert.alert('Could not remove photo', 'Check your connection and try again.');
    }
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

  const who=useWhoAmI();
  const logout=()=>confirmLogout(()=>setEditOpen(false));
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const initials = initialsOf(displayName || stats?.initials || '');

  return (
    <View style={styles.screen}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={{ paddingBottom: grid.tabBottom }} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <ScreenHeader style={{alignSelf:'stretch'}}>
            <HamburgerButton/><HeaderTitle>Profile</HeaderTitle><View style={{width:44}}/>
          </ScreenHeader>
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
              <Ionicons name="pencil" size={14} color={colors.onPrimary} />
            </PressableScale>
          </View>
          <Text style={styles.name}>{displayName || 'Your profile'}</Text>
          <Text style={styles.email}>{me?.email ?? ''}</Text>
          {!!who.phoneNumber && <Text style={styles.email}>{who.phoneNumber}</Text>}
          <Text style={[styles.email,{color:colors.primary}]}>{roleLabel(who.role)}{who.shopName?' · '+who.shopName:''}</Text>
          {sessionExpired ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Log in again"
              onPress={async () => {
                await exitAccount();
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
        </View>

        <Stagger index={0} style={[styles.statsRow,grid.compact&&{flexDirection:'column'}]}>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>Total saved this month</Text>
            <AnimatedNumber style={styles.statValue} value={stats?.totalSavedThisMonth ?? 0} format={formatMoney} />
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>Balance</Text>
            <AnimatedNumber style={styles.statValue} value={stats?.balance ?? 0} format={formatMoney} />
          </View>
        </Stagger>

        <Text style={styles.sectionTitle}>Account</Text>
        <Stagger index={1} style={styles.list}>
          <Row query={query}  icon="person-outline" label="Personal information" onPress={() => { setNameDraft(displayName); setEditOpen(true); }} />
          <Row query={query}  icon="notifications-outline" label="Notifications" onPress={() => router.push('/notifications')} />
        </Stagger>
        <Text style={styles.sectionTitle}>Security</Text>
        <Stagger index={1} style={styles.list}>
          <Row query={query}
            icon="shield-checkmark-outline"
            label="Security and app lock"
            right={<AppSwitch value={biometric} onValueChange={toggleBiometric} trackColor={{ true: colors.primary }} accessibilityLabel="App lock" />}
          />
        </Stagger>
        <Text style={styles.sectionTitle}>Preferences</Text>
        <Stagger index={1} style={styles.list}>
          <Row query={query}
            icon="sparkles-outline"
            label="AI preferences"
            right={<AppSwitch value={aiOn} onValueChange={toggleAi} trackColor={{ true: colors.primary }} accessibilityLabel="AI suggestions" />}
          />
          <Row query={query}  icon="pie-chart-outline" label="Budget planner" onPress={() => router.push('/budget-planner')} />
          <Row query={query}  icon="flag-outline" label="Savings goals" onPress={() => router.push('/savings-goals')} />
          <Row query={query} icon="color-palette-outline" label="Appearance" onPress={()=>router.push('/settings?section=appearance')}/>
          <Row query={query}  icon="options-outline" label="Settings" onPress={() => router.push('/settings')} />
        </Stagger>
        <Text style={styles.sectionTitle}>Help and information</Text>
        <Stagger index={1} style={styles.list}>
          <Row query={query}
            icon="help-circle-outline"
            label="Help and support"
            onPress={() => Alert.alert('Help and support', `Having a problem? Open Settings to check your server address and sync status, or contact the person who set up ${APP_NAME} for you.`)}
          />
          <Row query={query} icon="lock-closed-outline" label="Privacy and account data" onPress={()=>router.push('/settings?section=account')}/>
          <Row query={query} icon="cloud-download-outline" label="Check for update" onPress={() => void checkForAppUpdateNow()} />
          <Row query={query}  icon="information-circle-outline" label="About" detail={`v${version}`} onPress={() => router.push('/settings')} />
        </Stagger>

        <View style={styles.about}>
          <LogoHorizontal height={44} />
          <Text style={styles.aboutText}>Version {version}</Text>
        </View>

        <Button label="Log out" onPress={logout} variant="outline" style={styles.logout} />
      </ScrollView>

      <Overlay visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={styles.backdrop}>
          <ScrollView style={{flexGrow:0,width:'100%'}} keyboardShouldPersistTaps="handled">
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
              <Button label={saving ? 'Saving...' : 'Save'} onPress={saveName} disabled={saving} style={styles.modalSave} />
            </View>
          </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Overlay>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hero: { alignItems: 'center', paddingBottom: space.md, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, backgroundColor: colors.surface },
  avatarWrap: { width: 96, height: 96, marginTop: space.sm },
  editBadge: { position: 'absolute', right: -6, bottom: -6, width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 96, height: 96, borderRadius: 32, backgroundColor: colors.primaryPale, borderWidth: 3, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImg: { width: 96, height: 96 },
  avatarText: { color: colors.primary, fontSize: typeScale.title, fontWeight: fonts.bold },
  name: { color: colors.textPrimary, fontSize: typeScale.title, fontWeight: fonts.semiBold, marginTop: 12 },
  retry: { marginTop: space.xs, minHeight: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: colors.primary, fontSize: typeScale.caption, fontWeight: fonts.medium },
  email: { color: colors.textSecondary, fontSize: typeScale.body, marginTop: space.xxs },
  statsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginTop: space.sm },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm },
  statLabel: { color: colors.textSecondary, fontSize: typeScale.caption },
  statValue: { fontVariant:['tabular-nums'],textAlign:'left', color: colors.textPrimary, fontSize: typeScale.heading, fontWeight: fonts.semiBold, marginTop: space.xxs },
  sectionTitle: { marginHorizontal:20,marginTop:space.md,fontWeight:fonts.semiBold,fontSize: typeScale.body,color:colors.textSecondary },
  list: { marginHorizontal: 20, marginTop: space.xs, backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 20, gap: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: typeScale.body, color: colors.textPrimary, fontWeight: fonts.medium },
  rowDetail: { fontSize: typeScale.caption, color: colors.textSecondary },
  about: { alignItems: 'center', marginTop: space.md, marginBottom: space.xs },
  aboutText: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xxs },
  logout: { alignSelf: 'stretch', marginHorizontal: 20, marginTop: space.sm, width: 'auto' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: space.md },
  modal: { width: '100%', backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.md },
  modalTitle: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary, marginBottom: space.sm },
  modalInput: { minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.inputBackground, paddingHorizontal: 20, color: colors.textPrimary, fontSize: typeScale.body },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 20 },
  modalCancel: { minHeight: 44, paddingHorizontal: 20, justifyContent: 'center' },
  modalCancelText: { color: colors.textSecondary, fontWeight: fonts.semiBold },
  modalSave: { flex: 1 },
});

export default withScreen(ProfileScreen);
