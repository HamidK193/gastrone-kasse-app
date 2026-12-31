// Live wall clock of the terminal header in Berlin time. Only this element re-renders every second;
// the screen around it stays still. The minute changes on screen within a second of the real change.
import React from 'react';
import { berlinInput } from './time';
import { Txt } from './design/index';

const systemTime = () => new Date().toISOString();
const dayFormat = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const shortDayFormat = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  weekday: 'short',
  day: 'numeric',
  month: 'long',
});

/** Calendar day in Berlin, e.g. "Dienstag, 15. Dezember"; `short` gives "Di., 15. Dezember". */
export function berlinDay(at = new Date(), short = false) {
  return (short ? shortDayFormat : dayFormat).format(at);
}

export function LiveClock({ large = false, now = systemTime }: { large?: boolean; now?: () => string }) {
  const [time, setTime] = React.useState(() => berlinInput(now()).time);
  React.useEffect(() => {
    const timer = setInterval(() => setTime(berlinInput(now()).time), 1000);
    return () => clearInterval(timer);
  }, [now]);
  return (
    <Txt variant={large ? 'largeTitle' : 'title'} tone="onAccent" rounded tabular accessibilityLabel={`${time} Uhr`}>
      {time}
    </Txt>
  );
}
