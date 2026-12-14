import { Ionicons } from '@expo/vector-icons';
import { categoryGlyphName } from '../categoryIcons';
import { colors } from '../theme/colors';

/** Monochrome category icon, blue by default. */
export default function CategoryGlyph({ name, size = 20, color = colors.primary }: { name: string; size?: number; color?: string }) {
  return <Ionicons name={categoryGlyphName(name)} size={size} color={color} accessible={false} />;
}
