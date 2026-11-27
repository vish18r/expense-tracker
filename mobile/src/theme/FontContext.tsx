import { createContext, useContext } from 'react';

/** True once Poppins has loaded; components fall back to the system font while false. */
export const FontLoadedContext = createContext(false);

export function useFontsLoaded(): boolean {
  return useContext(FontLoadedContext);
}

/** Returns the given Poppins family name if fonts are loaded, otherwise undefined (system font). */
export function useFontFamily(poppinsFamily: string): string | undefined {
  const loaded = useFontsLoaded();
  return loaded ? poppinsFamily : undefined;
}
