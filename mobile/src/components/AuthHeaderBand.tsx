import { StyleSheet, View } from 'react-native';
import { LogoHorizontal } from '../ui/Logo';
import { space } from '../ui/designTokens';
import FadeSlideIn from './FadeSlideIn';
import { useStyles } from '../themeMode';
import type { Palette } from '../theme';

/** White header band with the horizontal logo, shared by login / signup / verify / forgot. */
export default function AuthHeaderBand({ height = 72 }: { height?: number }) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.band}>
      <FadeSlideIn>
        <LogoHorizontal height={height} />
      </FadeSlideIn>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  band: {
    width: '100%',
    backgroundColor: colors.background,
    paddingTop: space.lg,
    paddingBottom: space.md,
    alignItems: 'center',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
});
