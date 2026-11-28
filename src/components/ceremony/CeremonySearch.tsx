'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { AppUser } from '../../lib/types';
import { cn } from '../../lib/utils';

const MAX_RESULTS = 5;

interface CeremonySearchProps {
  /** Every unsorted student, loaded once — matching happens locally on each keystroke. */
  students: AppUser[];
  disabled: boolean;
  onSelect: (id: string) => void;
}

/**
 * The ceremony's only way to choose a student. It deliberately shows nothing until the
 * presenter types, so a livestream audience never sees who is still waiting to be sorted.
 */
export function CeremonySearch({ students, disabled, onSelect }: CeremonySearchProps) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    return students
      .filter((s) => {
        const hay = `${s.displayName} ${s.email}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => {
        // Names that start with the query first, then alphabetical.
        const as = a.displayName.toLowerCase().startsWith(q) ? 0 : 1;
        const bs = b.displayName.toLowerCase().startsWith(q) ? 0 : 1;
        return as - bs || a.displayName.localeCompare(b.displayName);
      })
      .slice(0, MAX_RESULTS);
  }, [students, term]);

  // Two students can share a name; only then is the email shown to tell them apart.
  const nameCounts = useMemo(() => {
    const seen = new Map<string, number>();
    for (const s of students) {
      const key = s.displayName.toLowerCase();
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return seen;
  }, [students]);

  // Ready for the next name as soon as the wheel is idle again.
  useEffect(() => {
    if (!disabled) input.current?.focus();
  }, [disabled]);

  const choose = (s: AppUser) => {
    onSelect(s.id);
    setTerm('');
    setActive(0);
  };

  const open = term.trim().length > 0 && !disabled;

  return (
    <div className="relative mx-auto w-full max-w-md">
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={term}
        disabled={disabled}
        onChange={(e) => {
          setTerm(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === 'Enter' && results[active]) {
            e.preventDefault();
            choose(results[active]);
          } else if (e.key === 'Escape') {
            setTerm('');
          }
        }}
        placeholder="Type a student’s name…"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="input w-full py-3 text-center text-lg disabled:opacity-40"
        aria-label="Search for a student to sort"
      />
      {open && (
        <ul id={listId} role="listbox" className="lq-card absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden p-1 text-left animate-fade-in">
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-white/50">No unsorted student matches that name.</li>
          ) : (
            results.map((s, i) => (
              <li key={s.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(s)}
                  className={cn('flex w-full items-baseline justify-between gap-3 rounded-md px-3 py-2.5 text-left transition', i === active ? 'bg-gold/15 text-gold-light' : 'text-white hover:bg-white/5')}
                >
                  <span className="truncate text-base font-semibold">{s.displayName}</span>
                  {(nameCounts.get(s.displayName.toLowerCase()) ?? 0) > 1 && <span className="shrink-0 text-xs text-white/45">{s.email}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
