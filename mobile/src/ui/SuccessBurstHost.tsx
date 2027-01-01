import { useEffect } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { AppText as Text } from './AppText';
import { space } from './designTokens';
import { haptic } from './motion';
import { useAnimationsOn } from './useMotionOn';
import { useTheme } from '../themeMode';
import { fonts, withAlpha } from '../theme';
import { scale as typeScale } from '../typography';
import Button from '../components/Button';
import { closeSuccessBurst, useSuccessBurst } from '../successBurst';

/** Reusable completion overlay: a ring reveal, a spring checkmark, and the saved amount. Mounted once per screen. */
export default function SuccessBurstHost() {
  const info = useSuccessBurst();
  const colors = useTheme();
  const reduce = !useAnimationsOn();
  const scale = useSharedValue(0);
  const ring = useSharedValue(0);

  useEffect(() => {
    if (!info) return;
    haptic.success();
    if (reduce) {
      scale.value = 1;
      ring.value = 1;
      return;
    }
    scale.value = 0;
    ring.value = 0;
    ring.value = withTiming(1, { duration: 600 });
    scale.value = withDelay(150, withSpring(1, { damping: 9, stiffness: 140 }));
  }, [info, reduce, scale, ring]);

  const check = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: scale.value }));
  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.6 + ring.value * 0.8 }],
    opacity: (1 - ring.value) * 0.6,
  }));

  if (!info) return null;
  const accent = info.accent === 'income' ? colors.income : info.accent === 'expense' ? colors.expenseFill : colors.primary;

  const done = () => {
    const callback = info.onDone;
    closeSuccessBurst();
    callback?.();
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={done}>
      <View style={[styles.backdrop, { backgroundColor: withAlpha(colors.background, 0.82) }]}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}>
          <View style={styles.badgeWrap}>
            <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: accent }, ringStyle]} />
            <Animated.View style={[styles.badge, { backgroundColor: accent, shadowColor: accent }, check]}>
              <Ionicons name="checkmark" size={40} color={colors.onPrimary} />
            </Animated.View>
          </View>
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{info.title}</Text>
          {info.amount ? <Text style={[styles.amount, { color: accent }]}>{info.amount}</Text> : null}
          {info.detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{info.detail}</Text> : null}
          <Button label="Done" onPress={done} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.md },
  card: { width: '100%', maxWidth: 420, borderRadius: 24, borderWidth: 1, padding: space.md, alignItems: 'center', gap: space.sm },
  badgeWrap: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 96, height: 96, borderRadius: 48, borderWidth: 3 },
  badge: {
    width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center',
    shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  title: { fontWeight: fonts.bold, fontSize: typeScale.heading, textAlign: 'center' },
  amount: { fontWeight: fonts.bold, fontSize: typeScale.title, fontVariant: ['tabular-nums'], textAlign: 'center' },
  detail: { fontWeight: fonts.regular, fontSize: typeScale.caption, textAlign: 'center' },
});
