import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { colors } from '../theme/colors';
import { useFontFamily } from '../theme/FontContext';

type Props = TextInputProps & {
  label: string;
  helperText?: string;
  error?: string | null;
  rightElement?: React.ReactNode;
  leftIcon?: React.ReactNode;
};

export default function TextField({ label, helperText, error, rightElement, leftIcon, style, ...rest }: Props) {
  const mediumFont = useFontFamily('Poppins_500Medium');
  const regularFont = useFontFamily('Poppins_400Regular');

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { fontFamily: mediumFont }]}>{label}</Text>
        {helperText ? (
          <Text style={[styles.helper, { fontFamily: regularFont }]}> ({helperText})</Text>
        ) : null}
      </View>
      <View style={styles.inputRow}>
        {leftIcon ? <View style={styles.leftElement}>{leftIcon}</View> : null}
        <TextInput
          placeholderTextColor={colors.helperGrey}
          style={[
            styles.input,
            { fontFamily: regularFont },
            rightElement ? styles.inputWithRightElement : null,
            leftIcon ? styles.inputWithLeftElement : null,
            style,
          ]}
          {...rest}
        />
        {rightElement ? <View style={styles.rightElement}>{rightElement}</View> : null}
      </View>
      {error ? <Text style={[styles.error, { fontFamily: regularFont }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 14 },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 6 },
  label: { fontSize: 14, color: colors.charcoal },
  helper: { fontSize: 11, color: colors.helperGrey },
  inputRow: { position: 'relative', justifyContent: 'center' },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.charcoal,
  },
  inputWithRightElement: { paddingRight: 38 },
  inputWithLeftElement: { paddingLeft: 40 },
  rightElement: { position: 'absolute', right: 10 },
  leftElement: { position: 'absolute', left: 12, zIndex: 1 },
  error: { fontSize: 12, color: colors.red, marginTop: 4 },
});
