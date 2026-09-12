'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type ColorMode = 'light' | 'dark' | 'system';

interface DarkModeContextType {
  mode: ColorMode;
  isDark: boolean;
  setMode: (m: ColorMode) => void;
  toggle: () => void;
}

const DarkModeContext = createContext<DarkModeContextType>({
  mode: 'system',
  isDark: false,
  setMode: () => {},
  toggle: () => {},
});

const STORAGE_KEY = 'fc_color_mode';

function isColorMode(value: string | null): value is ColorMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

function getStoredMode(): ColorMode {
  if (typeof window === 'undefined') {
    return 'system';
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isColorMode(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

function getResolvedIsDark(mode: ColorMode): boolean {
  if (mode === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return mode === 'dark';
}

function getInitialIsDark(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  return getResolvedIsDark(getStoredMode());
}

function applyDarkClass(isDark: boolean) {
  const html = document.documentElement;
  if (isDark) {
    html.classList.add('dark');
    html.style.colorScheme = 'dark';
  } else {
    html.classList.remove('dark');
    html.style.colorScheme = 'light';
  }
}

// Re-export from the server-safe module for backward compatibility.
export { getDarkModeScript as DarkModeInitScript } from './darkModeScript';

export function DarkModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ColorMode>(() => getStoredMode());
  const [isDark, setIsDark] = useState<boolean>(() => getInitialIsDark());

  const applyMode = useCallback((m: ColorMode, persist = true) => {
    const dark = getResolvedIsDark(m);
    applyDarkClass(dark);
    setIsDark(dark);
    if (persist) {
      try { window.localStorage.setItem(STORAGE_KEY, m); } catch {}
    }
  }, []);

  useEffect(() => {
    const dark = getResolvedIsDark(mode);
    applyDarkClass(dark);
    try { window.localStorage.setItem(STORAGE_KEY, mode); } catch {}

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    function onSystemChange() {
      const nextDark = getResolvedIsDark('system');
      applyDarkClass(nextDark);
      setIsDark(nextDark);
    }

    if (mode === 'system') {
      mq.addEventListener('change', onSystemChange);
      return () => mq.removeEventListener('change', onSystemChange);
    }

    return undefined;
  }, [mode]);

  function setMode(m: ColorMode) {
    setModeState(m);
    applyMode(m);
  }

  function toggle() {
    const next: ColorMode = isDark ? 'light' : 'dark';
    setMode(next);
  }

  return (
    <DarkModeContext.Provider value={{ mode, isDark, setMode, toggle }}>
      {children}
    </DarkModeContext.Provider>
  );
}

export function useDarkMode() {
  return useContext(DarkModeContext);
}
