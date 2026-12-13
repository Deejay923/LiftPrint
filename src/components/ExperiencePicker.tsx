import { View } from 'react-native';

import { Segmented } from '@/components/ui';
import { EXPERIENCE_LABEL, type Experience } from '@/lib/tdee';

const OPTIONS = (Object.keys(EXPERIENCE_LABEL) as Experience[]).map((e) => ({ label: EXPERIENCE_LABEL[e], value: e }));

/** "How long have you been lifting?" Nothing is selected until the user answers. */
export function ExperiencePicker({ value, onChange }: { value: Experience | null; onChange: (e: Experience) => void }) {
  return (
    <View testID="experience">
      <Segmented options={OPTIONS} value={value ?? ('' as Experience)} onChange={onChange} />
    </View>
  );
}
