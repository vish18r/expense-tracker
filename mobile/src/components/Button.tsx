import {actionSurface} from '../theme';
import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, cancelAnimation } from 'react-native-reanimated';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';
import { DURATION } from '../motion';
import { useAnimationsOn } from '../ui/useMotionOn';

/** solid: blue fill, white text. outline: white with blue border. ghost: text only. */
export type ButtonVariant = 'solid' | 'outline' | 'ghost';

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: ButtonVariant;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** The one button for every screen. Full width, 52pt tall, theme colours only. */
export default function Button({ label, onPress, disabled, loading, variant = 'solid', accessibilityLabel, style }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const semiBoldFont = '600' as const;
  const off = disabled || loading;
  const textColor = variant === 'solid' ? (colors.blackTheme ? colors.textPrimary : colors.onPrimary) : colors.primaryButton;
  // Press feedback: the label scales to 0.97 over 150 ms and back. Colour change stays as before.
  const animate = useAnimationsOn();
  const press = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));
  const setPress = (to: number) => {
    if (!animate || off) return;
    cancelAnimation(press);
    press.value = withTiming(to, { duration: DURATION.press });
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPress(0.97)}
      onPressOut={() => setPress(1)}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        variant === 'solid' && (off ? styles.solidOff : styles.solid),
        variant === 'outline' && styles.outline,
        variant === 'ghost' && styles.ghost,
        pressed && !off && variant === 'solid' && styles.solidPressed,
        pressed && !off && variant !== 'solid' && styles.pressedFaint,
        style,
      ]}
    >
      <Animated.View style={[styles.inner, pressStyle]}>
        {loading ? (
          <ActivityIndicator color={textColor} />
        ) : (
          <Text numberOfLines={1} style={[styles.text, { fontWeight: semiBoldFont, color: off && variant !== 'solid' ? colors.disabledText : textColor }]}>{label}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  base: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', width: '100%' },
  solid: actionSurface(colors),
  solidOff: { backgroundColor: colors.disabled },
  solidPressed: { backgroundColor: colors.blackTheme ? colors.surface : colors.primaryDark },
  outline: { backgroundColor: colors.background, borderWidth: 1.5, borderColor: colors.primaryButton },
  ghost: { backgroundColor: 'transparent' },
  pressedFaint: { opacity: 0.7 },
  inner: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: typeScale.body },
});
