import {scale as typeScale} from '../../typography';
import { AppText as Text } from '../../ui/AppText';
import { space } from '../../ui/designTokens';
import {useAnimationsOn} from '../../ui/useMotionOn';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle,  useSharedValue, withTiming } from 'react-native-reanimated';
import { useStyles } from '../../themeMode';
import { fonts, type Palette } from '../../theme';
import { DURATION, haptic } from '../../ui/motion';

type Props<T extends string> = { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void };

/** Two-or-more option control with a pill that slides to the selected option. */
export default function SegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  const reduce = !useAnimationsOn();
  const styles = useStyles(makeStyles);
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(index);
  const slot = width / options.length;

  useEffect(() => {
    x.value = withTiming(index, { duration: reduce ? 0 : DURATION.screen });
  }, [index, reduce, x]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * slot }], width: slot }));

  return (
    <View style={styles.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 8)}>
      {width > 0 ? <Animated.View style={[styles.pill, pill]} /> : null}
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="button"
          accessibilityState={{ selected: o.value === value }}
          style={styles.option}
          onPress={() => {
            if (o.value !== value) {
              haptic.light();
              onChange(o.value);
            }
          }}
        >
          <Text style={[styles.text, o.value === value && styles.textActive]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  track: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.cardBorder, padding: space.xxs },
  pill: { position: 'absolute', top: 4, left: 4, bottom: 4, borderRadius: 20, backgroundColor: colors.primary },
  option: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  text: { fontWeight: fonts.medium, fontSize: typeScale.body, color: colors.textSecondary },
  textActive: { fontWeight: fonts.semiBold, color: colors.onPrimary },
});
