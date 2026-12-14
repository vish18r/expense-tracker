import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme/colors';
import { useFontFamily } from '../theme/FontContext';

type Variant = 'solid' | 'outline';

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: Variant;
};

export default function PrimaryButton({ label, onPress, disabled, loading, variant = 'solid' }: Props) {
  const semiBoldFont = useFontFamily('Poppins_600SemiBold');
  const isOutline = variant === 'outline';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        isOutline
          ? styles.outline
          : disabled
            ? styles.solidDisabled
            : styles.solidEnabled,
        pressed && !disabled && !isOutline && styles.pressedSolid,
        pressed && (disabled || isOutline) && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isOutline ? colors.navy : colors.white} />
      ) : (
        <Text
          style={[
            styles.text,
            { fontFamily: semiBoldFont },
            isOutline ? styles.outlineText : styles.solidText,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  outline: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.navy,
  },
  solidEnabled: { backgroundColor: colors.navy },
  solidDisabled: { backgroundColor: colors.disabled },
  pressed: { opacity: 0.8 },
  pressedSolid: { backgroundColor: colors.primaryDark },
  text: { fontSize: 16 },
  outlineText: { color: colors.navy },
  solidText: { color: colors.white },
});
