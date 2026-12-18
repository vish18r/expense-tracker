import { useCallback, useState } from 'react';
import RoleGuard from '../components/RoleGuard';
import { Alert, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View, Pressable } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import DateTimePicker from '@react-native-community/datetimepicker';
import Constants from 'expo-constants';
import { LogoHorizontal } from '../ui/Logo';
import { clearToken, getServerAddress, isLoggedIn, setServerAddress } from '../api/client';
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
import { colors } from '../theme/colors';
import { countPendingChanges, getLastSyncedAt, localCollectionTotals, localPersonalTotals } from '../db';
import { verifyCloudBackup } from '../dailyCloudSync';
import { syncNow } from '../sync';

const PROFILE_PHOTO_PATH = FileSystem.documentDirectory + 'profile-photo.jpg';

async function persistProfilePhoto(sourceUri: string): Promise<string> {
  await FileSystem.copyAsync({ from: sourceUri, to: PROFILE_PHOTO_PATH });
  return PROFILE_PHOTO_PATH + '?t=' + Date.now();
}

function SettingsScreenInner() {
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
    const info = await FileSystem.getInfoAsync(PROFILE_PHOTO_PATH);
    setProfilePhoto(info.exists ? PROFILE_PHOTO_PATH + '?t=' + info.modificationTime : null);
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
      setProfilePhoto(await persistProfilePhoto(result.assets[0].uri));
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
      setProfilePhoto(await persistProfilePhoto(result.assets[0].uri));
    }
  };

  const removePhoto = async () => {
    await FileSystem.deleteAsync(PROFILE_PHOTO_PATH, { idempotent: true });
    setProfilePhoto(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.sectionTitle}>Profile photo</Text>
      <View style={styles.avatarRow}>
        {profilePhoto ? (
          <Image source={{ uri: profilePhoto }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarPlaceholderText}>No photo</Text>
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

      <Text style={styles.sectionTitle}>Cloud backup</Text>
      <Pressable
        onPress={() => void verifyCloudAndShow()}
        style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
      >
        <Text style={styles.secondaryBtnText}>Verify cloud backup</Text>
      </Pressable>
      <Text style={styles.sectionTitle}>Auto-capture PhonePe/UPI payments</Text>
      <Text style={styles.statusText}>
        {notifStatus === 'authorized'
          ? 'Notification access is enabled. Credited/debited amounts from PhonePe will be captured automatically.'
          : 'Notification access is off. Enable it so the app can read PhonePe payment notifications and suggest entries for credited/debited amounts.'}
      </Text>
      {notifStatus !== 'authorized' ? (
        <Pressable
          onPress={() => {
            requestNotificationPermission();
          }}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.primaryText}>Enable notification access</Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => router.push('/import-notifications')}
        style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
      >
        <Text style={styles.secondaryBtnText}>View captured payments</Text>
      </Pressable>
      <Pressable
        onPress={() => router.push('/capture-debug')}
        style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
      >
        <Text style={styles.secondaryBtnText}>Capture debug (Paytm for Business)</Text>
      </Pressable>
      <Pressable
        onPress={() => router.push('/capture-health')}
        style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
      >
        <Text style={styles.secondaryBtnText}>Capture health</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Reminders</Text>
      <View style={styles.reminderRow}>
        <Text style={styles.label}>Daily reminder</Text>
        <Switch value={reminderEnabled} onValueChange={toggleReminder} />
      </View>
      {reminderEnabled ? (
        <Pressable
          onPress={() => setShowTimePicker(true)}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryBtnText}>
            Reminder time: {String(reminderHour).padStart(2, '0')}:{String(reminderMinute).padStart(2, '0')}
          </Text>
        </Pressable>
      ) : null}
      {showTimePicker ? (
        <DateTimePicker
          value={new Date(2000, 0, 1, reminderHour, reminderMinute)}
          mode="time"
          is24Hour={false}
          onChange={onTimePicked}
        />
      ) : null}

      <Text style={styles.sectionTitle}>Sync</Text>
      <Text style={styles.label}>
        Last synced: {lastSynced ? new Date(lastSynced).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'never'}
      </Text>
      {unsyncedCount > 0 ? (
        <Text style={styles.label}>{unsyncedCount} changes not yet saved to the server</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={syncing}
        onPress={async () => {
          setSyncing(true);
          await syncNow().catch(() => {});
          await refreshSyncInfo();
          setSyncing(false);
        }}
        style={styles.secondaryBtn}
      >
        <Text style={styles.secondaryBtnText}>{syncing ? 'Syncing...' : 'Sync now'}</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Server</Text>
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

      <Text style={styles.sectionTitle}>Account</Text>
      {loggedIn ? (
        <View>
          <Text style={styles.statusText}>You are logged in and synced with the server.</Text>
          <Pressable onPress={handleLogout} style={({ pressed }) => [styles.dangerBtn, pressed && styles.pressed]}>
            <Text style={styles.dangerText}>Log out</Text>
          </Pressable>
        </View>
      ) : (
        <View>
          <Text style={styles.statusText}>You are not logged in.</Text>
          <Pressable onPress={() => router.push('/login')} style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
            <Text style={styles.primaryText}>Go to login</Text>
          </Pressable>
        </View>
      )}
      <Text style={styles.sectionTitle}>About</Text>
      <View style={styles.aboutRow}>
        <LogoHorizontal height={48} />
        <Text style={styles.aboutVersion}>Version {Constants.expoConfig?.version ?? '1.0.0'}</Text>
      </View>
      {loggedIn ? (
        <>
          <Text style={styles.sectionTitle}>Danger zone</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete account"
            onPress={() => router.push('/delete-account')}
            style={({ pressed }) => [styles.dangerBtn, styles.deleteAccountBtn, pressed && styles.pressed]}
          >
            <Text style={styles.dangerText}>Delete account</Text>
          </Pressable>
          <Text style={styles.hint}>Permanently deletes your account and all your data.</Text>
        </>
      ) : null}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginTop: 16, marginBottom: 8 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  label: { fontSize: 13, color: colors.textSecondary, marginBottom: 4 },
  hint: { fontSize: 12, color: colors.textSecondary, marginTop: 6 },
  statusText: { fontSize: 14, color: colors.textSecondary, marginBottom: 12 },
  input: {
    backgroundColor: colors.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    marginBottom: 8,
  },
  primaryBtn: {
    backgroundColor: colors.primaryButton,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: { color: colors.white, fontWeight: '700' },
  dangerBtn: {
    backgroundColor: colors.white,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.expense,
  },
  dangerText: { color: colors.expense, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  deleteAccountBtn: { minHeight: 48, justifyContent: 'center', backgroundColor: colors.expensePale },
  aboutRow: { alignItems: 'center', paddingVertical: 12, marginBottom: 24 },
  aboutVersion: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.border },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  avatarPlaceholderText: { fontSize: 11, color: colors.textSecondary },
  avatarButtons: { flex: 1, gap: 8 },
  smallBtn: {
    backgroundColor: colors.white,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  smallBtnText: { color: colors.primaryButton, fontWeight: '600', fontSize: 13 },
  removeText: { color: colors.expense, fontWeight: '600', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: colors.white,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 8,
  },
  secondaryBtnText: { color: colors.primaryButton, fontWeight: '700' },
});

/** Compares this phone's totals with the server's and shows Matches or the difference per table. */
async function verifyCloudAndShow(): Promise<void> {
  try {
    const rows = await verifyCloudBackup(await localPersonalTotals(), await localCollectionTotals());
    Alert.alert('Verify cloud backup', rows.map((r) => `${r.table}: ${r.status}`).join('\n'));
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'unknown error';
    Alert.alert('Verify cloud backup', `Could not compare: ${reason}`);
  }
}

export default function SettingsScreen() {
  return (
    <RoleGuard>
      <SettingsScreenInner />
    </RoleGuard>
  );
}
