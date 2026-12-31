import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import {MOTION} from '../motion';
import Animated,{FadeInLeft} from 'react-native-reanimated';
import {useAnimationsOn} from '../ui/useMotionOn';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { clearToken, fetchMe, isLoggedIn, type MeResponse } from '../api/client';
import { syncProfilePhoto } from '../profilePhoto';
import { useWhoAmI } from '../useRole';
import { initialsFromName } from '../initials';
import { countPendingNotificationCandidates } from '../db';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import { APP_NAME } from '../brand';

const DRAWER_WIDTH = 260;

const DRAWER_ITEMS: { label: string; icon: keyof typeof Ionicons.glyphMap; path: '/home' | '/dashboard' | '/categories' | '/import-sms' }[] = [
  { label: 'Home', icon: 'home-outline', path: '/home' },
  { label: 'Dashboard', icon: 'grid-outline', path: '/dashboard' },
  { label: 'Categories', icon: 'pricetags-outline', path: '/categories' },
  { label: 'Messages', icon: 'chatbox-ellipses-outline', path: '/import-sms' },
];

export function AppHeaderTitle() {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.titleRow}>
      <Image source={require('../../assets/header-logo.png')} style={styles.logo} />
      <Text style={styles.titleText}>{APP_NAME}</Text>
    </View>
  );
}

export function AppHeaderLeft() {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const motion = useAnimationsOn();

  const goTo = (path: (typeof DRAWER_ITEMS)[number]['path']) => {
    setDrawerVisible(false);
    router.push(path);
  };

  return (
    <>
      <Pressable onPress={() => setDrawerVisible(true)} style={styles.hamburgerWrap} hitSlop={10}>
        <Ionicons name="menu" size={24} color={colors.textPrimary} />
      </Pressable>

      <Modal visible={drawerVisible} transparent animationType="none" onRequestClose={() => setDrawerVisible(false)}>
        <Pressable style={styles.drawerBackdrop} onPress={() => setDrawerVisible(false)}>
          <Animated.View entering={motion?FadeInLeft.duration(MOTION.base):undefined} style={styles.drawerPanel}>
            <Pressable onStartShouldSetResponder={() => true}>
              <View style={styles.drawerHeader}>
                <Image source={require('../../assets/header-logo.png')} style={styles.drawerLogo} />
                <Text style={styles.drawerTitle}>{APP_NAME}</Text>
              </View>
              {DRAWER_ITEMS.map((item) => (
                <Pressable key={item.path} onPress={() => goTo(item.path)} style={styles.drawerItem}>
                  <Ionicons name={item.icon} size={20} color={colors.primary} />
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
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const who = useWhoAmI();
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [menuVisible, setMenuVisible] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  useFocusEffect(
    useCallback(() => {
      syncProfilePhoto().then(setProfilePhoto).catch(() => {});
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
        <Ionicons name="notifications-outline" size={22} color={colors.textPrimary} />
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
            <Text style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 12 }}>{initialsFromName(who.name)}</Text>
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

const makeStyles = (colors: Palette) => StyleSheet.create({
  hamburgerWrap: { marginLeft: 12, padding: 2 },
  drawerBackdrop: { flex: 1, flexDirection: 'row', backgroundColor: colors.overlay },
  drawerPanel: {
    width: DRAWER_WIDTH,
    height: '100%',
    backgroundColor: colors.background,
    paddingTop: 56,
    paddingHorizontal: space.xs,
    borderRightWidth: 1,
    borderRightColor: colors.cardBorder,
    shadowColor: colors.black,
    shadowOpacity: colors.isDark ? 0 : 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 2, height: 0 },
    elevation: colors.isDark ? 0 : 10,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: space.sm,
    marginBottom: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  drawerLogo: { ...(colors.blackTheme && {backgroundColor: colors.background, tintColor: colors.primary}), width: 28, height: 28 },
  drawerTitle: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 16,
  },
  drawerItemText: { fontSize: typeScale.body, fontWeight: fonts.medium, color: colors.textPrimary },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  logo: { ...(colors.blackTheme && {backgroundColor: colors.background, tintColor: colors.primary}), width: 26, height: 26 },
  titleText: { fontSize: typeScale.heading, fontWeight: fonts.semiBold, color: colors.textPrimary },
  rightRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginRight: 12 },
  bellWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: colors.expense,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.onExpense, fontSize: typeScale.small, fontWeight: fonts.bold },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.border },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'flex-end' },
  menuCard: {
    marginTop: 56,
    marginRight: 12,
    width: 240,
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingVertical: space.xs,
    shadowColor: colors.black,
    shadowOpacity: colors.isDark ? 0 : 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: colors.isDark ? 0 : 6,
  },
  profileBlock: { paddingHorizontal: space.sm, paddingVertical: space.xs },
  profileName: { fontSize: typeScale.body, fontWeight: fonts.semiBold, color: colors.primary, marginBottom: 2 },
  profileDetail: { fontSize: typeScale.caption, fontWeight: fonts.regular, color: colors.textSecondary },
  menuDivider: { height: 1, backgroundColor: colors.border, marginVertical: space.xs },
  menuItem: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space.sm, paddingVertical: space.xs },
  menuItemText: { fontSize: typeScale.body, color: colors.textPrimary, fontWeight: fonts.medium },
  menuItemDanger: { color: colors.expense },
});
