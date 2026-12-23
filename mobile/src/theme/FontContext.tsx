import { createContext, useContext } from 'react';

export const FontLoadedContext = createContext(false);
export function useFontsLoaded() {
  return useContext(FontLoadedContext);
}
