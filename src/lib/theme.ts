export type Theme = "light" | "dark";
const key = "theme";
const darkQuery = "(prefers-color-scheme: dark)";
const changed = "themechange";

// Runs in <head> before the first paint, so a dark page never flashes white.
export const themeScript = `(function(){var t;try{t=localStorage.getItem("${key}")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("${darkQuery}").matches?"dark":"light";document.documentElement.dataset.theme=t})()`;

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(key);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}
function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new Event(changed));
}
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
export function chooseTheme(theme: Theme) {
  try {
    localStorage.setItem(key, theme);
  } catch {
    // Storage can be blocked; the choice still applies until the next load.
  }
  apply(theme);
}
// Follows the device until the visitor chooses, and keeps open tabs in step.
export function subscribeTheme(callback: () => void) {
  const media = window.matchMedia(darkQuery);
  const sync = () => apply(savedTheme() ?? (media.matches ? "dark" : "light"));
  const syncDevice = () => {
    if (!savedTheme()) sync();
  };
  const syncTabs = (event: StorageEvent) => {
    if (event.key === key || event.key === null) sync();
  };
  media.addEventListener("change", syncDevice);
  window.addEventListener("storage", syncTabs);
  window.addEventListener(changed, callback);
  return () => {
    media.removeEventListener("change", syncDevice);
    window.removeEventListener("storage", syncTabs);
    window.removeEventListener(changed, callback);
  };
}
