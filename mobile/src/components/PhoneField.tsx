import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { StyleSheet, View } from 'react-native';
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
  const mediumFont = '500' as const;
  const regularFont = '400' as const;

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { fontWeight: mediumFont }]}>Mobile Number</Text>
      <View style={styles.row}>
        <View style={styles.countryCode}>
          <Text style={styles.flag}>🇮🇳</Text>
          <Text style={[styles.codeText, { fontWeight: regularFont }]}>+91</Text>
          <Text style={styles.chevron}>▾</Text>
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="Enter your mobile number"
          placeholderTextColor={colors.textSecondary}
          keyboardType="phone-pad"
          maxLength={10}
          style={[styles.input, { fontWeight: regularFont }]}
        />
      </View>
      {error ? <Text style={[styles.error, { fontWeight: regularFont }]}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  container: { marginBottom: space.sm },
  label: { fontSize: typeScale.body, color: colors.textPrimary, marginBottom: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  countryCode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxs,
    paddingHorizontal: 12,
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    backgroundColor: colors.inputBackground,
  },
  flag: { fontSize: typeScale.body },
  codeText: { fontSize: typeScale.body, color: colors.textPrimary },
  chevron: { fontSize: typeScale.small, color: colors.textSecondary },
  input: {
    flex: 1,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    minHeight: 52,
    paddingHorizontal: space.sm,
    fontSize: typeScale.body,
    color: colors.textPrimary,
  },
  error: { fontSize: typeScale.caption, color: colors.expense, marginTop: space.xxs },
});
