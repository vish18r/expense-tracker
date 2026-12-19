import { useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useFontFamily } from '../theme/FontContext';
import { useShake } from '../ui/useMotion';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

type Props = TextInputProps & {
  label: string;
  helperText?: string;
  error?: string | null;
  rightElement?: React.ReactNode;
  leftIcon?: React.ReactNode;
};

export default function TextField({ label, helperText, error, rightElement, leftIcon, style, onFocus, onBlur, ...rest }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const [focused, setFocused] = useState(false);
  const mediumFont = useFontFamily('Poppins_500Medium');
  // Shakes once each time a new error appears.
  const shake = useShake(error);
  const regularFont = useFontFamily('Poppins_400Regular');

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { fontFamily: mediumFont }]}>{label}</Text>
        {helperText ? (
          <Text style={[styles.helper, { fontFamily: regularFont }]}> ({helperText})</Text>
        ) : null}
      </View>
      <Animated.View style={[styles.inputRow, shake]}>
        {leftIcon ? <View style={styles.leftElement}>{leftIcon}</View> : null}
        <TextInput
          placeholderTextColor={colors.helperGrey}
          style={[
            styles.input,
            { fontFamily: regularFont },
            rightElement ? styles.inputWithRightElement : null,
            leftIcon ? styles.inputWithLeftElement : null,
            focused ? styles.inputFocused : null,
            error ? styles.inputError : null,
            style,
          ]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {rightElement ? <View style={styles.rightElement}>{rightElement}</View> : null}
      </Animated.View>
      {error ? <Text style={[styles.error, { fontFamily: regularFont }]}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  container: { marginBottom: 14 },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 6 },
  label: { fontSize: 14, color: colors.charcoal },
  helper: { fontSize: 11, color: colors.helperGrey },
  inputRow: { position: 'relative', justifyContent: 'center' },
  input: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1.5,
    borderColor: colors.inputBackground,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.charcoal,
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: colors.background },
  inputError: { borderColor: colors.expense },
  inputWithRightElement: { paddingRight: 38 },
  inputWithLeftElement: { paddingLeft: 40 },
  rightElement: { position: 'absolute', right: 10 },
  leftElement: { position: 'absolute', left: 12, zIndex: 1 },
  error: { fontSize: 12, color: colors.red, marginTop: 4 },
});
