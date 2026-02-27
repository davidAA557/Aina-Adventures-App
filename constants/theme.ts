import React, { createContext, useContext, useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Colors from "./colors";

type ThemeMode = "light" | "dark";

interface ThemeContextType {
  mode: ThemeMode;
  isDark: boolean;
  toggleTheme: () => void;
  colors: typeof Colors.light;
}

const ThemeContext = createContext<ThemeContextType>({
  mode: "light",
  isDark: false,
  toggleTheme: () => {},
  colors: Colors.light,
});

const THEME_KEY = "aina_theme_mode";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>("light");

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY).then((saved) => {
      if (saved === "dark" || saved === "light") {
        setMode(saved);
      }
    });
  }, []);

  const toggleTheme = () => {
    const next = mode === "light" ? "dark" : "light";
    setMode(next);
    AsyncStorage.setItem(THEME_KEY, next);
  };

  const isDark = mode === "dark";
  const colors = isDark ? Colors.dark : Colors.light;

  return React.createElement(
    ThemeContext.Provider,
    { value: { mode, isDark, toggleTheme, colors } },
    children
  );
}

export function useTheme() {
  return useContext(ThemeContext).colors;
}

export function useThemeMode() {
  const ctx = useContext(ThemeContext);
  return { mode: ctx.mode, isDark: ctx.isDark, toggleTheme: ctx.toggleTheme };
}
