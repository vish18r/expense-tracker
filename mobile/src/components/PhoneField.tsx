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
          placeholderTextColor={colors.helperGrey}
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
  container: { marginBottom: 14 },
  label: { fontSize: 14, color: colors.charcoal, marginBottom: 6 },
  row: { flexDirection: 'row', gap: 8 },
  countryCode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    backgroundColor: colors.background,
  },
  flag: { fontSize: 16 },
  codeText: { fontSize: 15, color: colors.charcoal },
  chevron: { fontSize: 10, color: colors.helperGrey },
  input: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.charcoal,
  },
  error: { fontSize: 12, color: colors.red, marginTop: 4 },
});
