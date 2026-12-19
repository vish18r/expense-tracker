import { Ionicons } from '@expo/vector-icons';
import { categoryStyle } from '../categoryStyle';
import { getPickedCategoryIcon } from '../categoryIconStore';

/** Category icon in the category's own colour. Uses the user's pick when there is one, else a suggestion from the name. */
export default function CategoryGlyph({ name, size = 20, color }: { name: string; size?: number; color?: string }) {
  const style = categoryStyle(name, getPickedCategoryIcon(name));
  return <Ionicons name={style.icon} size={size} color={color ?? style.color} accessible={false} />;
}
