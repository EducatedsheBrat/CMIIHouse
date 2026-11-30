'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { setAwardPresets } from '../../lib/adminActions';
import { CATEGORIES, CATEGORY_KEYS, type CategoryKey } from '../../lib/constants';
import { useAwardPresets, type AwardPresets } from '../../hooks/useAwardPresets';
import { rgba } from '../../lib/utils';
import { Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';
import { AdminSection } from './AdminSection';

function CategoryRow({ cat, values, onChange }: { cat: CategoryKey; values: number[]; onChange: (v: number[]) => void }) {
  const meta = CATEGORIES[cat];
  const [text, setText] = useState('');

  const add = () => {
    const n = parseInt(text, 10);
    setText('');
    if (!Number.isInteger(n) || n <= 0 || values.includes(n) || values.length >= 8) return;
    onChange([...values, n].sort((a, b) => a - b));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };

  return (
    <div className="flex flex-col gap-2 border-b border-white/[0.06] py-3 last:border-b-0 sm:flex-row sm:items-center">
      <div className="flex items-center gap-2 sm:w-44 sm:shrink-0">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: meta.color }} />
        <span className="font-heading text-sm font-semibold">{meta.label}</span>
      </div>
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {values.map((n) => (
          <span key={n} className="chip text-sm text-white" style={{ borderColor: rgba(meta.color, 0.5) }}>
            {n}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== n))} className="ml-1 opacity-60 hover:opacity-100" aria-label={`Remove ${n}`}>
              ×
            </button>
          </span>
        ))}
        {values.length < 8 && (
          <div className="flex items-center gap-1.5">
            <input
              value={text}
              onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={onKeyDown}
              onBlur={add}
              placeholder="Amount"
              inputMode="numeric"
              className="input w-24 py-1 text-sm"
              aria-label={`Add a standard amount for ${meta.label}`}
            />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault(); // keep the input focused so onBlur doesn't double-add
                add();
              }}
              disabled={!text}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-xl leading-none transition disabled:opacity-40"
              style={{ borderColor: rgba(meta.color, 0.6), color: meta.color }}
              aria-label={`Add amount for ${meta.label}`}
              title="Add amount"
            >
              +
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Admin editor for the standard point amounts shown as quick-pick chips on the Award screen. */
export function AwardPresetsManager() {
  const toast = useToast();
  const { presets, loading } = useAwardPresets();
  const [local, setLocal] = useState<AwardPresets>(presets);
  const seeded = useRef(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && !seeded.current) {
      setLocal(presets);
      seeded.current = true;
    }
  }, [loading, presets]);

  const save = async () => {
    setSaving(true);
    try {
      await setAwardPresets(local);
      toast('Point standards saved.', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSection
      title="Point standards"
      description="Set the standard point amounts for each category. They show as the quick-pick buttons on the Award screen — staff tap a value to award it, and can't type a custom amount. A category with no amounts can't be awarded until you add some."
    >
      {loading ? (
        <Spinner size={18} />
      ) : (
        <>
          <div className="rounded-lg border border-white/10 px-3">
            {CATEGORY_KEYS.map((k) => (
              <CategoryRow key={k} cat={k} values={local[k]} onChange={(v) => setLocal((p) => ({ ...p, [k]: v }))} />
            ))}
          </div>
          <button type="button" onClick={save} disabled={saving} className="btn btn-gold mt-4">
            {saving && <Spinner size={14} />}
            Save standards
          </button>
        </>
      )}
    </AdminSection>
  );
}
