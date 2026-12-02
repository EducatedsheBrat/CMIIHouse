'use client';

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CATEGORY_KEYS, type PresetCategoryKey } from '../lib/constants';

export type AwardPresets = Record<PresetCategoryKey, number[]>;
export type AwardRates = Record<PresetCategoryKey, number>;

const EMPTY: AwardPresets = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, [] as number[]])) as AwardPresets;
const EMPTY_RATES: AwardRates = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0])) as AwardRates;

function clean(arr: unknown): number[] {
  if (!Array.isArray(arr)) return [];
  return Array.from(new Set(arr.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0))).sort((a, b) => a - b);
}

/** The admin-configured standard point amounts and per-unit rates per category. */
export function useAwardPresets() {
  const [presets, setPresets] = useState<AwardPresets>(EMPTY);
  const [rates, setRates] = useState<AwardRates>(EMPTY_RATES);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onSnapshot(
      doc(db, 'config', 'awardPresets'),
      (snap) => {
        const data = (snap.data()?.presets ?? {}) as Record<string, unknown>;
        const rateData = (snap.data()?.rates ?? {}) as Record<string, unknown>;
        const next = { ...EMPTY };
        const nextRates = { ...EMPTY_RATES };
        for (const k of CATEGORY_KEYS) {
          next[k] = clean(data[k]);
          const r = rateData[k];
          nextRates[k] = typeof r === 'number' && Number.isInteger(r) && r > 0 ? r : 0;
        }
        setPresets(next);
        setRates(nextRates);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, []);

  return { presets, rates, loading };
}
