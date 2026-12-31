import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import {DURATION as timings} from '../../motion';
import {cancelAnimation} from 'react-native-reanimated';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { standardEasing } from '../../ui/useMotion';
import { useState, useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '../../format';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import RollingAmount from '../../ui/RollingAmount';
import PressableScale from '../../ui/PressableScale';

type Props = { income: number; expense: number; monthTitle: string; onPressMonth: () => void };

export default function BalanceCard({ income, expense, monthTitle, onPressMonth }: Props) {
  const {width,fontScale}=useWindowDimensions();
  const stacked=width/fontScale<350;
  const [hidden, setHidden] = useState(false);
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View>
      <View style={styles.card}>
        <View pointerEvents="none" style={styles.glow} />
        <Shimmer />
        <View style={styles.topRow}>
          <Text style={styles.label}>Total expenses</Text>
          <PressableScale accessibilityRole="button" accessibilityLabel={`Month, ${monthTitle}. Change month`} onPress={onPressMonth} style={styles.monthPill}>
            <Text style={styles.monthText}>{monthTitle}</Text>
            <Ionicons name="chevron-down" size={14} color={colors.onInkMuted} />
          </PressableScale>
        </View>
        <View style={styles.amountRow}>
          {hidden ? (
            <Text style={styles.amount} accessibilityLabel="Amounts hidden">₹ ••••••</Text>
          ) : (
            <RollingAmount text={formatMoney(expense)} style={[styles.amount, { flex: 0 }]} />
          )}
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
            onPress={() => setHidden((h) => !h)}
            style={styles.eye}
          >
            <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.onInkMuted} />
          </PressableScale>
        </View>
      </View>
      <View style={[styles.tiles,stacked&&{flexDirection:'column'}]}>
        <Tile icon="arrow-down" tint={colors.incomeFill} pale={colors.onDarkFaint} label="Income" value={hidden ? '••••' : formatMoney(income)} />
        <Tile icon="arrow-up" tint={colors.expenseFill} pale={colors.onDarkFaint} label="Net balance" value={hidden ? '••••' : formatMoney(income - expense)} />
      </View>
    </View>
  );
}

function Tile({ icon, tint, pale, label, value }: { icon: 'arrow-down' | 'arrow-up'; tint: string; pale: string; label: string; value: string }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.tile}>
      <View style={[styles.tileCircle, { backgroundColor: pale }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.tileLabel}>{label}</Text>
        <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  card: { ...(colors.blackTheme && {borderColor:colors.cardBorder,borderWidth:1,borderBottomWidth:0}), backgroundColor: colors.ink, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, marginTop: space.sm, overflow: 'hidden' },
  glow: { position: 'absolute', top: -80, right: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: colors.primary, opacity: colors.blackTheme ? 0 : 0.14 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { flexShrink:1, color: colors.onInkMuted, fontSize: typeScale.caption, fontWeight: '600' },
  monthPill: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, minHeight: 44, paddingHorizontal: space.xs },
  monthText: { color: colors.onInkMuted, fontSize: typeScale.caption, fontWeight: '600' },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xxs },
  amount: { fontVariant:['tabular-nums'], color: colors.onInk, fontSize: typeScale.display, fontWeight: '800', flex: 1 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tiles: { ...(colors.blackTheme && {borderColor:colors.cardBorder,borderWidth:1,borderTopWidth:0}), flexDirection: 'row', gap: space.xs, backgroundColor: colors.ink, paddingHorizontal: 12, paddingBottom: 12, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  tile: { flexGrow:1, flexShrink:1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.onDarkFaint, borderRadius: 16, padding: 14 },
  tileCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { color: colors.onInkMuted, fontSize: typeScale.small },
  tileValue: { color: colors.onInk, fontSize: typeScale.body, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
});

/** Slow diagonal light sweep across the card. Off when animations are reduced. */
function Shimmer() {
  const colors = useTheme();
  const on = useAnimationsOn();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!on) return;
    x.value = 0;
    x.value = withTiming(1, { duration: timings.pulse, easing: standardEasing });
    return ()=>cancelAnimation(x);
  }, [on, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -160 + x.value * 520 }, { rotate: '20deg' }] }));
  if (!on) return null;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -40, bottom: -40, width: 90, backgroundColor: colors.onInk, opacity: 0.07 }, style]} />;
}
