import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "jev-theme";

/** Light is the default regardless of OS. URL ?theme= / #...&theme= overrides (used by clip mode). */
export function initialTheme(): Theme {
  const m = /[?#&]theme=(light|dark)/.exec(location.search + location.hash);
  if (m) return m[1] as Theme;
  try {
    const v = localStorage.getItem(KEY);
    if (v === "dark" || v === "light") return v;
  } catch {}
  return "light";
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#17140F" : "#F4F0E6");
}

const listeners = new Set<(t: Theme) => void>();
let current: Theme | null = null;

export function useTheme() {
  const [t, setT] = useState<Theme>(() => (current ??= initialTheme()));
  useEffect(() => {
    listeners.add(setT);
    return () => void listeners.delete(setT);
  }, []);
  const set = (next: Theme) => {
    current = next;
    applyTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    listeners.forEach((l) => l(next));
  };
  return [t, set] as const;
}

export function nameplateVariant(): "a" | "b" {
  return /[?&]nameplate=b/.test(location.search) || /[#&]nameplate=b/.test(location.hash) ? "b" : "a";
}
