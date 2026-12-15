import { Ionicons } from '@expo/vector-icons';
import { categoryGlyphName } from '../categoryIcons';
import { getPickedCategoryIcon } from '../categoryIconStore';
import { colors } from '../theme/colors';

/** Monochrome category icon, blue by default. Uses the user's pick when there is one, else a suggestion from the name. */
export default function CategoryGlyph({ name, size = 20, color = colors.primary }: { name: string; size?: number; color?: string }) {
  return <Ionicons name={categoryGlyphName(name, getPickedCategoryIcon(name))} size={size} color={color} accessible={false} />;
}
