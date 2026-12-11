/** Emoji shown for each default category, used across Home and Add-entry screens. */
export const CATEGORY_ICONS: Record<string, string> = {
  Food: '🍔',
  Travel: '🚗',
  Bills: '🧾',
  Shopping: '🛍️',
  Health: '🩺',
  Entertainment: '🎬',
  Salary: '💼',
  Business: '📈',
  Gift: '🎁',
  Other: '💳',
};

export function categoryIcon(name: string): string {
  return CATEGORY_ICONS[name] ?? '💳';
}
