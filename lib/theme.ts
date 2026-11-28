/* Theme preference, shared by the pre-paint script (app/layout.tsx) and the switcher (components/ThemeToggle.tsx). */

export const THEME_KEY = "codesense-theme";

/** Runs in <head> before first paint: applies the stored choice, or the system setting, so there's no flash. */
export const THEME_BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(p!=="light"&&p!=="dark")p="system";var d=p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.dataset.theme=d?"dark":"light";e.dataset.themePref=p;}catch(_){}})();`;
