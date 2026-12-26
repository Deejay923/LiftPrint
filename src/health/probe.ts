/** Non-Android stub so Expo Router never bundles react-native-health-connect outside Android. */
export const PROBE_TYPES = [] as const;

export function shapeFacts(_type: string, _records: readonly any[]): string[] {
  return [];
}

export async function runProbe(header: string, _now = new Date()): Promise<string> {
  return `${header}\nHealth Connect probe is Android only.`;
}
