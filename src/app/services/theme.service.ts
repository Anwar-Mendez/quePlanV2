export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'queplan-theme';
const DARK_CLASS = 'ion-palette-dark';

/** Tema guardado; por defecto claro (no sigue al sistema). */
export function getInitialTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle(DARK_CLASS, theme === 'dark');
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Sin almacenamiento: el tema se aplica pero no persiste.
  }
}
