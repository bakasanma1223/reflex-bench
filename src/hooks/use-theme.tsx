import { useCallback, useEffect, useLayoutEffect, useState } from "react";

// Use layout effect on the client, no-op on the server (avoids SSR warning).
const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type ThemeId = "cyan" | "amber" | "magenta" | "emerald" | "violet" | "light";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  /** Accent swatch — pure CSS color for the picker preview (not a token). */
  swatch: string;
}

export const THEMES: ThemeOption[] = [
  { id: "cyan", label: "Cyan", swatch: "oklch(0.85 0.17 195)" },
  { id: "amber", label: "Amber", swatch: "oklch(0.83 0.15 82)" },
  { id: "magenta", label: "Magenta", swatch: "oklch(0.75 0.24 340)" },
  { id: "emerald", label: "Emerald", swatch: "oklch(0.78 0.17 155)" },
  { id: "violet", label: "Violet", swatch: "oklch(0.72 0.2 295)" },
  { id: "light", label: "Light", swatch: "oklch(0.99 0.003 260)" },
];

const STORAGE_KEY = "reflexbench:theme";
/** Remembered accent when the user is currently in Light mode. */
const DARK_MEMO_KEY = "reflexbench:theme:last-dark";
const DEFAULT_THEME: ThemeId = "cyan";
export const LIGHT_THEME: ThemeId = "light";

/** Every theme that is NOT the light one. Used to detect current mode. */
export const DARK_THEMES = THEMES.filter((t) => t.id !== LIGHT_THEME).map(
  (t) => t.id,
);

function isTheme(v: unknown): v is ThemeId {
  return typeof v === "string" && THEMES.some((t) => t.id === v);
}

function updateThemeColorMeta() {
  if (typeof document === "undefined") return;
  // Read the resolved --background token so the browser chrome
  // (mobile URL bar, PWA status bar) matches the active theme.
  const bg = getComputedStyle(document.documentElement)
    .getPropertyValue("--background")
    .trim();
  if (!bg) return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", bg);
}

function applyTheme(id: ThemeId) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  if (id === DEFAULT_THEME) {
    el.removeAttribute("data-theme");
  } else {
    el.setAttribute("data-theme", id);
  }
  updateThemeColorMeta();
}

// Guard against outside code (React hydration reconciliation, browser
// extensions, …) stripping our data-theme attribute after we set it.
// One observer per document, installed lazily on first setup.
let themeGuardInstalled = false;
function installThemeGuard() {
  if (themeGuardInstalled || typeof document === "undefined") return;
  themeGuardInstalled = true;
  const el = document.documentElement;
  const observer = new MutationObserver(() => {
    if (currentTheme === DEFAULT_THEME) {
      if (el.hasAttribute("data-theme")) el.removeAttribute("data-theme");
    } else if (el.getAttribute("data-theme") !== currentTheme) {
      el.setAttribute("data-theme", currentTheme);
      updateThemeColorMeta();
    }
  });
  observer.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
}

// Module-level pub/sub so every useTheme() call in the tree shares one
// source of truth. Multiple hook instances (header picker, toggle, …)
// stay in lockstep without needing a Provider.
const subscribers = new Set<(t: ThemeId) => void>();
let currentTheme: ThemeId = DEFAULT_THEME;
let hydrated = false;

function hydrateOnce() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isTheme(stored)) {
      currentTheme = stored;
      applyTheme(stored);
      if (stored !== LIGHT_THEME) {
        window.localStorage.setItem(DARK_MEMO_KEY, stored);
      }
    }
  } catch {
    /* ignore */
  }
}

function broadcast(id: ThemeId) {
  currentTheme = id;
  subscribers.forEach((cb) => cb(id));
}

function writeTheme(id: ThemeId) {
  applyTheme(id);
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
    if (id !== LIGHT_THEME) {
      window.localStorage.setItem(DARK_MEMO_KEY, id);
    }
  } catch {
    /* ignore */
  }
  broadcast(id);
}

/**
 * Read + persist the active theme. Shares state across every hook
 * instance via a module-level store, and stays in sync with other tabs
 * via the `storage` event. `toggleMode` flips between Light and the
 * last-used dark accent so the color choice survives dark→light→dark.
 */
export function useTheme() {
  hydrateOnce();
  const [theme, setThemeState] = useState<ThemeId>(currentTheme);

  // Re-apply data-theme on every commit and install a MutationObserver
  // guard, because React 19's hydration reconciliation on <html> can
  // strip the attribute the pre-hydration script set (observed with the
  // light theme in particular).
  useIsoLayoutEffect(() => {
    applyTheme(theme);
    installThemeGuard();
  }, [theme]);

  useEffect(() => {
    // Catch up if hydration ran on a different call.
    if (currentTheme !== theme) setThemeState(currentTheme);
    subscribers.add(setThemeState);
    // Ensure the mobile browser chrome color reflects the current
    // theme on first mount (stylesheet is guaranteed loaded here).
    updateThemeColorMeta();

    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      if (e.newValue == null) {
        applyTheme(DEFAULT_THEME);
        broadcast(DEFAULT_THEME);
        return;
      }
      if (isTheme(e.newValue)) {
        applyTheme(e.newValue);
        broadcast(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      subscribers.delete(setThemeState);
      window.removeEventListener("storage", onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setTheme = useCallback((id: ThemeId) => {
    writeTheme(id);
  }, []);

  const mode: "light" | "dark" = theme === LIGHT_THEME ? "light" : "dark";

  const toggleMode = useCallback(() => {
    if (mode === "light") {
      // Return to the user's last dark accent (fallback to default).
      let last: ThemeId = DEFAULT_THEME;
      try {
        const stored = window.localStorage.getItem(DARK_MEMO_KEY);
        if (isTheme(stored) && stored !== LIGHT_THEME) last = stored;
      } catch {
        /* ignore */
      }
      setTheme(last);
    } else {
      // Remember the currently-active dark accent BEFORE switching to
      // light so the return trip lands back on it (the setTheme memo
      // only records dark choices made through the picker; a user who
      // has never opened the picker still gets round-tripped correctly).
      try {
        window.localStorage.setItem(DARK_MEMO_KEY, theme);
      } catch {
        /* ignore */
      }
      setTheme(LIGHT_THEME);
    }
  }, [mode, setTheme, theme]);

  return { theme, setTheme, themes: THEMES, mode, toggleMode };
}
