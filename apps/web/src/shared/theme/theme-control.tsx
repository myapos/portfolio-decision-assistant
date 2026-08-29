import { useEffect, useState } from 'react';

type Theme = 'system' | 'light' | 'dark';

const storageKey = 'portfolio-theme';

export function ThemeControl() {
  const [theme, setTheme] = useState<Theme>(() => readTheme());

  useEffect(() => {
    document.documentElement.toggleAttribute('data-theme', theme !== 'system');
    if (theme === 'system') {
      document.documentElement.removeAttribute('data-theme');
      localStorage.removeItem(storageKey);
    } else {
      document.documentElement.dataset.theme = theme;
      localStorage.setItem(storageKey, theme);
    }
  }, [theme]);

  return (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      <span className="sr-only sm:not-sr-only">Theme</span>
      <select
        aria-label="Color theme"
        className="rounded-lg border border-border bg-background px-3 py-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-focus"
        onChange={(event) => setTheme(event.target.value as Theme)}
        value={theme}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}

function readTheme(): Theme {
  if (typeof localStorage === 'undefined') return 'system';
  const stored = localStorage.getItem(storageKey);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}
