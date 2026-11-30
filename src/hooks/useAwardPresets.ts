'use client';

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CATEGORY_KEYS, type CategoryKey } from '../lib/constants';

export type AwardPresets = Record<CategoryKey, number[]>;

const EMPTY: AwardPresets = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, [] as number[]])) as AwardPresets;

function clean(arr: unknown): number[] {
  if (!Array.isArray(arr)) return [];
  return Array.from(new Set(arr.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0))).sort((a, b) => a - b);
}

/** The admin-configured standard point amounts per category (empty until an admin sets them). */
export function useAwardPresets() {
  const [presets, setPresets] = useState<AwardPresets>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onSnapshot(
      doc(db, 'config', 'awardPresets'),
      (snap) => {
        const data = (snap.data()?.presets ?? {}) as Record<string, unknown>;
        const next = { ...EMPTY };
        for (const k of CATEGORY_KEYS) next[k] = clean(data[k]);
        setPresets(next);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, []);

  return { presets, loading };
}
