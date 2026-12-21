import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useFontFamily } from '../theme/FontContext';
import { useStyles, useTheme } from '../themeMode';
import type { Palette } from '../theme';

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  error?: string | null;
};

export default function PhoneField({ value, onChangeText, error }: Props) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const mediumFont = useFontFamily('Poppins_500Medium');
  const regularFont = useFontFamily('Poppins_400Regular');

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { fontFamily: mediumFont }]}>Mobile Number</Text>
      <View style={styles.row}>
        <View style={styles.countryCode}>
          <Text style={styles.flag}>🇮🇳</Text>
          <Text style={[styles.codeText, { fontFamily: regularFont }]}>+91</Text>
          <Text style={styles.chevron}>▾</Text>
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="Enter your mobile number"
          placeholderTextColor={colors.textSecondary}
          keyboardType="phone-pad"
          maxLength={10}
          style={[styles.input, { fontFamily: regularFont }]}
        />
      </View>
      {error ? <Text style={[styles.error, { fontFamily: regularFont }]}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  container: { marginBottom: 16 },
  label: { fontSize: 14, color: colors.textPrimary, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  countryCode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 52,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    backgroundColor: colors.inputBackground,
  },
  flag: { fontSize: 16 },
  codeText: { fontSize: 15, color: colors.textPrimary },
  chevron: { fontSize: 10, color: colors.textSecondary },
  input: {
    flex: 1,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    height: 52,
    paddingHorizontal: 16,
    fontSize: 15,
    color: colors.textPrimary,
  },
  error: { fontSize: 12, color: colors.expense, marginTop: 4 },
});
