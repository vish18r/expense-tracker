import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { DURATION } from '../../motion';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { currentProfilePhoto, syncProfilePhoto } from '../../profilePhoto';
import { useTheme, useStyles } from '../../themeMode';
import type { Palette } from '../../theme';
import { useWhoAmI } from '../../useRole';
import { roleLabel } from '../../menuItems';
import { confirmLogout } from '../confirmLogout';

export default function AccountMenu() {
  const who = useWhoAmI();
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const safe = useSafeAreaInsets();
  const anchor = useRef<React.ComponentRef<typeof View>>(null);
  const [top, setTop] = useState<number | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = async () => {
      const cached = await currentProfilePhoto().catch(() => null);
      if (!active) return;
      setPhoto(cached);
      const latest = await syncProfilePhoto().catch(() => cached);
      if (active) setPhoto(latest);
    };
    if (who.ready) void refresh();
    return () => { active = false; setPhoto(null); };
  }, [who.ready, who.email]));
  const close = () => setTop(null);
  // Origin-aware open: the panel grows out of the avatar's corner (top right) instead of appearing in place.
  const on = useAnimationsOn();
  const open = useSharedValue(0);
  useEffect(() => {
    if (top === null) return;
    open.value = on ? withTiming(1, { duration: DURATION.quick, easing: Easing.out(Easing.cubic) }) : 1;
  }, [top, on, open]);
  const panelStyle = useAnimatedStyle(() => ({
    opacity: open.value,
    transformOrigin: 'top right',
    transform: [{ scale: 0.92 + 0.08 * open.value }],
  }));
  const initials = who.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const avatar = photo ? (
    <Image source={{ uri: photo }} style={styles.avatar} resizeMode="cover"
      onError={() => setPhoto(current => current === photo ? null : current)} />
  ) : initials ? <Text style={styles.initials}>{initials}</Text>
    : <Ionicons name="person-outline" color={colors.primary} size={20} />;
  const actions = [
    { label: 'View profile', icon: 'person-outline', run: () => router.navigate('/profile') },
    { label: 'Log out', icon: 'log-out-outline', run: () => confirmLogout(close) },
    { label: 'Delete account', icon: 'trash-outline', run: () => router.push('/delete-account') },
  ] as const;

  return (
    <View ref={anchor} collapsable={false}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open account menu"
        accessibilityState={{ expanded: top !== null }} style={styles.avatar}
        onPress={() => anchor.current?.measureInWindow((_, y, _width, height) =>
          setTop(Math.max(safe.top, y + height) + 8))}>
        {avatar}
      </Pressable>
      <Modal visible={top !== null} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <View style={[styles.overlay, { paddingTop: top ?? safe.top, paddingBottom: safe.bottom + 12 }]}>
          <Pressable accessibilityLabel="Close account menu" accessibilityRole="button"
            style={StyleSheet.absoluteFill} onPress={close} />
          <Animated.View style={[styles.panel, panelStyle]} accessibilityViewIsModal>
            <ScrollView bounces={false}>
              <View style={styles.identity}>
                <View style={styles.avatar}>{avatar}</View>
                <View style={{ flex: 1, gap: space.xxs }}>
                  <Text style={styles.name}>{who.name || 'My account'}</Text>
                  {!!who.email && <Text style={styles.detail}>{who.email}</Text>}
                  {!!who.phoneNumber && <Text style={styles.detail}>{who.phoneNumber}</Text>}
                  {who.role && <Text style={styles.role}>{roleLabel(who.role)}</Text>}
                </View>
              </View>
              {!!who.shopName && (
                <View style={styles.shop}>
                  <Ionicons name="storefront-outline" size={20} color={colors.textSecondary} />
                  <Text style={styles.label}>{who.shopName}</Text>
                </View>
              )}
              {actions.map(action => {
                const danger = action.icon === 'trash-outline';
                return (
                  <Pressable key={action.label} accessibilityRole="button"
                    style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.inputBackground }]}
                    onPress={() => { close(); action.run(); }}>
                    <Ionicons name={action.icon} size={21} color={danger ? colors.expense : colors.primary} />
                    <Text style={[styles.label, danger && { color: colors.expense }]}>{action.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (c: Palette) => StyleSheet.create({
  overlay: { flex: 1, alignItems: 'flex-end', paddingHorizontal: 12, backgroundColor: c.overlay },
  panel: { width: '100%', maxWidth: 344, flexShrink: 1, backgroundColor: c.card, borderRadius: 20,
    borderWidth: 1, borderColor: c.cardBorder, overflow: 'hidden', elevation: 8 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.inputBackground },
  initials: { fontWeight: '800', fontSize: typeScale.body, color: c.primary },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.sm },
  name: { fontSize: typeScale.heading, fontWeight: '700', color: c.textPrimary },
  detail: { fontSize: typeScale.caption, color: c.textSecondary },
  role: { alignSelf: 'flex-start', marginTop: 3, backgroundColor: c.inputBackground, color: c.primary,
    paddingVertical: space.xxs, paddingHorizontal: 10, borderRadius: 12, fontSize: typeScale.caption, fontWeight: '700' },
  shop: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.inputBackground,
    marginHorizontal: 12, marginBottom: 12, borderRadius: 12, padding: 12 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 15,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.cardBorder },
  label: { flex: 1, color: c.textPrimary, fontWeight: '600', fontSize: typeScale.body },
});
