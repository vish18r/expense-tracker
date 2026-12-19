import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '../themeMode';
import { useHighlightFade } from './useMotion';

/** Overlay that flashes a row's background when it was just added, then fades out. */
export default function FreshHighlight({ active }: { active: boolean }) {
  const colors = useTheme();
  const style = useHighlightFade(active);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.primaryPale, borderRadius: 12 }, style]} />;
}
