import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from './designTokens';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming, cancelAnimation } from 'react-native-reanimated';
import { useEffect } from 'react';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { DURATION } from '../motion';
import { useAnimationsOn } from './useMotionOn';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** The one chip for filters, type toggles and period pickers. Selected = pale blue with dark blue text. */
export default function Chip({ label, selected, onPress, icon, style }: Props) {
  const styles = useStyles(makeStyles);
  const palette = useTheme();
  const animate = useAnimationsOn();
  // 0 = idle, 1 = selected. The surface colour blends between them over 200 ms when selection changes.
  const progress = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    cancelAnimation(progress);
    if (!animate) {
      progress.value = selected ? 1 : 0;
      return;
    }
    progress.value = withTiming(selected ? 1 : 0, { duration: DURATION.chip });
  }, [selected, animate, progress]);

  const surface = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [palette.background, palette.primaryPale]),
    borderColor: interpolateColor(progress.value, [0, 1], [palette.border, palette.blackTheme ? palette.primary : palette.primaryPale]),
  }), [palette.background, palette.border, palette.primaryPale, palette.blackTheme, palette.primary]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed, style]}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.surface, surface]} />
      {icon}
      <Text numberOfLines={1} style={[styles.text, selected ? styles.textSelected : styles.textIdle]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  chip: { minHeight: 44, paddingHorizontal: space.sm, borderRadius: 22, borderWidth: 1, borderColor: 'transparent', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, overflow: 'hidden' },
  surface: { borderRadius: 22, borderWidth: 1 },
  pressed: { opacity: 0.8 },
  text: { fontSize: typeScale.caption, fontWeight: '600' },
  textIdle: { color: colors.textPrimary },
  textSelected: { color: colors.primaryDark },
});
