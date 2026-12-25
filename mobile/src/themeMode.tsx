import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { isLoggedIn } from './api/client';
import { getAppearance, putAppearance, type ThemeChoice } from './api/appearance';
import { COLOR_THEMES, isColorThemeId, lightPalette, paletteFor, darkPalette, type ColorThemeId, type Palette } from './theme';
import { remoteIsNewer, resolveDark } from './themeChoice';

export type { ThemeChoice } from './api/appearance';
export type { Palette, ColorThemeId } from './theme';

const STORE_KEY = 'theme_choice_v1';
const COLOR_KEY = 'color_theme_v1';
type Saved = { choice: ThemeChoice; updatedAt: string };
const EPOCH: Saved = { choice: 'SYSTEM', updatedAt: new Date(0).toISOString() };

type Ctx = {
  choice: ThemeChoice;
  resolvedDark: boolean;
  palette: Palette;
  ready: boolean;
  setChoice: (c: ThemeChoice) => void;
  colorTheme: ColorThemeId;
  setColorTheme: (id: ColorThemeId) => void;
};
const ThemeCtx = createContext<Ctx>({
  choice: 'SYSTEM', resolvedDark: false, palette: lightPalette, ready: true, setChoice: () => {},
  colorTheme: 'original', setColorTheme: () => {},
});

/**
 * Holds the light/dark choice. The saved value is read from the phone before the first frame (ready), so dark
 * mode never flashes white. The choice is also saved on the server, and restored after a reinstall once signed in.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [saved, setSaved] = useState<Saved>(EPOCH);
  const [colorTheme, setColorThemeState] = useState<ColorThemeId>('original');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([SecureStore.getItemAsync(STORE_KEY), SecureStore.getItemAsync(COLOR_KEY)])
      .then(([raw, color]) => {
        if (raw) setSaved(JSON.parse(raw) as Saved);
        if (isColorThemeId(color)) setColorThemeState(color);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  // Once the local value is read, adopt the server copy if it is newer (fresh install, or changed on another phone).
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    (async () => {
      try {
        if (!(await isLoggedIn())) return;
        const remote = await getAppearance();
        if (!alive || !remoteIsNewer(saved.updatedAt, remote.updatedAt)) return;
        const next: Saved = { choice: remote.themeMode, updatedAt: remote.updatedAt };
        setSaved(next);
        SecureStore.setItemAsync(STORE_KEY, JSON.stringify(next)).catch(() => {});
      } catch {
        // Offline or signed out: keep the local choice.
      }
    })();
    return () => {
      alive = false;
    };
    // Runs once, after the local value is read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const setChoice = useCallback((c: ThemeChoice) => {
    const next: Saved = { choice: c, updatedAt: new Date().toISOString() };
    setSaved(next);
    SecureStore.setItemAsync(STORE_KEY, JSON.stringify(next)).catch(() => {});
    putAppearance(c, next.updatedAt).catch(() => {});
  }, []);

  const setColorTheme = useCallback((id: ColorThemeId) => {
    setColorThemeState(id);
    SecureStore.setItemAsync(COLOR_KEY, id).catch(() => {});
  }, []);

  const resolvedDark = resolveDark(saved.choice, system);
  const palette = useMemo(() => paletteFor(colorTheme, resolvedDark), [colorTheme, resolvedDark]);
  const value = useMemo(
    () => ({ choice: saved.choice, resolvedDark, palette, ready, setChoice, colorTheme, setColorTheme }),
    [saved.choice, resolvedDark, palette, ready, setChoice, colorTheme, setColorTheme],
  );
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

/** The colours for the current mode. Use this in every screen and component. */
export function useTheme(): Palette {
  return useContext(ThemeCtx).palette;
}

/** The saved light/dark choice, the colour theme, whether the app is dark right now, and their setters. */
export function useThemeMode() {
  const { choice, resolvedDark, ready, setChoice, colorTheme, setColorTheme } = useContext(ThemeCtx);
  return { choice, resolvedDark, ready, setChoice, colorTheme, setColorTheme };
}

/** Builds styles from the current palette. Pass a module-level function so the result is memoised. */
export function useStyles<T>(make: (p: Palette) => T): T {
  const p = useTheme();
  return useMemo(() => make(p), [p, make]);
}

export function PreviewTheme({children,dark}:{children:ReactNode;dark:boolean}){
  return <ThemeCtx.Provider value={{choice:'SYSTEM',resolvedDark:dark,ready:true,
    palette:dark?darkPalette:lightPalette,setChoice:()=>{},colorTheme:'original',setColorTheme:()=>{}}}>{children}</ThemeCtx.Provider>;
}
