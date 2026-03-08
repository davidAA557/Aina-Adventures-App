import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface SettingsState {
  units: "imperial" | "metric";
  weatherAlerts: boolean;
  safetyAlerts: boolean;
  proximityGuides: boolean;
  locationAccess: "while_using" | "always";
}

interface SettingsContextType extends SettingsState {
  setUnits: (units: "imperial" | "metric") => void;
  setWeatherAlerts: (enabled: boolean) => void;
  setSafetyAlerts: (enabled: boolean) => void;
  setProximityGuides: (enabled: boolean) => void;
  setLocationAccess: (access: "while_using" | "always") => void;
}

const SETTINGS_KEY = "@aina_settings";

const defaults: SettingsState = {
  units: "imperial",
  weatherAlerts: true,
  safetyAlerts: true,
  proximityGuides: false,
  locationAccess: "while_using",
};

const SettingsContext = createContext<SettingsContextType>({
  ...defaults,
  setUnits: () => {},
  setWeatherAlerts: () => {},
  setSafetyAlerts: () => {},
  setProximityGuides: () => {},
  setLocationAccess: () => {},
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SettingsState>(defaults);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY).then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          setSettings((prev) => ({ ...prev, ...parsed }));
        } catch {}
      }
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => {});
  }, [settings, loaded]);

  const update = useCallback((partial: Partial<SettingsState>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const value: SettingsContextType = {
    ...settings,
    setUnits: (units) => update({ units }),
    setWeatherAlerts: (weatherAlerts) => update({ weatherAlerts }),
    setSafetyAlerts: (safetyAlerts) => update({ safetyAlerts }),
    setProximityGuides: (proximityGuides) => update({ proximityGuides }),
    setLocationAccess: (locationAccess) => update({ locationAccess }),
  };

  return React.createElement(SettingsContext.Provider, { value }, children);
}

export function useSettings() {
  return useContext(SettingsContext);
}
