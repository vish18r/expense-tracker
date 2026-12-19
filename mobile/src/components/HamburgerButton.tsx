import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { openSideMenu } from '../sideMenuStore';
import { colors } from '../theme/colors';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';

type Props = { style?: StyleProp<ViewStyle> };

/** 44 x 44 menu button that opens the global side drawer. */
export default function HamburgerButton({ style }: Props) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Open menu"
      onPress={() => {
        haptic.light();
        openSideMenu();
      }}
      style={[styles.btn, style]}
    >
      <Ionicons name="menu" size={24} color={colors.textPrimary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
});
