import React from 'react';
import { useDemo } from './context';
import { useToast } from './design/index';
import { DeviceSettings } from './devices/DeviceSettings';
import { createDeviceState, type DeviceCommand } from './devices/model';
import { hasGrant } from './model';
import { Shell } from './ui';

const defaults = createDeviceState();

export function DevicesScreen() {
  const { session, act } = useDemo();
  const toast = useToast();
  const administration = hasGrant(session!, 'catalog.manage');
  const stationsOnly = !hasGrant(session!, 'register.open');
  const onCommand = (command: DeviceCommand) => {
    try {
      const next = act({ type: 'deviceSettings', command });
      const message = next.devices?.handled[command.commandId];
      if (message) toast.show({ tone: 'neutral', title: message });
    } catch (e) {
      toast.show({ tone: 'critical', title: (e as Error).message });
    }
  };
  return (
    <Shell title={stationsOnly ? "Stationsdrucker" : "Drucker & Belege"} back={administration ? '/administration' : '/profile'} navigation={false}>
      <DeviceSettings state={session!.devices ?? defaults} onCommand={onCommand} stationsOnly={stationsOnly} />
    </Shell>
  );
}
