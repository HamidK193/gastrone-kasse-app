// A picked article photo, cropped to its frame. Decorative: the article name always stands next to
// it. If the local address can no longer be read, the photo disappears and the text tile remains.
import React, { useState } from 'react';
import { Image, StyleProp, StyleSheet, ImageStyle } from 'react-native';
import { color } from './design/index';

export function ArticlePhoto({ uri, style, cached = false, onFailed }: {
  uri: string; style?: StyleProp<ImageStyle>;
  /** The address changes with every new photo, so a stored copy is never outdated. */
  cached?: boolean;
  onFailed?: () => void;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === uri) return null;
  return (
    <Image
      source={cached ? { uri, cache: 'force-cache' } : { uri }}
      accessible={false}
      resizeMode="cover"
      onError={() => { setFailed(uri); onFailed?.(); }}
      style={[styles.article, style]}
    />
  );
}

const styles = StyleSheet.create({
  article: { backgroundColor: color.surfaceSunken },
});
