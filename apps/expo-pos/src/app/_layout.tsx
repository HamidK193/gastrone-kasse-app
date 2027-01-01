import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppUpdates } from '../demo/app-update';
import { PhoneHost } from '../demo/cafe-phone-host';
import { CafeTerminal } from '../demo/cafe-terminal';
import { cafeMode } from '../demo/cafe-transport';
import { DemoProvider } from '../demo/context';
import { color, ToastProvider } from '../demo/design/index';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <AppUpdates />
        <PhoneHost />
        <StatusBar style={cafeMode ? "dark" : "light"} />
        {cafeMode ? (
          <Stack screenLayout={() => <CafeTerminal />} screenOptions={{ headerShown: false }} />
        ) : (
          <DemoProvider>
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'none',
                contentStyle: { backgroundColor: color.canvas },
              }}
            />
          </DemoProvider>
        )}
      </ToastProvider>
    </SafeAreaProvider>
  );
}
