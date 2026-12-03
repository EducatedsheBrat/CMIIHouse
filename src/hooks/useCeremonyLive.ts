'use client';

import { useEffect, useState } from 'react';
import { watchCeremonyLive, type CeremonyLive } from '../lib/ceremonyLive';

/** Subscribes a mirror screen to the live ceremony beat the driving admin publishes. */
export function useCeremonyLive(enabled = true) {
  const [live, setLive] = useState<CeremonyLive | null>(null);
  useEffect(() => {
    if (!enabled) {
      setLive(null);
      return;
    }
    return watchCeremonyLive(setLive);
  }, [enabled]);
  return live;
}
