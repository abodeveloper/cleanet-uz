import type { ThemeMode } from '@/stores/theme-store';

export function getSystemTheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  return mode === 'system' ? getSystemTheme() : mode;
}

export function applyTheme(mode: ThemeMode) {
  const resolved = resolveTheme(mode);
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(resolved);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      'content',
      resolved === 'dark' ? '#0a1211' : '#0c4a42',
    );
  }
}

export function initThemeFromStorage() {
  try {
    const raw = localStorage.getItem('smartwash-theme');
    if (!raw) {
      applyTheme('system');
      return;
    }
    const parsed = JSON.parse(raw) as { state?: { theme?: ThemeMode } };
    applyTheme(parsed.state?.theme ?? 'system');
  } catch {
    applyTheme('system');
  }
}
