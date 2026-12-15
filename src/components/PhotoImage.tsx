import { Image, View, type StyleProp, type ViewStyle } from 'react-native';

import { T } from '@/components/ui';
import { MISSING_PHOTO_NOTE, progressPhotoUri } from '@/lib/progressPhotos';
import { radius, space, useTheme } from '@/theme';

/**
 * A progress photo from its stored name. When the file isn't on this phone (a backup restored
 * without photos) it shows a placeholder instead of a broken image. Thumbnails ask Android to
 * decode small ("resize") so a grid of full-size JPEGs doesn't sit in memory.
 */
export function PhotoImage({
  file,
  style,
  fit = 'cover',
  compact,
  testID,
}: {
  file: string;
  style?: StyleProp<ViewStyle>;
  fit?: 'cover' | 'contain';
  /** Short placeholder text for thumbnails. */
  compact?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const uri = progressPhotoUri(file);
  if (!uri) {
    return (
      <View
        testID={testID ? `${testID}-missing` : undefined}
        style={[{ backgroundColor: c.surfaceAlt, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', padding: space.sm }, style]}
      >
        <T variant="caption" muted center>
          {compact ? 'Not on this phone' : MISSING_PHOTO_NOTE}
        </T>
      </View>
    );
  }
  return (
    <Image
      testID={testID}
      source={{ uri }}
      resizeMode={fit}
      resizeMethod="resize"
      style={[{ backgroundColor: c.surfaceAlt, borderRadius: radius.md }, style as object]}
      accessibilityIgnoresInvertColors
    />
  );
}
