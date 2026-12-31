import React from 'react';
import { Redirect } from 'expo-router';
import { CafeTerminal } from '../demo/cafe-terminal';
import { cafeMode } from '../demo/cafe-transport';

export default function Kasse() {
  return cafeMode ? <CafeTerminal /> : <Redirect href="/" />;
}
