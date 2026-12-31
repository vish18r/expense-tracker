import { StyleSheet, View } from 'react-native';
import { useTheme } from '../themeMode';

/**
 * Subtle ambient glow behind a screen. Two large soft discs tinted from the palette accent at low alpha.
 * Pure views (no blur, no gradient layers) so it costs one draw per disc. Absolutely positioned, never intercepts touches.
 */
export default function AmbientBackground() {
  const colors = useTheme();
  const alpha = colors.isDark ? 0.14 : 0.35;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.glow, styles.top, { backgroundColor: colors.primaryPale, opacity: alpha }]} />
      <View style={[styles.glow, styles.bottom, { backgroundColor: colors.primaryPale, opacity: alpha * 0.6 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', width: 320, height: 320, borderRadius: 160 },
  top: { top: -160, right: -140 },
  bottom: { bottom: -180, left: -160 },
});
