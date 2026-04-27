import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface SettingsState {
  temperatureUnit: "F" | "C";
  distanceUnit: "mi" | "km";
  weatherAlerts: boolean;
  safetyAlerts: boolean;
  proximityGuides: boolean;
  locationAccess: "while_using" | "always";
  language: string;
}

interface SettingsContextType extends SettingsState {
  setTemperatureUnit: (unit: "F" | "C") => void;
  setDistanceUnit: (unit: "mi" | "km") => void;
  setWeatherAlerts: (enabled: boolean) => void;
  setSafetyAlerts: (enabled: boolean) => void;
  setProximityGuides: (enabled: boolean) => void;
  setLocationAccess: (access: "while_using" | "always") => void;
  setLanguage: (lang: string) => void;
}

const SETTINGS_KEY = "@aina_settings";

const defaults: SettingsState = {
  temperatureUnit: "F",
  distanceUnit: "mi",
  weatherAlerts: true,
  safetyAlerts: true,
  proximityGuides: true,
  locationAccess: "while_using",
  language: "en",
};

const SettingsContext = createContext<SettingsContextType>({
  ...defaults,
  setTemperatureUnit: () => {},
  setDistanceUnit: () => {},
  setWeatherAlerts: () => {},
  setSafetyAlerts: () => {},
  setProximityGuides: () => {},
  setLocationAccess: () => {},
  setLanguage: () => {},
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SettingsState>(defaults);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY).then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed.units) {
            parsed.temperatureUnit = parsed.units === "metric" ? "C" : "F";
            parsed.distanceUnit = parsed.units === "metric" ? "km" : "mi";
            delete parsed.units;
          }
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
    setTemperatureUnit: (temperatureUnit) => update({ temperatureUnit }),
    setDistanceUnit: (distanceUnit) => update({ distanceUnit }),
    setWeatherAlerts: (weatherAlerts) => update({ weatherAlerts }),
    setSafetyAlerts: (safetyAlerts) => update({ safetyAlerts }),
    setProximityGuides: (proximityGuides) => update({ proximityGuides }),
    setLocationAccess: (locationAccess) => update({ locationAccess }),
    setLanguage: (language) => update({ language }),
  };

  return React.createElement(SettingsContext.Provider, { value }, children);
}

export function useSettings() {
  return useContext(SettingsContext);
}
