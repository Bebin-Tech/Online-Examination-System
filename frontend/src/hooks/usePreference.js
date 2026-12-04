import { useEffect, useState } from 'react';

export function usePreference(key, fallback, validate = () => true) {
  const [value, setValue] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`commerce.ui.${key}`));
      return saved !== null && validate(saved) ? saved : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`commerce.ui.${key}`, JSON.stringify(value));
    } catch {
      /* Storage may be disabled. */
    }
  }, [key, value]);
  return [value, setValue];
}
