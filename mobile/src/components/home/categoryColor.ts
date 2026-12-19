import { categoryStyle } from '../../categoryStyle';

/** Category fill colour. Kept for callers; the rules live in categoryStyle.ts. */
export function categoryColor(name: string): string {
  return categoryStyle(name).color;
}
