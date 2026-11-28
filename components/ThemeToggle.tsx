"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { THEME_KEY } from "@/lib/theme";

/*
 * System / Light / Dark. The choice is stored per browser; "system" follows the OS setting live.
 * The inline script in app/layout.tsx applies it before first paint, so there's no flash.
 */

export type ThemePref = "system" | "light" | "dark";

const listeners = new Set<() => void>();
const readPref = (): ThemePref => {
  const p = document.documentElement.dataset.themePref;
  return p === "light" || p === "dark" ? p : "system";
};

function apply(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.themePref = pref;
  listeners.forEach((l) => l());
}

function setPref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {} // private mode or blocked storage: the choice lasts for this page only
  apply(pref);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onOs = () => readPref() === "system" && apply("system");
  mq.addEventListener("change", onOs);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", onOs);
  };
}

const OPTIONS: { value: ThemePref; label: string; Icon: typeof Sun }[] = [
  { value: "system", label: "System theme", Icon: Monitor },
  { value: "light", label: "Light theme", Icon: Sun },
  { value: "dark", label: "Dark theme", Icon: Moon },
];

export function ThemeToggle() {
  const pref = useSyncExternalStore(subscribe, readPref, () => "system" as ThemePref);
  return (
    <div role="group" aria-label="Theme" className="inline-flex items-center rounded-full border border-line bg-surface p-0.5">
      {OPTIONS.map(({ value, label, Icon }) => {
        const on = pref === value;
        return (
          <button
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={on}
            title={label}
            onClick={() => setPref(value)}
            className={`inline-flex size-9 items-center justify-center rounded-full ${on ? "bg-signal-tint text-signal-deep" : "text-slate hover:text-ink"}`}
          >
            <Icon aria-hidden="true" size={16} strokeWidth={1.75} />
          </button>
        );
      })}
    </div>
  );
}
