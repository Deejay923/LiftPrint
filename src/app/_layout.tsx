import * as Clipboard from 'expo-clipboard';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import { DialogHost } from '@/components/Dialog';
import { Button, Card, Screen, T } from '@/components/ui';
import { clearCachedBackups } from '@/db/backupFile';
import { sweepPhotoFiles } from '@/db/photoSweep';
import { migrateDb } from '@/db/schema';
import { HealthProvider } from '@/health/HealthContext';
import { appVersionLabel, deviceLabel } from '@/lib/appInfo';
import { installErrorHandlers, logError } from '@/lib/errorLog';
import { useWorkoutNotificationTaps } from '@/hooks/useWorkoutNotificationTaps';
import { ActiveWorkoutProvider } from '@/state/ActiveWorkoutContext';
import { MovementsProvider } from '@/state/MovementsContext';
import { SettingsProvider } from '@/state/SettingsContext';
import { UndoProvider } from '@/state/UndoContext';
import { fontFamily, space, useTheme } from '@/theme';

export const DB_NAME = 'fitness.db';

installErrorHandlers();

/** Deep links (e.g. tapping the workout notification) open on top of the tabs, so back works. */
export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const { dark, c } = useTheme();
  // Root view colour shows during transitions and keyboard resizes; keep it
  // matching the theme so dark mode stays true black with no grey flashes.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg);
  }, [c.bg]);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SQLiteProvider databaseName={DB_NAME} onInit={migrateDb}>
          <SettingsProvider>
            <MovementsProvider>
              <HealthProvider>
                <ActiveWorkoutProvider>
                  <UndoProvider>
                    <StatusBar style={dark ? 'light' : 'dark'} />
                    <Stack
                      screenOptions={{
                        headerStyle: { backgroundColor: c.bg },
                        headerTintColor: c.text,
                        headerTitleStyle: { fontFamily, fontWeight: '600' },
                        headerShadowVisible: false,
                        contentStyle: { backgroundColor: c.bg },
                      }}
                    >
                      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                      <Stack.Screen name="e2e" options={{ headerShown: false }} />
                      <Stack.Screen name="import" options={{ headerShown: false }} />
                      <Stack.Screen name="routine/share" options={{ headerShown: false }} />
                      <Stack.Screen name="profile" options={{ headerShown: false }} />
                      <Stack.Screen name="health/[metric]" options={{ headerShown: false }} />
                      <Stack.Screen name="health-probe" options={{ headerShown: false }} />
                      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
                      <Stack.Screen name="workout/active" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
                      <Stack.Screen name="workout/[id]" options={{ headerShown: false }} />
                      <Stack.Screen name="workout/edit" options={{ headerShown: false }} />
                      <Stack.Screen name="workout/history" options={{ headerShown: false }} />
                      <Stack.Screen name="exercise/picker" options={{ headerShown: false, presentation: 'modal' }} />
                      <Stack.Screen name="exercise/library" options={{ headerShown: false }} />
                      <Stack.Screen name="exercise/[id]" options={{ headerShown: false }} />
                      <Stack.Screen name="routine/[id]" options={{ headerShown: false }} />
                      <Stack.Screen name="routine/programs" options={{ headerShown: false, presentation: 'modal' }} />
                      <Stack.Screen name="scheme/guide" options={{ headerShown: false, presentation: 'modal' }} />
                      <Stack.Screen name="scheme/[id]" options={{ headerShown: false }} />
                      <Stack.Screen name="food/add" options={{ headerShown: false, presentation: 'modal' }} />
                      <Stack.Screen name="food/detail" options={{ headerShown: false, presentation: 'modal' }} />
                      <Stack.Screen name="food/custom" options={{ headerShown: false, presentation: 'modal' }} />
                      <Stack.Screen name="food/quick-add" options={{ headerShown: false, presentation: 'modal' }} />
                      <Stack.Screen name="food/my-foods" options={{ headerShown: false }} />
                      <Stack.Screen name="food/meals" options={{ headerShown: false }} />
                      <Stack.Screen name="food/meal/[id]" options={{ headerShown: false }} />
                      <Stack.Screen name="food/restaurant/[slug]" options={{ headerShown: false }} />
                      <Stack.Screen name="weight/index" options={{ headerShown: false }} />
                      <Stack.Screen name="photos/index" options={{ headerShown: false }} />
                      <Stack.Screen name="photos/[id]" options={{ headerShown: false }} />
                      <Stack.Screen name="photos/compare" options={{ headerShown: false }} />
                    </Stack>
                    <DialogHost />
                    <NotificationTaps />
                    <PhotoSweep />
                  </UndoProvider>
                </ActiveWorkoutProvider>
              </HealthProvider>
            </MovementsProvider>
          </SettingsProvider>
        </SQLiteProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Lives inside ActiveWorkoutProvider so it can tell whether there's a workout to open. */
function NotificationTaps() {
  useWorkoutNotificationTaps();
  return null;
}

/** Once per launch: removes cached backups and photo files no row points at (stage 7c, G6). */
function PhotoSweep() {
  const db = useSQLiteContext();
  useEffect(() => {
    clearCachedBackups();
    void sweepPhotoFiles(db).catch((e: unknown) => {
      logError('photo cleanup', e);
      // Best effort: a leftover file costs a little space and is tried again next launch.
    });
  }, [db]);
  return null;
}

/** Shown instead of a blank screen if anything below the root throws. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => logError('crash screen', error), [error]);
  const details = `${error.name}: ${error.message}\n\nLiftPrint ${appVersionLabel()}\n${deviceLabel()}\n\n${error.stack ?? ''}`;
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Screen edges={['top', 'bottom']}>
        <T variant="heading">Something went wrong</T>
        <T muted>
          Your data is safe on the device. Try again, and if it keeps happening, copy the details
          below so the bug can be fixed.
        </T>
        <Card>
          <T variant="caption" muted numberOfLines={12}>
            {details}
          </T>
        </Card>
        <View style={{ gap: space.sm }}>
          <Button title="Try again" large onPress={retry} />
          <Button
            title="Copy details"
            variant="secondary"
            large
            onPress={() => Clipboard.setStringAsync(details)}
          />
        </View>
      </Screen>
    </SafeAreaProvider>
  );
}
