import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFontFamily } from '../theme/FontContext';
import { useStyles } from '../themeMode';
import type { Palette } from '../theme';

type Props = {
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
};

export default function Checkbox({ checked, onToggle, children }: Props) {
  const styles = useStyles(makeStyles);
  const regularFont = useFontFamily('Poppins_400Regular');

  return (
    <Pressable style={styles.row} onPress={onToggle}>
      <View style={[styles.box, checked && styles.boxChecked]}>
        {checked && <Text style={styles.mark}>✓</Text>}
      </View>
      <Text style={[styles.text, { fontFamily: regularFont }]}>{children}</Text>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  box: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  boxChecked: { backgroundColor: colors.primary },
  mark: { color: colors.onButton, fontSize: 12, fontWeight: '700' },
  text: { flex: 1, fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});
