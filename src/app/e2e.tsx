import { router, useLocalSearchParams } from 'expo-router';
import { openDatabaseAsync, useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';

import { Screen, T } from '@/components/ui';
import { FAKE_TYPES, setFakeHealth } from '@/health/fakeHealth';
import { useHealthOnFocus } from '@/health/HealthContext';
import { syncHealthType } from '@/health/syncHealth';
import { exportBackup, importBackup } from '@/db/backup';
import { migrateDb } from '@/db/schema';
import { saveSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { isEmulator } from '@/lib/emulator';
import { useActiveWorkout } from '@/state/ActiveWorkoutContext';
import { exerciseEvents, photoEvents, weightEvents } from '@/state/events';
import { useSettings } from '@/state/SettingsContext';
import { buildDemoDb } from '@/test/demoData';
import { buildSeedDb } from '@/test/seedData';

const BUILDERS: Record<string, (db: Db) => Promise<void>> = {
  demo: buildDemoDb,
  seed: buildSeedDb,
  onboarded: async (db) => {
    await migrateDb(db);
    // What quick-start leaves: onboarded, lb and ft/in, default goals.
    await saveSettings(db, { onboarded: true, unit: 'lb', heightUnit: 'in' });
  },
};

/** Overlapping deep-link runs (two e2e screens on the stack) load one after the other. */
let activeRun: Promise<void> = Promise.resolve();

/**
 * Test-only: fitnessapp://e2e?state=onboarded|seed|demo loads a known state so Maestro flows
 * skip onboarding and the file picker. It builds the state in a throwaway in-memory database and
 * imports it with the normal Replace, then opens Today. Emulators only: on a real phone it does
 * nothing and just opens Today.
 *
 * On failure it stays here and shows why, so the flow fails at its wait for Today instead of
 * carrying on with the old data.
 */
export default function E2eSeed() {
  const { state, health: fakeHealth } = useLocalSearchParams<{ state?: string; health?: string }>();
  const health = useHealthOnFocus();
  const db = useSQLiteContext();
  const { reload } = useSettings();
  const aw = useActiveWorkout();
  const ran = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (!isEmulator()) {
      router.replace('/');
      return;
    }
    const next = activeRun.then(async () => {
      if (state) {
        const build = BUILDERS[state];
        if (!build) throw new Error(`Unknown state "${state}". Use ${Object.keys(BUILDERS).join(', ')}.`);
        const mem = await openDatabaseAsync(':memory:', { useNewConnection: true });
        try {
          await build(mem);
          await importBackup(db, await exportBackup(mem), 'replace');
        } finally {
          await mem.closeAsync();
        }
      }
      // health=1 (with or without a state): answer the Health Connect reads from src/health/fakeHealth.ts and sync now.
      // The launch sync already did its full import from the real (empty) Health Connect, so a plain
      // syncNow would only re-read the last 7 days and miss the fake's November data: import the
      // fake's types in full here.
      if (fakeHealth === '1') {
        setFakeHealth(true);
        await health.syncNow();
        // A type that couldn't be read would leave the seed half done and fail a flow later on a
        // missing card: stop here, on the e2e-error text, instead.
        for (const type of FAKE_TYPES) {
          if ((await syncHealthType(db, type, true)) == null) throw new Error(`Fake Health sync failed for ${type}`);
        }
        weightEvents.emit();
      }
      // Same refresh as Profile → Import backup.
      await reload();
      await aw.reload();
      photoEvents.emit();
      exerciseEvents.emit();
      router.replace('/');
    });
    activeRun = next.then(
      () => undefined,
      () => undefined,
    );
    next.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [db, state, fakeHealth, reload, aw, health]);

  return (
    <Screen>
      {error ? (
        <T testID="e2e-error">Test data failed to load: {error}</T>
      ) : (
        <T muted>Loading test data…</T>
      )}
    </Screen>
  );
}
