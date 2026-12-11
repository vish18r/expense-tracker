const PALETTE = ['#E8F0FE', '#FDECEA', '#E6F6EC', '#FFF4E0', '#F1E9FD', '#E3F5F7', '#FDE8F1'];

/** Stable soft background color per category name. */
export function categoryColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
