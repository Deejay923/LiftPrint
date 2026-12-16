import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Card, Screen, T } from '@/components/ui';
import { runProbe } from '@/health/probe';
import { appVersionLabel, deviceLabel } from '@/lib/appInfo';
import { useTheme } from '@/theme';

/** Hidden: reached by long-pressing the version line on Profile. See health/probe.ts. */
export default function HealthProbe() {
  const { c } = useTheme();
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const run = async () => {
    setBusy(true);
    setCopied(false);
    try {
      setReport(await runProbe(`LiftPrint ${appVersionLabel()} · ${deviceLabel()}`));
    } catch (e) {
      setReport(`The probe failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Health Connect probe" />
      <Screen edges={['bottom']}>
        <T muted>
          Checks what your watch and apps have put in Health Connect over the last 7 days. It asks for extra read access. The
          report lists record counts, app names and record shapes, not your readings. Nothing is saved or sent.
        </T>
        <Button title="Run probe" loading={busy} onPress={run} testID="probe-run" />
        {report ? (
          <>
            <Button
              title={copied ? 'Copied' : 'Copy report'}
              variant="secondary"
              testID="probe-copy"
              onPress={() => void Clipboard.setStringAsync(report).then(() => setCopied(true))}
            />
            <Card>
              <T variant="caption">{report}</T>
            </Card>
          </>
        ) : null}
      </Screen>
    </SafeAreaView>
  );
}
