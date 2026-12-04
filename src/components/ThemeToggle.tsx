import React, { useEffect, useState, useCallback } from 'react';
import { Sun, Moon } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'rss_core_theme_mode_v1';

export function getInitialThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function applyThemeToDocument(mode: ThemeMode, animate = false) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-transitioning');
    window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
    }, 420);
  }
  if (mode === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

export function useThemeMode() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialThemeMode());

  useEffect(() => {
    applyThemeToDocument(theme, false);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      applyThemeToDocument(next, true);
      return next;
    });
  }, []);

  return { theme, setTheme, toggleTheme };
}

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  compact?: boolean;
  className?: string;
}

/**
 * Smooth animated Light/Dark pill switch compatible across Web, Mobile, and Electron Desktop.
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  theme,
  onToggle,
  compact = false,
  className = '',
}) => {
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={onToggle}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
      title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
      className={`group relative inline-flex items-center rounded-full border p-0.5 transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 shrink-0 select-none ${
        compact ? 'w-12 h-6.5' : 'w-14 h-7'
      } ${
        isDark
          ? 'bg-slate-800 border-slate-700 hover:border-emerald-500/60 shadow-inner'
          : 'bg-amber-50 border-amber-200 hover:border-emerald-400 shadow-inner'
      } ${className}`}
    >
      {/* Background Celestial Accents */}
      <span
        className={`absolute left-1.5 flex items-center justify-center transition-all duration-300 ${
          isDark ? 'opacity-40 scale-75' : 'opacity-0 scale-50'
        }`}
      >
        <Sun className="w-3 h-3 text-amber-400" />
      </span>
      <span
        className={`absolute right-1.5 flex items-center justify-center transition-all duration-300 ${
          isDark ? 'opacity-0 scale-50' : 'opacity-40 scale-75'
        }`}
      >
        <Moon className="w-3 h-3 text-slate-500" />
      </span>

      {/* Animated Sliding Thumb with Morphing Icon */}
      <span
        className={`relative z-10 flex items-center justify-center rounded-full shadow-md transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          compact ? 'w-5 h-5' : 'w-5.5 h-5.5'
        } ${
          isDark
            ? `${compact ? 'translate-x-5.5' : 'translate-x-7'} bg-slate-950 text-emerald-400 ring-1 ring-emerald-500/40 rotate-[360deg]`
            : 'translate-x-0 bg-white text-amber-500 ring-1 ring-amber-300/60 rotate-0'
        }`}
      >
        <Sun
          className={`w-3.5 h-3.5 absolute transition-all duration-300 ${
            isDark ? 'opacity-0 scale-0 -rotate-90' : 'opacity-100 scale-100 rotate-0'
          }`}
        />
        <Moon
          className={`w-3.5 h-3.5 absolute transition-all duration-300 ${
            isDark ? 'opacity-100 scale-100 rotate-0' : 'opacity-0 scale-0 rotate-90'
          }`}
        />
      </span>
    </button>
  );
};
