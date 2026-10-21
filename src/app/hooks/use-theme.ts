import { useSyncExternalStore } from 'react';
import { applyTheme, getInitialTheme, type Theme } from '../services/theme.service';

let current: Theme = getInitialTheme();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

function setTheme(theme: Theme) {
  current = theme;
  applyTheme(theme);
  listeners.forEach((listener) => listener());
}

/** Estado de tema compartido por toda la app. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot);
  return {
    theme,
    isDark: theme === 'dark',
    toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
  };
}
