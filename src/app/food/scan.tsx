/**
 * Scan a barcode. Looks it up in your own foods first, then Open Food Facts, then USDA branded.
 * A hit opens the food's amount screen; a miss opens the custom-food form with the barcode filled in.
 * ?date=&meal= (or ?for=savedMeal) carry on to wherever the food is going. Only one camera preview
 * may exist at a time, so it is mounted only while this screen is focused.
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Button, Field, Row, T } from '@/components/ui';
import { canonicalBarcode, isValidBarcode } from '@/lib/barcode';
import { lookupBarcode } from '@/lib/foodSources/lookup';
import { parseMeal } from '@/db/types';
import { space, useTheme } from '@/theme';

export default function ScanFood() {
  const db = useSQLiteContext();
  const { c } = useTheme();
  const p = useLocalSearchParams<{ date?: string; meal?: string; for?: string }>();
  const forMeal = p.for === 'savedMeal';
  const carry = forMeal ? { for: 'savedMeal' } : { date: p.date, meal: parseMeal(p.meal) };

  const [perm, requestPerm] = useCameraPermissions();
  const [focused, setFocused] = useState(true);
  const [torch, setTorch] = useState(false);
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState<{ text: string; busy?: boolean; retry?: string; add?: string } | null>(null);
  /** Ignore further scans while a lookup runs or after a hit, until "Scan another". */
  const locked = useRef(false);
  const ctl = useRef<AbortController | null>(null);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setTorch(false);
      };
    }, []),
  );
  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => {
    if (perm && !perm.granted && perm.canAskAgain) void requestPerm();
  }, [perm, requestPerm]);

  const resolve = async (code: string) => {
    if (locked.current) return;
    locked.current = true;
    ctl.current?.abort();
    const mine = new AbortController();
    ctl.current = mine;
    setStatus({ text: `Looking up ${code}…`, busy: true });
    try {
      const r = await lookupBarcode(db, code, mine.signal);
      if (r.kind === 'found') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace({ pathname: '/food/detail', params: { foodId: r.foodId, ...carry } });
      } else if (r.kind === 'notfound') {
        router.replace({ pathname: '/food/custom', params: { barcode: code, ...carry } });
      } else {
        setStatus({ text: r.message, retry: code, add: code });
        locked.current = false;
      }
    } catch {
      if (!mine.signal.aborted) {
        setStatus({ text: "Couldn't look that up.", retry: code, add: code });
        locked.current = false;
      }
    }
  };

  const onScan = (data: string, type: string) => {
    const code = canonicalBarcode(data, type);
    if (!isValidBarcode(code)) return; // a misread: wait for the next frame
    void resolve(code);
  };

  const submitTyped = () => {
    const code = typed.replace(/\s/g, '');
    if (!isValidBarcode(code)) {
      setStatus({ text: "That number doesn't look right. Check the digits under the barcode." });
      return;
    }
    void resolve(code);
  };

  const showCamera = focused && perm?.granted;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Scan barcode" />
      <View style={styles.content}>
        <View style={[styles.camera, { backgroundColor: c.surfaceAlt, borderColor: c.border }]}>
          {showCamera ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
              onBarcodeScanned={({ data, type }) => onScan(data, type)}
            />
          ) : perm && !perm.granted && !perm.canAskAgain ? (
            <View style={styles.center}>
              <T muted style={{ textAlign: 'center' }}>Camera access is off. Turn it on in Settings to scan, or type the number below.</T>
              <Button title="Open settings" variant="secondary" onPress={() => void Linking.openSettings()} testID="open-settings" />
            </View>
          ) : perm && !perm.granted ? (
            <View style={styles.center}>
              <T muted style={{ textAlign: 'center' }}>The camera reads the barcode on the pack.</T>
              <Button title="Allow camera" onPress={() => void requestPerm()} testID="allow-camera" />
            </View>
          ) : null}
        </View>
        {showCamera ? <Button title={torch ? 'Torch off' : 'Torch on'} variant="secondary" onPress={() => setTorch((t) => !t)} testID="torch" /> : null}

        <Row style={{ alignItems: 'flex-start' }}>
          <Field
            label="Or type the number"
            value={typed}
            onChangeText={(t) => setTyped(t.replace(/[^\d\s]/g, ''))}
            keyboardType="number-pad"
            returnKeyType="search"
            onSubmitEditing={submitTyped}
            testID="barcode-input"
            style={{ flex: 1 }}
          />
          <View style={{ paddingTop: 22 }}>
            <Button title="Look up" onPress={submitTyped} testID="barcode-lookup" />
          </View>
        </Row>

        {status ? (
          <View style={{ gap: space.sm }} testID="scan-status">
            <T muted>{status.text}</T>
            {status.retry ? <Button title="Try again" variant="secondary" onPress={() => void resolve(status.retry!)} /> : null}
            {status.add ? (
              <Button
                title="Add it myself"
                variant="ghost"
                onPress={() => router.replace({ pathname: '/food/custom', params: { barcode: status.add!, ...carry } })}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  camera: { height: 280, borderRadius: 16, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg, gap: space.md },
});
