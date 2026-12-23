import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useStyles } from '../themeMode';
import type { Palette } from '../theme';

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
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.chip, selected ? styles.selected : styles.idle, pressed && styles.pressed, style]}
    >
      {icon}
      <Text style={[styles.text, selected ? styles.textSelected : styles.textIdle]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  idle: { backgroundColor: colors.background, borderColor: colors.border },
  selected: { backgroundColor: colors.primaryPale, borderColor: colors.primaryPale },
  pressed: { opacity: 0.8 },
  text: { fontSize: typeScale.caption, fontWeight: '600' },
  textIdle: { color: colors.textPrimary },
  textSelected: { color: colors.primaryDark },
});
