import { useRouter } from 'expo-router';
import { useState } from 'react';

import { GoalsEditor } from '@/components/GoalsEditor';
import { Button, Card, Screen, Segmented, T } from '@/components/ui';
import { useSettings } from '@/state/SettingsContext';

export default function Onboarding() {
  const router = useRouter();
  const { settings, update } = useSettings();
  const [step, setStep] = useState<'units' | 'goals'>('units');

  if (step === 'units') {
    return (
      <Screen>
        <T variant="display">Welcome</T>
        <T muted>Log workouts and meals in one place. Your data is kept on this phone, not on a LiftPrint server.</T>
        <Card>
          <T variant="title">Weight unit</T>
          <Segmented
            options={[
              { label: 'lb', value: 'lb' },
              { label: 'kg', value: 'kg' },
            ]}
            value={settings.unit}
            onChange={(unit) => update({ unit })}
          />
          <T variant="title">Height unit</T>
          <Segmented
            options={[
              { label: 'ft / in', value: 'in' },
              { label: 'cm', value: 'cm' },
            ]}
            value={settings.heightUnit}
            onChange={(heightUnit) => update({ heightUnit })}
          />
          <T variant="caption" muted>
            You can change these anytime in Profile.
          </T>
        </Card>
        <Button title="Next" large onPress={() => setStep('goals')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <T variant="heading">Set your goals</T>
      <T muted>Fill in your details for a suggestion, or type your own numbers.</T>
      <GoalsEditor
        settings={settings}
        submitLabel="Start"
        onSubmit={async (patch) => {
          await update({ ...patch, onboarded: true });
          router.replace('/');
        }}
      />
      <Button title="Back" variant="ghost" onPress={() => setStep('units')} />
    </Screen>
  );
}
