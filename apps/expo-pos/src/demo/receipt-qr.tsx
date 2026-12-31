import React from 'react';
import { View, Text } from 'react-native';
import { s } from './ui';
import { receiptQrMatrix } from './qr-model';

// qrcode 1.5.4's pure matrix core; no canvas, Node fs, network or PDF renderer.
export function ReceiptQr({ receiptId }: { receiptId: string }) {
  const modules = receiptQrMatrix(receiptId);
  const cell = 4, quiet = 4;
  return <View style={{ alignItems: 'center', gap: 10 }}><View accessibilityRole="image" accessibilityLabel={`Demo-Beleg-QR, kein abrufbarer Link, ${receiptId}`} style={{ padding: quiet * cell, backgroundColor: '#FFFFFF' }}>{Array.from({ length: modules.size }, (_, row) => <View key={row} style={{ flexDirection: 'row' }}>{Array.from({ length: modules.size }, (_, col) => <View key={col} style={{ width: cell, height: cell, backgroundColor: modules.data[row * modules.size + col] ? '#000000' : '#FFFFFF' }} />)}</View>)}</View><Text style={s.caption}>Demo – kein abrufbarer Link</Text><Text style={[s.caption, { textAlign: 'center' }]}>Kein PDF, kein Zahlungs-QR. QR enthält nur die Demo-Belegkennung.</Text></View>;
}
