export type ThemePref = "system" | "light" | "dark";

// Keep in sync with the early script in index.html.
const THEME_KEY = "ox3f.theme";

export function loadThemePref(): ThemePref {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function saveThemePref(pref: ThemePref): void {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/** Without `data-theme`, src/index.css follows the OS. */
export function applyThemePref(pref: ThemePref): void {
  const root = document.documentElement;
  if (pref === "system") delete root.dataset.theme;
  else root.dataset.theme = pref;
}

/** Cycle: system, `firstStop`, the other theme, then system again. */
export function nextThemePref(
  pref: ThemePref,
  firstStop: "light" | "dark"
): ThemePref {
  if (pref === "system") return firstStop;
  if (pref !== firstStop) return "system";
  return firstStop === "light" ? "dark" : "light";
}
