import { Image, ImageStyle, StyleProp } from 'react-native';

type Props = { size?: number; style?: StyleProp<ImageStyle> };

/** The coin mark only. */
export function CoinMark({ size = 36, style }: Props) {
  return (
    <Image
      source={require('../../assets/coin-mark.png')}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityLabel="Expense Tracker logo"
    />
  );
}

// The full logo is 1492 x 812.
const FULL_RATIO = 1492 / 812;

/** Coin + name. TODO: replace assets/logo-horizontal.png with the final logo when it is delivered. */
export function LogoHorizontal({ height = 64, style }: { height?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={require('../../assets/logo-horizontal.png')}
      style={[{ height, width: height * FULL_RATIO }, style]}
      resizeMode="contain"
      accessibilityLabel="Expense Tracker"
    />
  );
}
