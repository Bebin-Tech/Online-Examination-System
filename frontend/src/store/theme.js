import { create } from 'zustand';

export const themeKey = 'commerce.theme.v1';
export function readTheme() {
  try {
    const value = localStorage.getItem(themeKey);
    return ['light', 'dark', 'system'].includes(value) ? value : 'system';
  } catch {
    return 'system';
  }
}
export function systemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export const useTheme = create((set) => ({
  preference: readTheme(),
  resolved: 'light',
  setPreference: (preference) => {
    if (!['light', 'dark', 'system'].includes(preference)) return;
    try {
      localStorage.setItem(themeKey, preference);
    } catch {
      /* Memory-only preference is supported. */
    }
    set({ preference });
  },
  setResolved: (resolved) => set({ resolved }),
}));
