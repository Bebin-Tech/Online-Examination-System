import { useLayoutEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { Tooltip as TooltipPrimitive } from 'radix-ui';
import { systemTheme, useTheme } from '../../store/theme';

export function ThemeProvider({ children }) {
  const preference = useTheme((state) => state.preference);
  useLayoutEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = preference === 'system' ? systemTheme() : preference;
      document.documentElement.dataset.theme = resolved;
      useTheme.getState().setResolved(resolved);
    };
    apply();
    media?.addEventListener?.('change', apply);
    return () => media?.removeEventListener?.('change', apply);
  }, [preference]);
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.2, ease: 'easeOut' }}>
      <TooltipPrimitive.Provider delayDuration={350}>{children}</TooltipPrimitive.Provider>
    </MotionConfig>
  );
}
