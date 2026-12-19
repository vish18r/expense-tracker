import { StyleSheet, View } from 'react-native';
import { colors } from '../theme/colors';
import { LogoHorizontal } from '../ui/Logo';
import FadeSlideIn from './FadeSlideIn';

/** White header band with the horizontal logo, shared by login / signup / verify / forgot. */
export default function AuthHeaderBand({ height = 72 }: { height?: number }) {
  return (
    <View style={styles.band}>
      <FadeSlideIn>
        {/* TODO: replace with the final logo when it is delivered. */}
        <LogoHorizontal height={height} />
      </FadeSlideIn>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    width: '100%',
    backgroundColor: colors.background,
    paddingTop: 28,
    paddingBottom: 20,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
});
