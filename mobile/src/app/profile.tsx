import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { useFocusEffect } from 'expo-router';
import { fetchMe, type MeResponse } from '../api/client';

const PROFILE_PHOTO_PATH = FileSystem.documentDirectory + 'profile-photo.jpg';

export default function ProfileScreen() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchMe()
        .then(setMe)
        .catch(() => setMe(null))
        .finally(() => setLoading(false));
      FileSystem.getInfoAsync(PROFILE_PHOTO_PATH).then((info) => {
        setProfilePhoto(info.exists ? PROFILE_PHOTO_PATH + '?t=' + info.modificationTime : null);
      });
    }, []),
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1f6feb" />
      </View>
    );
  }

  if (!me) {
    return (
      <View style={styles.center}>
        <Text style={styles.statusText}>Couldn't load your profile.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.avatarRow}>
        {profilePhoto ? (
          <Image source={{ uri: profilePhoto }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarPlaceholderText}>No photo</Text>
          </View>
        )}
        <Text style={styles.name}>
          {me.firstName} {me.lastName}
        </Text>
      </View>

      <View style={styles.fieldBlock}>
        <Text style={styles.label}>Mobile Number</Text>
        <Text style={styles.value}>{me.phoneNumber}</Text>
      </View>

      <View style={styles.fieldBlock}>
        <Text style={styles.label}>Email</Text>
        <Text style={styles.value}>{me.email}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa', padding: 16 },
  center: { flex: 1, backgroundColor: '#f6f8fa', alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 14, color: '#57606a' },
  avatarRow: { alignItems: 'center', marginBottom: 24, gap: 10 },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#eaeef2' },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  avatarPlaceholderText: { fontSize: 11, color: '#8b949e' },
  name: { fontSize: 18, fontWeight: '700', color: '#111' },
  fieldBlock: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    padding: 14,
    marginBottom: 12,
  },
  label: { fontSize: 12, color: '#8b949e', marginBottom: 4 },
  value: { fontSize: 15, color: '#111', fontWeight: '600' },
});
