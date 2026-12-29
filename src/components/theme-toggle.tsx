"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import {
  chooseTheme,
  currentTheme,
  subscribeTheme,
  type Theme,
} from "@/lib/theme";

export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(
    subscribeTheme,
    currentTheme,
    () => "light",
  );
  const next = theme === "dark" ? "light" : "dark";
  // CSS picks the icon, so it is right before React loads.
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => chooseTheme(next)}
    >
      <Moon size={19} aria-hidden="true" />
      <Sun size={19} aria-hidden="true" />
    </button>
  );
}
