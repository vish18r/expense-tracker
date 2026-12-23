import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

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
  const textColor = variant === 'solid' ? colors.onPrimary : colors.primaryButton;

  return (
    <Pressable
      onPress={onPress}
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
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.text, { fontWeight: semiBoldFont, color: off && variant !== 'solid' ? colors.disabled : textColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  base: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', width: '100%' },
  solid: { backgroundColor: colors.primaryButton },
  solidOff: { backgroundColor: colors.disabled },
  solidPressed: { backgroundColor: colors.primaryDark },
  outline: { backgroundColor: colors.background, borderWidth: 1.5, borderColor: colors.primaryButton },
  ghost: { backgroundColor: 'transparent' },
  pressedFaint: { opacity: 0.7 },
  text: { fontSize: typeScale.body },
});
