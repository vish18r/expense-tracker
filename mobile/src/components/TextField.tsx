import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInputProps, View } from 'react-native';
import Animated, { cancelAnimation, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { DURATION } from '../motion';
import { useAnimationsOn } from '../ui/useMotionOn';
import { useShake } from '../ui/useMotion';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

const AnimatedInput = Animated.createAnimatedComponent(TextInput);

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
  const mediumFont = '500' as const;
  // Shakes once each time a new error appears.
  const shake = useShake(error);
  // Focus: border and background blend over 180 ms. Error colour stays instant.
  const animate = useAnimationsOn();
  const focus = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(focus);
    if (!animate) { focus.value = focused ? 1 : 0; return; }
    focus.value = withTiming(focused ? 1 : 0, { duration: DURATION.field });
  }, [focused, animate, focus]);
  const hasError = !!error;
  const focusStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(focus.value, [0, 1], [colors.inputBackground, colors.card]),
    borderColor: hasError ? colors.expense : interpolateColor(focus.value, [0, 1], [(colors.blackTheme ? colors.border : colors.cardBorder), colors.primary]),
  }), [colors.inputBackground, colors.card, colors.blackTheme, colors.border, colors.cardBorder, colors.primary, colors.expense, hasError]);
  const regularFont = '400' as const;

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { fontWeight: mediumFont }]}>{label}</Text>
        {helperText ? (
          <Text style={[styles.helper, { fontWeight: regularFont }]}> ({helperText})</Text>
        ) : null}
      </View>
      <Animated.View style={[styles.inputRow, shake]}>
        {leftIcon ? <View style={styles.leftElement}>{leftIcon}</View> : null}
        <AnimatedInput
          placeholderTextColor={colors.textSecondary}
          style={[
            styles.input,
            { fontWeight: regularFont },
            rightElement ? styles.inputWithRightElement : null,
            leftIcon ? styles.inputWithLeftElement : null,
            focused ? styles.inputFocused : null,
            error ? styles.inputError : null,
            focusStyle,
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
      {error ? <Text style={[styles.error, { fontWeight: regularFont }]}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  container: { marginBottom: space.sm },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: space.xs },
  label: { fontSize: typeScale.body, color: colors.textPrimary },
  helper: { fontSize: typeScale.caption, color: colors.textSecondary },
  inputRow: { position: 'relative', justifyContent: 'center' },
  input: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: (colors.blackTheme ? colors.border : colors.cardBorder),
    borderRadius: 16,
    minHeight: 52,
    paddingHorizontal: space.sm,
    fontSize: typeScale.body,
    color: colors.textPrimary,
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: colors.card },
  inputError: { borderColor: colors.expense },
  inputWithRightElement: { paddingRight: 44 },
  inputWithLeftElement: { paddingLeft: 44 },
  rightElement: { position: 'absolute', right: 14 },
  leftElement: { position: 'absolute', left: 16, zIndex: 1 },
  error: { fontSize: typeScale.caption, color: colors.expense, marginTop: space.xxs },
});
