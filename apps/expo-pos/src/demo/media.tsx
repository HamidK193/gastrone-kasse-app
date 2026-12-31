import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { color } from './design/tokens';

// Literal path lets Metro bundle the brand mark with the app.
const brandSource: ImageSourcePropType = require('../../assets/brand/gastrone-mark.png');

interface BrandProps {
  size?: number;
  inverse?: boolean;
}

export function GastrOneMark({ size = 30, inverse = false }: BrandProps) {
  const [failed, setFailed] = useState(false);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="GastrOne"
      style={{ width: size, height: size, flexShrink: 0 }}
    >
      {brandSource && !failed ? (
        <Image
          source={brandSource}
          resizeMode="contain"
          accessible={false}
          style={{ width: size, height: size, tintColor: inverse ? color.onAccent : color.ink }}
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={[m.markFallback, { borderRadius: size * 0.28 }]}>
          <Text style={[m.markLetter, { fontSize: size * 0.5 }]}>G</Text>
        </View>
      )}
    </View>
  );
}

export function GastrOneBrand({ size = 28, inverse = false }: BrandProps) {
  return (
    <View accessible accessibilityLabel="GastrOne" style={m.brand}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <GastrOneMark size={size} inverse={inverse} />
      </View>
      <Text style={[m.wordmark, inverse && m.inverse]}>
        Gastr<Text style={m.one}>One</Text>
      </Text>
    </View>
  );
}

const m = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  wordmark: { fontSize: 19, lineHeight: 24, fontWeight: '700', color: color.ink, letterSpacing: -0.3 },
  inverse: { color: color.onAccent },
  one: { fontWeight: '400' },
  markFallback: { flex: 1, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
  markLetter: { color: color.onAccent, fontWeight: '700' },
});
