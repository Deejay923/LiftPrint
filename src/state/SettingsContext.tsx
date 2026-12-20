import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Appearance } from 'react-native';

import { loadSettings, saveSettings, type Settings } from '@/db/settings';
import { colorSchemeOverride, setDarkStyle } from '@/theme';

interface SettingsContextValue {
  settings: Settings;
  update: (patch: Partial<Settings>) => Promise<void>;
  reload: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [settings, setSettings] = useState<Settings | null>(null);

  const reload = useCallback(async () => {
    setSettings(await loadSettings(db));
  }, [db]);

  useEffect(() => {
    let alive = true;
    loadSettings(db).then((s) => {
      if (alive) setSettings(s);
    });
    return () => {
      alive = false;
    };
  }, [db]);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
      await saveSettings(db, patch);
    },
    [db],
  );

  const appearance = settings?.appearance ?? 'system';
  useEffect(() => {
    Appearance.setColorScheme(colorSchemeOverride(appearance));
  }, [appearance]);

  const darkStyle = settings?.darkStyle ?? 'black';
  useLayoutEffect(() => {
    setDarkStyle(darkStyle);
  }, [darkStyle]);

  if (!settings) return null; // DB reads take a few ms; the splash screen covers this.

  return (
    <SettingsContext.Provider value={{ settings, update, reload }}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
