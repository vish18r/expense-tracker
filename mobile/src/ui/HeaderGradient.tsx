import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme/colors';

/** Blue-to-white fade behind a screen header. Put it first inside the screen's root view. */
export default function HeaderGradient({ height = 260 }: { height?: number }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.headerGradientTop, colors.headerGradientBottom]}
      style={[styles.fill, { height }]}
    />
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0 },
});
