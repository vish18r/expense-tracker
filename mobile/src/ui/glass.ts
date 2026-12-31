import { glass } from './designTokens';

/** Shadow props for a floating glass surface. Dark palettes get no shadow and rely on the border. */
export function glassShadow(isDark: boolean, shadowColor: string) {
  if (isDark) return {};
  return {
    shadowColor,
    shadowOpacity: glass.shadowOpacity,
    shadowRadius: glass.shadowRadius,
    shadowOffset: { width: 0, height: glass.shadowOffsetY },
    elevation: 2,
  };
}
