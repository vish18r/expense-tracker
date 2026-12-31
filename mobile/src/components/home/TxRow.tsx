import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SPRING } from '../../motion';
import { haptic } from '../../ui/motion';
import { useAnimationsOn } from '../../ui/useMotionOn';
import { router } from 'expo-router';
import type { Transaction } from '../../db';
import { formatMoney } from '../../format';
import CategoryGlyph from '../../ui/CategoryGlyph';
import { useStyles, useTheme } from '../../themeMode';
import type { Palette } from '../../theme';
import PressableScale from '../../ui/PressableScale';
import { categoryStyle } from '../../categoryStyle';
import { formatDayLabel } from '../../utils/groupByDay';
import { openRename, usePayeeNames } from '../../payeeStore';
import { displayNameFor } from '../../utils/payee';

type Props = { transaction: Transaction; showDate?: boolean; onLongPress?: (t: Transaction) => void; onSwipeDelete?: (t: Transaction) => void };

const SWIPE_MAX = 120;
const SWIPE_TRIGGER = 96;

function TxRow({ transaction: t, showDate = true, onLongPress, onSwipeDelete }: Props) {
  const on = useAnimationsOn();
  const dragX = useSharedValue(0);
  const triggerSwipe = (x: Transaction) => onSwipeDelete?.(x);
  const buzz = () => haptic.warning();
  const swipe = Gesture.Pan()
    .enabled(!!onSwipeDelete)
    .activeOffsetX([-12, 12])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      dragX.value = Math.max(-SWIPE_MAX, Math.min(0, e.translationX));
    })
    .onEnd(() => {
      const revealed = dragX.value <= -SWIPE_TRIGGER;
      dragX.value = on ? withSpring(0, SPRING.snappy) : 0;
      if (revealed) {
        runOnJS(buzz)();
        runOnJS(triggerSwipe)(t);
      }
    });
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: dragX.value }] }));
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const income = t.type === 'income';
  const names = usePayeeNames();
  const title = t.note ? displayNameFor(t.note, names) : t.category;
  const subtitle = showDate ? `${t.payment} · ${formatDayLabel(t.date)}` : t.payment;
  const catStyle = categoryStyle(t.category);
  return (
    <View style={styles.swipeWrap}>
      {onSwipeDelete ? (
        <View style={styles.swipeBg} pointerEvents="none">
          <Ionicons name="trash-outline" size={22} color={colors.onButton} />
        </View>
      ) : null}
      <GestureDetector gesture={swipe}>
        <Animated.View style={rowStyle}>
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${income ? 'income' : 'expense'} ${formatMoney(t.amount)}`}
      onPress={() => router.push({ pathname: '/transaction-details', params: { id: String(t.id) } })}
      onLongPress={onLongPress ? () => onLongPress(t) : undefined}
      style={styles.row}
    >
      <View style={[styles.circle, { backgroundColor: catStyle.color }]}>
        <CategoryGlyph name={t.category} size={20} color={catStyle.onColor} />
      </View>
      <View style={styles.mid}>
        <Text
          style={styles.title}
          numberOfLines={1}
          onLongPress={t.note ? () => openRename(t.note) : undefined}
          accessibilityHint={t.note ? 'Long press to rename this payee' : undefined}
        >
          {title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>{t.category} · {subtitle}</Text>
      </View>
      <Text style={[styles.amount, { color: income ? colors.income : colors.textPrimary }]}>
        {income ? '+' : '-'}
        {formatMoney(t.amount)}
      </Text>
    </PressableScale>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export default memo(TxRow);

const makeStyles = (colors: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: space.xs, backgroundColor: colors.cardBg },
  swipeWrap: { position: 'relative' },
  swipeBg: { position: 'absolute', right: 0, top: 0, bottom: 0, width: SWIPE_MAX, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.expenseFill, borderRadius: 12 },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  icon: { fontSize: typeScale.heading },
  mid: { flex: 1 },
  title: { fontSize: typeScale.body, fontWeight: '600', color: colors.textPrimary },
  sub: { fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 2 },
  amount: { maxWidth:'46%',textAlign:'right',fontVariant:['tabular-nums'],fontSize: typeScale.body, fontWeight: '700', marginLeft: space.xs },
});
