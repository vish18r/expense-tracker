/** Case/whitespace-insensitive key under which a payee's raw name is stored and looked up. */
export function normalizePayeeKey(raw: string): string {
  return raw.trim().toLowerCase();
}

/** The name to show for a payee: the user's rename if there is one, otherwise the raw text. */
export function displayNameFor(raw: string, names: Readonly<Record<string, string>>): string {
  const key = normalizePayeeKey(raw);
  if (!key) return raw;
  return names[key] ?? raw;
}
