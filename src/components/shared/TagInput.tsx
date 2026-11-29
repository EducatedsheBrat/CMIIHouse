'use client';

import { useState, type KeyboardEvent } from 'react';
import { PROFILE_LIMITS } from '../../lib/constants';

interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  /** Styled for the parchment dialog (dark ink) rather than the dark app chrome. */
  parchment?: boolean;
}

/** A chip editor: type a skill and press Enter or comma to add it; click × to remove. */
export function TagInput({ tags, onChange, placeholder, parchment }: TagInputProps) {
  const [text, setText] = useState('');
  const full = tags.length >= PROFILE_LIMITS.skills;

  const add = (raw: string) => {
    const tag = raw.trim().slice(0, PROFILE_LIMITS.skillTag);
    if (!tag || full) return;
    if (tags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setText('');
      return;
    }
    onChange([...tags, tag]);
    setText('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && tags.length) {
      onChange(tags.slice(0, -1));
    }
  };

  const chip = parchment
    ? 'border-parchment-ink/25 bg-parchment-ink/5 text-parchment-ink'
    : 'border-white/15 bg-white/5 text-white/80';

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((t) => (
          <span key={t} className={`chip text-xs ${chip}`}>
            {t}
            <button
              type="button"
              onClick={() => onChange(tags.filter((x) => x !== t))}
              className="ml-1 opacity-60 hover:opacity-100"
              aria-label={`Remove ${t}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      {!full && (
        <input
          className="input mt-2 text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(text)}
          placeholder={placeholder ?? 'Type a skill and press Enter'}
          autoComplete="off"
        />
      )}
      {full && <p className="mt-1.5 text-[11px] opacity-60">That’s the max ({PROFILE_LIMITS.skills}). Remove one to add another.</p>}
    </div>
  );
}
