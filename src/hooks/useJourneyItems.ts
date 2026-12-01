'use client';

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DEFAULT_JOURNEY_ITEMS, isCategoryKey, isJourneyGroup, type JourneyItem } from '../lib/constants';

function clean(raw: unknown): JourneyItem[] {
  if (!Array.isArray(raw)) return [];
  const items: JourneyItem[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const id = typeof o.id === 'string' ? o.id.trim() : '';
    const label = typeof o.label === 'string' ? o.label.trim() : '';
    const rate = typeof o.rate === 'number' && Number.isInteger(o.rate) && o.rate > 0 ? o.rate : 0;
    if (!id || !label || !rate || seen.has(id)) continue;
    const group = isJourneyGroup(o.group) ? o.group : 'points';
    const unit = typeof o.unit === 'string' && o.unit.trim() ? o.unit.trim() : 'unit';
    const category = isCategoryKey(o.category) ? o.category : 'participation';
    seen.add(id);
    items.push({ id, label, group, rate, unit, category });
  }
  return items;
}

/**
 * The admin-configured Journey Map award items (live), falling back to the
 * built-in defaults when no list has been saved yet.
 */
export function useJourneyItems() {
  const [items, setItems] = useState<JourneyItem[]>(() => [...DEFAULT_JOURNEY_ITEMS]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onSnapshot(
      doc(db, 'config', 'journeyItems'),
      (snap) => {
        const cleaned = clean(snap.data()?.items);
        setItems(cleaned.length ? cleaned : [...DEFAULT_JOURNEY_ITEMS]);
        setLoading(false);
      },
      () => {
        setItems([...DEFAULT_JOURNEY_ITEMS]);
        setLoading(false);
      },
    );
  }, []);

  return { items, loading };
}
