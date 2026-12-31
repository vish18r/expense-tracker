import {scale as typeScale} from '../typography';
import AppSwitch from '../ui/AppSwitch';
import { space } from '../ui/designTokens';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import PressableScale from '../ui/PressableScale';
import { withScreen } from '../ui/Screen';
import {useLocalSearchParams} from 'expo-router';
import {settings,settingText} from '../search';
import {Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import { useCallback, useEffect, useRef, useState } from 'react';
import { applyAppUpdate, getAppUpdateStatus } from '../appUpdate';
import RoleGuard from '../components/RoleGuard';
import Button from '../components/Button';
import { Alert, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import Constants from 'expo-constants';
import { LogoHorizontal } from '../ui/Logo';
import { Card, SectionTitle } from '../ui/kit';
import { clearToken, getServerAddress, isLoggedIn, readLocalDataOwner, setServerAddress } from '../api/client';
import { syncProfilePhoto, setProfilePhotoFromUri, removeProfilePhoto } from '../profilePhoto';
import { useWhoAmI } from '../useRole';
import { ApiError } from '../api/client';
import { initialsFromName } from '../initials';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
  type NotificationPermissionStatus,
} from '../notifications';
import {
  cancelDailyReminder,
  getReminderSettings,
  requestPermission as requestReminderPermission,
  saveReminderSettings,
  scheduleDailyReminder,
} from '../reminders';
import { useTheme, useStyles, useThemeMode, type ThemeChoice } from '../themeMode';
import { setReduceAnimations, useReduceAnimationsPref } from '../motionPrefs';
import { COLOR_THEMES, MAIN_THEME_COUNT, paletteFor, type Palette } from '../theme';
import SelectionRing from '../ui/SelectionRing';
import { countPendingChanges, getLastSyncedAt, localCollectionTotals, localPersonalTotals } from '../db';
import { verifyCloudBackup } from '../dailyCloudSync';
import { syncNow } from '../sync';


const APPEARANCE_OPTIONS: { key: ThemeChoice; label: string }[] = [
  { key: 'LIGHT', label: 'Light' },
  { key: 'DARK', label: 'Dark' },
  { key: 'SYSTEM', label: 'System' },
];

/** Small preview of a mode: light, dark, or half and half for System. */
function AppearanceSwatch({ mode }: { mode: ThemeChoice }) {
  const {colorTheme} = useThemeMode();
  const lightPalette = paletteFor(colorTheme, false);
  const darkPalette = paletteFor(colorTheme, true);
  const styles = useStyles(makeStyles);
  const half = (p: Palette) => (
    <View style={[styles.swatchHalf, { backgroundColor: p.background }]}>
      <View style={[styles.swatchBar, { backgroundColor: p.primary }]} />
    </View>
  );
  return (
    <View style={styles.swatch}>
      {mode === 'LIGHT' ? half(lightPalette) : null}
      {mode === 'DARK' ? half(darkPalette) : null}
      {mode === 'SYSTEM' ? (
        <>
          {half(lightPalette)}
          {half(darkPalette)}
        </>
      ) : null}
    </View>
  );
}

function SettingsScreenInner() {
  // Seven quick taps on the version open the hidden design preview.
  const versionTaps = useRef(0);
  const versionTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onVersionTap = useCallback(() => {
    if(!__DEV__)return;
    versionTaps.current += 1;
    if (versionTapTimer.current) clearTimeout(versionTapTimer.current);
    versionTapTimer.current = setTimeout(() => { versionTaps.current = 0; }, 2000);
    if (versionTaps.current >= 7) {
      versionTaps.current = 0;
      router.push('/design-preview');
    }
  }, []);
  const {section,setting}=useLocalSearchParams<{section?:string;setting?:string}>();
  // App update status shown in the About section. "Later" on the pop-up keeps the update available here.
  const [updateState,setUpdateState]=useState<'checking'|'available'|'current'|'unavailable'>('checking');
  const refreshUpdate=useCallback(async()=>{
    setUpdateState('checking');
    setUpdateState(await getAppUpdateStatus());
  },[]);
  useEffect(()=>{void refreshUpdate();},[refreshUpdate]);
  const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const jumped=useRef('');
  function jump(key:string,y:number){
    if(section===key&&jumped.current!==key){
      jumped.current=key;
      requestAnimationFrame(()=>scroll.current?.scrollTo({y:Math.max(0,y-16),animated:false}));
    }
  }
  const query = '';
  const matches=matcher(query);
  const styles = useStyles(makeStyles);
  const activePalette = useTheme();
  const { choice, setChoice, colorTheme, setColorTheme, resolvedDark } = useThemeMode();
  const who = useWhoAmI();
  const reduceAnimations = useReduceAnimationsPref();
  const [moreThemes, setMoreThemes] = useState(() =>
    COLOR_THEMES.findIndex(theme => theme.id === colorTheme) >= MAIN_THEME_COUNT);
  const [serverAddress, setServerAddressInput] = useState('');
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<NotificationPermissionStatus>('unknown');
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderHour, setReminderHour] = useState(18);
  const [reminderMinute, setReminderMinute] = useState(0);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const load = useCallback(async () => {
    const [addr, logged, notif, reminder] = await Promise.all([
      getServerAddress(),
      isLoggedIn(),
      getNotificationPermissionStatus(),
      getReminderSettings(),
    ]);
    setServerAddressInput(addr);
    setLoggedIn(logged);
    setNotifStatus(notif);
    setReminderEnabled(reminder.enabled);
    setReminderHour(reminder.hour);
    setReminderMinute(reminder.minute);
    setProfilePhoto(await syncProfilePhoto());
  }, []);

  const refreshSyncInfo = useCallback(async () => {
    setLastSynced(await getLastSyncedAt().catch(() => null));
    setUnsyncedCount(await countPendingChanges().catch(() => 0));
  }, []);
  useFocusEffect(useCallback(() => {
    refreshSyncInfo();
  }, [refreshSyncInfo]));

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const saveServerAddress = async (value: string) => {
    setServerAddressInput(value);
    await setServerAddress(value);
  };

  const handleLogout = async () => {
    await clearToken();
    router.replace('/login');
  };

  const toggleReminder = async (next: boolean) => {
    if (next) {
      const granted = await requestReminderPermission();
      if (!granted) {
        Alert.alert('Permission needed', 'Allow notifications to get a daily reminder.');
        return;
      }
      await scheduleDailyReminder(reminderHour, reminderMinute);
    } else {
      await cancelDailyReminder();
    }
    setReminderEnabled(next);
    await saveReminderSettings({ enabled: next, hour: reminderHour, minute: reminderMinute });
  };

  const onTimePicked = async (_event: unknown, date?: Date) => {
    setShowTimePicker(Platform.OS === 'ios');
    if (!date) return;
    const hour = date.getHours();
    const minute = date.getMinutes();
    setReminderHour(hour);
    setReminderMinute(minute);
    await saveReminderSettings({ enabled: reminderEnabled, hour, minute });
    if (reminderEnabled) {
      await scheduleDailyReminder(hour, minute);
    }
  };

  const choosePhotoFromGallery = async () => {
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
    if (!result.canceled && result.assets[0]) {
      await savePhoto(result.assets[0].uri);
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow camera access to take a profile photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      await savePhoto(result.assets[0].uri);
    }
  };

  const savePhoto = async (uri: string) => {
    const owner = await readLocalDataOwner();
    if (!owner) return;
    try {
      setProfilePhoto(await setProfilePhotoFromUri(uri, owner));
    } catch (e) {
      Alert.alert('Could not save photo', photoError(e));
    }
  };

  const removePhoto = async () => {
    const owner = await readLocalDataOwner();
    if (!owner) return;
    try {
      await removeProfilePhoto(owner);
      setProfilePhoto(null);
    } catch {
      Alert.alert('Could not remove photo', 'Check your connection and try again.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
    <ScrollView ref={scroll} style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {matches(settingText("Profile photo"))&&<>
      <SectionTitle><Highlight query={query} text="Profile photo"/></SectionTitle>
      <Card style={styles.group}>
      <View style={styles.avatarRow}>
        {profilePhoto ? (
          <Image source={{ uri: profilePhoto }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarPlaceholderText}>{initialsFromName(who.name)}</Text>
          </View>
        )}
        <View style={styles.avatarButtons}>
          <Pressable onPress={takePhoto} style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
            <Text style={styles.smallBtnText}>Take photo</Text>
          </Pressable>
          <Pressable onPress={choosePhotoFromGallery} style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
            <Text style={styles.smallBtnText}>Choose from gallery</Text>
          </Pressable>
          {profilePhoto ? (
            <Pressable onPress={removePhoto} style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      </Card>
      </>}
      {matches(settingText("Appearance"))&&<>
      <View onLayout={e=>jump('appearance',e.nativeEvent.layout.y)}><SectionTitle><Highlight query={query} text="Appearance"/></SectionTitle></View>
      <Card style={styles.group}>
      <View style={styles.appearanceRow}>
        {APPEARANCE_OPTIONS.map((opt) => {
          const selected = choice === opt.key;
          return (
            <Pressable
              key={opt.key}
              accessibilityRole="radio"
              accessibilityLabel={opt.label}
              accessibilityState={{ selected }}
              onPress={() => setChoice(opt.key)}
              style={[styles.appearanceCard, selected && styles.appearanceCardSelected]}
            >
              <AppearanceSwatch mode={opt.key} />
              <Text style={[styles.appearanceLabel, selected && styles.appearanceLabelSelected]}>{opt.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {colorTheme !== 'original' && <Text style={styles.reduceHint}>Color themes use black in every mode. Choose Original to use Light, Dark or System.</Text>}
      <Text style={styles.label}>Color theme</Text>
      <View style={styles.colorGrid}>
        {COLOR_THEMES.slice(0, moreThemes ? undefined : MAIN_THEME_COUNT).map((theme) => {
          const selected = colorTheme === theme.id;
          const p = paletteFor(theme.id, resolvedDark);
          const swatches = [p.ink, p.primary, p.primaryStrongTint, p.background, p.card, p.textPrimary];
          return (
            <PressableScale
              key={theme.id}
              accessibilityRole="radio"
              accessibilityLabel={theme.name}
              accessibilityState={{ selected }}
              onPress={() => setColorTheme(theme.id)}
              style={[styles.colorCard, p.blackTheme && {backgroundColor:p.background, borderColor:selected ? p.primary : p.cardBorder}, selected && !p.blackTheme && styles.colorCardSelected]}
            >
              <View style={[styles.miniPreview, { backgroundColor: p.background }]}>
                <View style={[styles.miniCard, { backgroundColor: p.ink }, p.blackTheme && {borderColor:p.cardBorder, borderWidth:1}]}>
                  <View style={[styles.miniLine, { backgroundColor: p.onInkMuted, width: '40%' }]} />
                  <View style={[styles.miniBar, { backgroundColor: p.onInk, width: '65%' }]} />
                </View>
                <View style={[styles.miniCard, { backgroundColor: p.card, borderColor: p.cardBorder, borderWidth: 1 }]}>
                  <View style={[styles.miniBar, { backgroundColor: p.primary, width: '45%' }]} />
                  <View style={[styles.miniLine, { backgroundColor: p.textSecondary, width: '75%' }]} />
                </View>
              </View>
              <View style={styles.swatchRow}>
                {swatches.map((c, i) => (
                  <View key={i} style={[styles.swatchDot, { backgroundColor: c }]} />
                ))}
              </View>
              <View style={styles.colorNameRow}>
                <Text style={[styles.colorName, p.blackTheme && {color:p.textPrimary}]} numberOfLines={2}>{theme.name}</Text>
                {selected ? <Text style={[styles.colorCheck, p.blackTheme && {color:p.primary}]}>✓</Text> : null}
              </View>
              <SelectionRing on={selected} radius={12} />
            </PressableScale>
          );
        })}
      </View>
      {COLOR_THEMES.length > MAIN_THEME_COUNT && (
        <Button label={moreThemes ? 'Show fewer themes' : 'More themes'} variant="ghost" onPress={() => setMoreThemes(v => !v)}/>
      )}
      <Button label="Reset to default" variant="outline" onPress={() => setColorTheme('original')} style={styles.ctaSpacing} />
      <View style={styles.reduceRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.reduceTitle}>Reduce animations</Text>
          <Text style={styles.reduceHint}>Turns off most motion in the app. The phone's own reduce-motion setting also applies.</Text>
        </View>
        <AppSwitch
          value={reduceAnimations}
          onValueChange={(on) => setReduceAnimations(on)}
          accessibilityLabel="Reduce animations"
        />
      </View>

      </Card>
      </>}
      {matches(settingText("Cloud backup"))&&<>
      <SectionTitle><Highlight query={query} text="Cloud backup"/></SectionTitle>
      <Card style={styles.group}>
      <Button label="Verify cloud backup" variant="outline" onPress={() => void verifyCloudAndShow()} style={styles.ctaSpacing} />
      </Card>
      </>}
      {matches(settingText("Auto-capture PhonePe/UPI payments"))&&<>
      <SectionTitle><Highlight query={query} text="Auto-capture PhonePe/UPI payments"/></SectionTitle>
      <Card style={styles.group}>
      <Text style={styles.statusText}>
        {notifStatus === 'authorized'
          ? 'Notification access is enabled. Credited/debited amounts from PhonePe will be captured automatically.'
          : 'Notification access is off. Enable it so the app can read PhonePe payment notifications and suggest entries for credited/debited amounts.'}
      </Text>
      {notifStatus !== 'authorized' ? (
        <Button
          label="Enable notification access"
          onPress={() => {
            requestNotificationPermission();
          }}
          style={styles.ctaSpacing}
        />
      ) : null}
      <Button label="View captured payments" variant="outline" onPress={() => router.push('/import-notifications')} style={styles.ctaSpacing} />
      <Button label="Capture debug (Paytm for Business)" variant="outline" onPress={() => router.push('/capture-debug')} style={styles.ctaSpacing} />
      <Button label="Capture health" variant="outline" onPress={() => router.push('/capture-health')} style={styles.ctaSpacing} />

      </Card>
      </>}
      {matches(settingText("Reminders"))&&<>
      <SectionTitle><Highlight query={query} text="Reminders"/></SectionTitle>
      <Card style={styles.group}>
      <View style={styles.reminderRow}>
        <Text style={styles.label}>Daily reminder</Text>
        <AppSwitch value={reminderEnabled} onValueChange={toggleReminder} />
      </View>
      {reminderEnabled ? (
        <Button
          label={`Reminder time: ${String(reminderHour).padStart(2, '0')}:${String(reminderMinute).padStart(2, '0')}`}
          variant="outline"
          onPress={() => setShowTimePicker(true)}
          style={styles.ctaSpacing}
        />
      ) : null}
      {showTimePicker ? (
        <DateTimePicker
          {...(activePalette.blackTheme && {themeVariant:'dark' as const, accentColor:activePalette.primary, textColor:activePalette.textPrimary})}
          value={new Date(2000, 0, 1, reminderHour, reminderMinute)}
          mode="time"
          is24Hour={false}
          onChange={onTimePicked}
        />
      ) : null}

      </Card>
      </>}
      {matches(settingText("Sync"))&&<>
      <SectionTitle><Highlight query={query} text="Sync"/></SectionTitle>
      <Card style={styles.group}>
      <Text style={styles.label}>
        Last synced: {lastSynced ? new Date(lastSynced).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'never'}
      </Text>
      {unsyncedCount > 0 ? (
        <Text style={styles.label}>{unsyncedCount} changes not yet saved to the server</Text>
      ) : null}
      <Button
        label={syncing ? 'Syncing...' : 'Sync now'}
        variant="outline"
        disabled={syncing}
        onPress={async () => {
          setSyncing(true);
          await syncNow().catch(() => {});
          await refreshSyncInfo();
          setSyncing(false);
        }}
        style={styles.ctaSpacing}
      />

      </Card>
      </>}
      {__DEV__&&matches(settingText("Server"))&&<>
      <SectionTitle><Highlight query={query} text="Server"/></SectionTitle>
      <Card style={styles.group}>
      {__DEV__ ? (
        <>
          <Text style={styles.label}>Server address</Text>
          <TextInput
            value={serverAddress}
            onChangeText={saveServerAddress}
            placeholder="http://10.0.2.2:8080"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Text style={styles.hint}>
            Use http://10.0.2.2:8080 for the Android emulator, or your computer's local IP (e.g.
            http://192.168.1.23:8080) for a real phone on the same WiFi.
          </Text>
        </>
      ) : null}

      </Card>
      </>}
      {matches(settingText("Account"))&&<>
      <View onLayout={e=>jump('account',e.nativeEvent.layout.y)}><SectionTitle><Highlight query={query} text="Account"/></SectionTitle></View>
      <Card style={styles.group}>
      {loggedIn ? (
        <View>
          <Text style={styles.statusText}>You are logged in and synced with the server.</Text>
          <Pressable onPress={handleLogout} style={({ pressed }) => [styles.dangerBtn, pressed && styles.pressed]}>
            <Text style={styles.dangerText} numberOfLines={1}>Log out</Text>
          </Pressable>
        </View>
      ) : (
        <View>
          <Text style={styles.statusText}>You are not logged in.</Text>
          <Button label="Go to login" onPress={() => router.push('/login')} style={styles.ctaSpacing} />
        </View>
      )}
      </Card>
      </>}
      {matches(settingText("About"))&&<>
      <SectionTitle><Highlight query={query} text="About"/></SectionTitle>
      <Card style={styles.group}>
      <View style={styles.updateRow}>
        <View style={{flex:1,gap:space.xxs}}>
          <Text style={styles.updateTitle}>{updateState==='available'?'Update available':'App updates'}</Text>
          <Text style={styles.hint}>{updateState==='available'?'A new version of MoneyLife is ready to install.':updateState==='current'?'You have the latest version.':updateState==='checking'?'Checking for updates…':'Connect to the internet to check for updates.'}</Text>
        </View>
        {updateState==='available'
          ? <Button label="Update now" onPress={() => void applyAppUpdate()} style={styles.updateBtn} />
          : <Button label="Check for update" variant="outline" onPress={() => void refreshUpdate()} disabled={updateState==='checking'} style={styles.updateBtn} />}
      </View>
      </Card>
      <Card style={styles.group}>
      <View style={styles.aboutRow}>
        <LogoHorizontal height={48} />
        <Pressable onPress={onVersionTap} accessibilityRole="button" accessibilityLabel="App version"><Text style={styles.aboutVersion}>Version {Constants.expoConfig?.version ?? '1.0.0'}</Text></Pressable>
      </View>
      </Card>
      </>}
      {loggedIn&&matches(settingText("Danger zone"))&&<>
      <SectionTitle><Highlight query={query} text="Danger zone"/></SectionTitle>
      <Card style={styles.group}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete account"
            onPress={() => router.push('/delete-account')}
            style={({ pressed }) => [styles.dangerBtn, styles.deleteAccountBtn, pressed && styles.pressed]}
          >
            <Text style={styles.dangerText} numberOfLines={1}>Delete account</Text>
          </Pressable>
          <Text style={styles.hint}>Permanently deletes your account and all your data.</Text>
      </Card>
      </>}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20 },
  group: { gap: 12 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs },
  label: { fontSize: typeScale.caption, color: colors.textSecondary, marginBottom: space.xxs },
  hint: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 6 },
  statusText: { fontSize: typeScale.body, color: colors.textSecondary, marginBottom: 12 },
  input: {
    backgroundColor: colors.card,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    marginBottom: space.xs,
  },
  dangerBtn: {
    alignSelf: 'stretch',
    backgroundColor: colors.card,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.expense,
  },
  dangerText: { color: colors.expense, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  deleteAccountBtn: { minHeight: 48, justifyContent: 'center', backgroundColor: colors.expensePale },
  aboutRow: { alignItems: 'center', paddingVertical: 12, marginBottom: space.md },
  updateRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs, marginBottom: space.xs },
  updateTitle: { fontSize: typeScale.heading, fontWeight: '700', color: colors.textPrimary },
  updateBtn: { width: 'auto', minHeight: 44, paddingHorizontal: space.sm },
  aboutVersion: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xxs },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.border },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  avatarPlaceholderText: { fontSize: typeScale.small, color: colors.textSecondary },
  avatarButtons: { flex: 1, gap: space.xs },
  smallBtn: {
    backgroundColor: colors.card,
    borderRadius: 8,
    paddingVertical: space.xs,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  smallBtnText: { color: colors.primaryButton, fontWeight: '600', fontSize: typeScale.caption },
  removeText: { color: colors.expense, fontWeight: '600', fontSize: typeScale.caption },
  ctaSpacing: { marginTop: space.xs },
  appearanceRow: { flexDirection: 'row', gap: 10, marginBottom: space.xs },
  appearanceCard: {
    flex: 1,
    alignItems: 'center',
    gap: space.xs,
    padding: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  appearanceCardSelected: { borderColor: colors.primary },
  appearanceLabel: { fontSize: typeScale.caption, fontWeight: '600', color: colors.textPrimary },
  appearanceLabelSelected: { color: colors.primary, fontWeight: '700' },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginBottom: space.xs },
  colorCard: { width: '48%', padding: 10, gap: space.xs, borderRadius: 12, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card },
  colorCardSelected: { borderColor: colors.primary },
  miniPreview: { borderRadius: 12, padding: space.xs, gap: 6 },
  miniCard: { borderRadius: 8, padding: space.xs, gap: 5 },
  miniBar: { height: 6, borderRadius: 3 },
  miniLine: { height: 4, borderRadius: 2 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xxs },
  swatchDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: colors.border },
  colorNameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  colorName: { flex: 1, fontSize: typeScale.caption, fontWeight: '600', color: colors.textPrimary },
  colorCheck: { fontSize: typeScale.body, fontWeight: '700', color: colors.primary },
  reduceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, marginBottom: space.xs },
  reduceTitle: { fontSize: typeScale.body, fontWeight: '600', color: colors.textPrimary },
  reduceHint: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 2 },
  swatch: {
    width: 64,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  swatchHalf: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  swatchBar: { width: 22, height: 6, borderRadius: 3 },
});

/** Compares this phone's totals with the server's and shows Matches or the difference per table. */
function photoError(e: unknown): string {
  if (e instanceof ApiError && e.status === 413) return 'This photo is larger than 6 MB. Pick a smaller one.';
  if (e instanceof ApiError && e.status === 404) return 'The server does not support profile photos yet. Please update the server.';
  if (e instanceof ApiError && e.status) return e.message;
  return 'No connection to the server. Check your internet and try again.';
}

async function verifyCloudAndShow(): Promise<void> {
  try {
    const rows = await verifyCloudBackup(await localPersonalTotals(), await localCollectionTotals());
    Alert.alert('Verify cloud backup', rows.map((r) => `${r.table}: ${r.status}`).join('\n'));
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'unknown error';
    Alert.alert('Verify cloud backup', `Could not compare: ${reason}`);
  }
}

function SettingsScreen() {
  return (
    <RoleGuard>
      <SettingsScreenInner />
    </RoleGuard>
  );
}

export default withScreen(SettingsScreen, { bottom:true });
