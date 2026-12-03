import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { clearToken, fetchMe, isLoggedIn, type MeResponse } from '../api/client';
import { countPendingNotificationCandidates } from '../db';

const PROFILE_PHOTO_PATH = FileSystem.documentDirectory + 'profile-photo.jpg';
const DRAWER_WIDTH = 260;

const DRAWER_ITEMS: { label: string; icon: keyof typeof Ionicons.glyphMap; path: '/home' | '/dashboard' | '/categories' | '/import-sms' | '/accounts' }[] = [
  { label: 'Home', icon: 'home-outline', path: '/home' },
  { label: 'Dashboard', icon: 'grid-outline', path: '/dashboard' },
  { label: 'Accounts', icon: 'wallet-outline', path: '/accounts' },
  { label: 'Categories', icon: 'pricetags-outline', path: '/categories' },
  { label: 'Import from SMS', icon: 'chatbox-ellipses-outline', path: '/import-sms' },
];

export function AppHeaderTitle() {
  return (
    <View style={styles.titleRow}>
      <Image source={require('../../assets/header-logo.png')} style={styles.logo} />
      <Text style={styles.titleText}>Expense Tracker</Text>
    </View>
  );
}

export function AppHeaderLeft() {
  const [drawerVisible, setDrawerVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: drawerVisible ? 0 : -DRAWER_WIDTH,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [drawerVisible, slideAnim]);

  const goTo = (path: (typeof DRAWER_ITEMS)[number]['path']) => {
    setDrawerVisible(false);
    router.push(path);
  };

  return (
    <>
      <Pressable onPress={() => setDrawerVisible(true)} style={styles.hamburgerWrap} hitSlop={10}>
        <Ionicons name="menu" size={24} color="#1f2328" />
      </Pressable>

      <Modal visible={drawerVisible} transparent animationType="none" onRequestClose={() => setDrawerVisible(false)}>
        <Pressable style={styles.drawerBackdrop} onPress={() => setDrawerVisible(false)}>
          <Animated.View style={[styles.drawerPanel, { transform: [{ translateX: slideAnim }] }]}>
            <Pressable onStartShouldSetResponder={() => true}>
              <View style={styles.drawerHeader}>
                <Image source={require('../../assets/header-logo.png')} style={styles.drawerLogo} />
                <Text style={styles.drawerTitle}>Expense Tracker</Text>
              </View>
              {DRAWER_ITEMS.map((item) => (
                <Pressable key={item.path} onPress={() => goTo(item.path)} style={styles.drawerItem}>
                  <Ionicons name={item.icon} size={20} color="#1f6feb" />
                  <Text style={styles.drawerItemText}>{item.label}</Text>
                </Pressable>
              ))}
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </>
  );
}

export function AppHeaderRight() {
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [menuVisible, setMenuVisible] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  useFocusEffect(
    useCallback(() => {
      FileSystem.getInfoAsync(PROFILE_PHOTO_PATH).then((info) => {
        setProfilePhoto(info.exists ? PROFILE_PHOTO_PATH + '?t=' + info.modificationTime : null);
      });
      countPendingNotificationCandidates().then(setPendingCount);
      isLoggedIn().then(setLoggedIn);
    }, []),
  );

  const openMenu = async () => {
    setMenuVisible(true);
    if (await isLoggedIn()) {
      try {
        setMe(await fetchMe());
      } catch {
        setMe(null);
      }
    }
  };

  const handleLogout = async () => {
    setMenuVisible(false);
    await clearToken();
    router.replace('/login');
  };

  const goToProfile = () => {
    setMenuVisible(false);
    router.push('/profile');
  };

  const goToSettings = () => {
    setMenuVisible(false);
    router.push('/settings');
  };

  return (
    <View style={styles.rightRow}>
      <Pressable onPress={() => router.push('/import-notifications')} style={styles.bellWrap}>
        <Ionicons name="notifications-outline" size={22} color="#1f2328" />
        {pendingCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{pendingCount > 9 ? '9+' : pendingCount}</Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable onPress={openMenu}>
        {profilePhoto ? (
          <Image source={{ uri: profilePhoto }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Ionicons name="person" size={16} color="#57606a" />
          </View>
        )}
      </Pressable>

      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuVisible(false)}>
          <View style={styles.menuCard}>
            {loggedIn ? (
              me ? (
                <View style={styles.profileBlock}>
                  <Text style={styles.profileName}>
                    {me.firstName} {me.lastName}
                  </Text>
                  <Text style={styles.profileDetail}>{me.phoneNumber}</Text>
                  <Text style={styles.profileDetail}>{me.email}</Text>
                </View>
              ) : (
                <View style={styles.profileBlock}>
                  <Text style={styles.profileDetail}>Loading profile…</Text>
                </View>
              )
            ) : (
              <View style={styles.profileBlock}>
                <Text style={styles.profileDetail}>Not logged in</Text>
              </View>
            )}

            <View style={styles.menuDivider} />

            {loggedIn ? (
              <Pressable onPress={goToProfile} style={styles.menuItem}>
                <Text style={styles.menuItemText}>View Profile</Text>
              </Pressable>
            ) : null}

            <Pressable onPress={goToSettings} style={styles.menuItem}>
              <Text style={styles.menuItemText}>Settings</Text>
            </Pressable>

            {loggedIn ? (
              <Pressable onPress={handleLogout} style={styles.menuItem}>
                <Text style={[styles.menuItemText, styles.menuItemDanger]}>Log out</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  setMenuVisible(false);
                  router.push('/login');
                }}
                style={styles.menuItem}
              >
                <Text style={styles.menuItemText}>Log in</Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  hamburgerWrap: { marginLeft: 12, padding: 2 },
  drawerBackdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.25)' },
  drawerPanel: {
    width: DRAWER_WIDTH,
    height: '100%',
    backgroundColor: '#fff',
    paddingTop: 56,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 2, height: 0 },
    elevation: 10,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 16,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eaeef2',
  },
  drawerLogo: { width: 28, height: 28 },
  drawerTitle: { fontSize: 16, fontWeight: '700', color: '#111' },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderRadius: 8,
  },
  drawerItemText: { fontSize: 15, fontWeight: '600', color: '#1f2328' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: { width: 26, height: 26 },
  titleText: { fontSize: 17, fontWeight: '700', color: '#111' },
  rightRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginRight: 12 },
  bellWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: '#cf222e',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '700' },
  avatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#eaeef2' },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.15)', alignItems: 'flex-end' },
  menuCard: {
    marginTop: 56,
    marginRight: 12,
    width: 230,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  profileBlock: { paddingHorizontal: 16, paddingVertical: 6 },
  profileName: { fontSize: 15, fontWeight: '700', color: '#1f6feb', marginBottom: 2 },
  profileDetail: { fontSize: 12, color: '#57606a' },
  menuDivider: { height: 1, backgroundColor: '#eaeef2', marginVertical: 8 },
  menuItem: { paddingHorizontal: 16, paddingVertical: 10 },
  menuItemText: { fontSize: 14, color: '#111', fontWeight: '600' },
  menuItemDanger: { color: '#cf222e' },
});
