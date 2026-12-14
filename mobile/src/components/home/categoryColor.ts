import { colors } from '../../theme/colors';

/** All category circles use the same soft blue tint (one-color theme). */
export function categoryColor(_name: string): string {
  return colors.tint;
}
