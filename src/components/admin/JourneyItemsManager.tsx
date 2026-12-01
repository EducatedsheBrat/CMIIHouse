'use client';

import { useEffect, useRef, useState } from 'react';
import { setJourneyItems } from '../../lib/adminActions';
import { CATEGORIES, CATEGORY_KEYS, JOURNEY_GROUPS, JOURNEY_GROUP_LABELS, type CategoryKey, type JourneyGroup, type JourneyItem } from '../../lib/constants';
import { useJourneyItems } from '../../hooks/useJourneyItems';
import { rgba } from '../../lib/utils';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';
import { AdminSection } from './AdminSection';

const newId = () => `item-${Math.random().toString(36).slice(2, 9)}`;

function ItemRow({ item, onChange, onRemove }: { item: JourneyItem; onChange: (next: JourneyItem) => void; onRemove: () => void }) {
  const color = CATEGORIES[item.category].color;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] py-3 last:border-b-0">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
      <input
        value={item.label}
        onChange={(e) => onChange({ ...item, label: e.target.value.slice(0, 60) })}
        placeholder="Item name"
        className="input min-w-[8rem] flex-1 py-1 text-sm"
        aria-label="Item name"
      />
      <div className="flex items-center gap-1">
        <input
          value={item.rate ? String(item.rate) : ''}
          onChange={(e) => onChange({ ...item, rate: parseInt(e.target.value.replace(/\D/g, '').slice(0, 6), 10) || 0 })}
          placeholder="0"
          inputMode="numeric"
          className="input w-16 py-1 text-center text-sm"
          aria-label="Points per unit"
        />
        <span className="text-[11px] text-white/40">pts /</span>
        <input
          value={item.unit}
          onChange={(e) => onChange({ ...item, unit: e.target.value.slice(0, 24) })}
          placeholder="unit"
          className="input w-20 py-1 text-sm"
          aria-label="Unit"
        />
      </div>
      <select
        value={item.group}
        onChange={(e) => onChange({ ...item, group: e.target.value as JourneyGroup })}
        className="input py-1 text-sm"
        aria-label="Group"
      >
        {JOURNEY_GROUPS.map((g) => (
          <option key={g} value={g}>
            {JOURNEY_GROUP_LABELS[g]}
          </option>
        ))}
      </select>
      <select
        value={item.category}
        onChange={(e) => onChange({ ...item, category: e.target.value as CategoryKey })}
        className="input py-1 text-sm"
        aria-label="Counts toward category"
        title="Which category this counts toward (house stats)"
        style={{ borderColor: rgba(color, 0.5) }}
      >
        {CATEGORY_KEYS.map((k) => (
          <option key={k} value={k}>
            {CATEGORIES[k].shortLabel}
          </option>
        ))}
      </select>
      <button type="button" onClick={onRemove} className="ml-auto text-white/40 transition hover:text-red-400" aria-label={`Remove ${item.label || 'item'}`} title="Remove">
        ×
      </button>
    </div>
  );
}

/** Admin editor for the Journey Map award items (named, fixed-rate actions on the Award screen). */
export function JourneyItemsManager() {
  const toast = useToast();
  const { items, loading } = useJourneyItems();
  const [local, setLocal] = useState<JourneyItem[]>(items);
  const seeded = useRef(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && !seeded.current) {
      setLocal(items);
      seeded.current = true;
    }
  }, [loading, items]);

  const update = (id: string, next: JourneyItem) => setLocal((rows) => rows.map((r) => (r.id === id ? next : r)));
  const remove = (id: string) => setLocal((rows) => rows.filter((r) => r.id !== id));
  const add = () => setLocal((rows) => [...rows, { id: newId(), label: '', group: 'xp', rate: 0, unit: 'unit', category: 'character' }]);

  const save = async () => {
    setSaving(true);
    try {
      await setJourneyItems(local);
      toast('Journey Map items saved.', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSection
      title="Journey Map items"
      description="Named award actions shown alongside the categories on the Award screen. Each awards count × rate; the category sets which house tally it counts toward. Faculty pick an item and enter a count — no fixed amount."
      actions={
        <button type="button" onClick={add} className="btn-text shrink-0">
          + Add item
        </button>
      }
    >
      {loading ? (
        <Spinner size={18} />
      ) : (
        <>
          <div className="rounded-lg border border-white/10 px-3">
            {local.length === 0 ? (
              <p className="py-4 text-center text-sm text-white/40">No items yet. Add one to get started.</p>
            ) : (
              local.map((it) => <ItemRow key={it.id} item={it} onChange={(next) => update(it.id, next)} onRemove={() => remove(it.id)} />)
            )}
          </div>
          <button type="button" onClick={save} disabled={saving} className="btn btn-gold mt-4">
            {saving && <Spinner size={14} />}
            Save items
          </button>
        </>
      )}
    </AdminSection>
  );
}
