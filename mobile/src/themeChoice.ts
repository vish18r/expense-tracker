// Pure rules for the light/dark choice. No React Native imports, so the tests can run in Node.
export type ThemeChoice = 'LIGHT' | 'DARK' | 'SYSTEM';

/** Dark when the user picked Dark, or picked System and the phone is dark. */
export function resolveDark(choice: ThemeChoice, systemScheme: 'light' | 'dark' | null | undefined): boolean {
  return choice === 'DARK' || (choice === 'SYSTEM' && systemScheme === 'dark');
}

/** The newer copy wins. Compares ISO timestamps; an unreadable timestamp never wins. */
export function remoteIsNewer(localIso: string, remoteIso: string): boolean {
  const local = Date.parse(localIso);
  const remote = Date.parse(remoteIso);
  if (Number.isNaN(remote)) return false;
  if (Number.isNaN(local)) return true;
  return remote > local;
}
