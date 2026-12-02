'use client';

import { useCallback, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { useSearchParam } from '../../hooks/useSearchParam';
import { useAuth } from '../../hooks/useAuth';
import { awardPoints } from '../../hooks/usePoints';
import { useAwardPresets } from '../../hooks/useAwardPresets';
import { useActiveSeason } from '../../hooks/useSeason';
import { useStudents } from '../../hooks/useStudents';
import { CATEGORIES, HOUSES, isHouseId, isLedgerKey, isPresetCategory, LEDGER_AWARDS, NOTE_MAX_LENGTH, type CategoryKey, type LedgerAward } from '../../lib/constants';
import { notify } from '../../lib/notificationActions';
import type { AppUser } from '../../lib/types';
import { cn, lighten, rgba, seasonLabel } from '../../lib/utils';
import { AnimatedNumber } from '../shared/AnimatedNumber';
import { Avatar } from '../shared/Avatar';
import { GoldBorder } from '../shared/GoldBorder';
import { HouseBadge } from '../shared/HouseBadge';
import { PageHeader } from '../shared/PageHeader';
import { Shield } from '../shared/Shield';
import { Notice, Spinner } from '../shared/States';
import { useToast } from '../shared/Toast';
import { AwardConfirm, type AwardCelebration } from './AwardConfirm';
import { CategoryPicker } from './CategoryPicker';
import { StudentSearch } from './StudentSearch';

function SectionLabel({ step, children }: { step: number; children: string }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="flex h-6 w-6 rotate-45 items-center justify-center border border-gold/70 bg-royal">
        <span className="-rotate-45 font-heading text-[11px] font-bold text-gold-light">{step}</span>
      </span>
      <h2 className="font-heading text-sm font-bold uppercase tracking-[0.16em] text-white/85">{children}</h2>
    </div>
  );
}

function SelectedStudent({ student, onChange }: { student: AppUser; onChange: () => void }) {
  const house = isHouseId(student.houseId) ? HOUSES[student.houseId] : null;
  return (
    <GoldBorder glow={house?.color} className="flex items-center gap-3.5 p-4">
      {house && <Shield houseId={house.id} size={46} glow className="shrink-0" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Avatar name={student.displayName} houseId={student.houseId} size={26} photoURL={student.photoURL} />
          <p className="truncate text-lg font-semibold">{student.displayName}</p>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <HouseBadge houseId={student.houseId} size="xs" />
          <span className="text-xs text-white/50">
            Current total <AnimatedNumber value={student.totalPoints} className="scoreboard ml-0.5 text-sm text-white" />
          </span>
        </div>
      </div>
      <button type="button" onClick={onChange} className="btn-text shrink-0">
        Change
      </button>
    </GoldBorder>
  );
}

export function AwardPoints() {
  const { profile } = useAuth();
  const toast = useToast();
  const { season, loading: seasonLoading } = useActiveSeason();
  // Only sorted students can earn points — they need a house to share them with.
  const { sorted: students, loading: studentsLoading } = useStudents(seasonLoading ? null : season?.id ?? null);
  const { presets, rates } = useAwardPresets();
  const [selectedId, setSelectedId] = useSearchParam('student');
  const student = useMemo(() => students.find((s) => s.id === selectedId) ?? null, [students, selectedId]);

  const [category, setCategory] = useState<CategoryKey | null>(null);
  // When the Points or XP badge is chosen, faculty pick one fixed-value button instead
  // of typing an amount. The picked item's label becomes the award's default note.
  const [ledger, setLedger] = useState<LedgerAward | null>(null);
  const [amountText, setAmountText] = useState('');
  const [aCount, setACount] = useState(''); // academic: number of A's
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<AwardCelebration | null>(null);

  const activeCategory: CategoryKey | null = category;
  const cat = activeCategory ? CATEGORIES[activeCategory] : null;
  // A classic category with a configured rate awards by a count (count × rate) instead of flat buttons.
  const rate = isPresetCategory(category) ? rates[category] : 0;
  const unit = category === 'academic' ? 'A' : 'unit'; // singular
  const units = category === 'academic' ? 'A’s' : 'units'; // plural
  const amount = Number(amountText);
  // Flat points: any positive whole number, no per-category range.
  const amountValid = !!cat && Number.isInteger(amount) && amount > 0 && amountText !== '';
  const canSubmit = !!student && !!season && amountValid && !submitting;

  const selectStudent = (s: AppUser | null) => {
    setError(null);
    // Selecting pushes history so the phone's back button returns to the student list.
    setSelectedId(s ? s.id : null, { push: !!s });
    if (s) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const chooseCategory = (key: CategoryKey) => {
    setCategory(key);
    setLedger(null);
    setAmountText('');
    setACount('');
    setError(null);
  };

  const chooseLedger = (next: LedgerAward) => {
    setLedger(next);
    setAmountText(String(next.amount));
    setError(null);
  };

  const reset = useCallback(() => {
    setCelebration(null);
    setCategory(null);
    setLedger(null);
    setAmountText('');
    setACount('');
    setNote('');
    setSelectedId(null);
  }, [setSelectedId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !student || !season || !profile || !activeCategory) return;
    setSubmitting(true);
    setError(null);
    // A Points/XP pick auto-labels the award with its item name when no note is typed.
    const autoLabel = ledger ? ledger.label : '';
    const finalNote = note.trim() || autoLabel;
    try {
      const result = await awardPoints({ studentId: student.id, category: activeCategory, amount, note: finalNote, seasonId: season.id, awardedBy: profile });
      // Best-effort: let the student know they earned points. A failed notice never fails the award.
      void notify(student.id, {
        type: 'award',
        title: `+${amount} points · ${autoLabel || CATEGORIES[activeCategory].shortLabel}`,
        body: finalNote || undefined,
        link: '/activity',
        fromName: profile.displayName,
      }).catch(() => undefined);
      setCelebration({ studentName: student.displayName, houseId: result.houseId, category: activeCategory, amount, houseTotal: result.houseTotal });
    } catch (err) {
      const message = (err as Error).message;
      setError(message);
      toast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const color = cat?.color ?? '#D4A843';
  const firstName = student?.displayName.split(' ')[0] ?? '';

  return (
    <div>
      <PageHeader eyebrow={season ? seasonLabel(season) : 'Faculty'} title="Award Points" subtitle="Recognize a student and add to their house’s tally." />

      {!seasonLoading && !season && (
        <Notice tone="error" className="mb-5">
          There’s no active season, so points can’t be awarded. An admin can activate one from the Admin panel.
        </Notice>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {/* Step 1 — student */}
        <section className={cn(student && 'hidden md:block')}>
          <SectionLabel step={1}>Choose a student</SectionLabel>
          <StudentSearch students={students} loading={studentsLoading || seasonLoading} onSelect={selectStudent} />
        </section>

        {/* Steps 2-4 — the award */}
        <section className={cn(!student && 'hidden md:block')}>
          {!student ? (
            <div className="lq-card-flat flex h-full min-h-[320px] flex-col items-center justify-center p-8 text-center">
              <div className="flex -space-x-3 opacity-60">
                {(['lumina', 'doron', 'ase', 'kaizen'] as const).map((id) => (
                  <Shield key={id} houseId={id} size={40} />
                ))}
              </div>
              <p className="mt-4 font-heading text-base font-semibold text-gold-light">Choose a student to begin</p>
              <p className="mt-1 text-sm text-white/45">Their house will share in every point you award.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-6 animate-fade-up">
              <div className="md:hidden">
                <SectionLabel step={1}>Student</SectionLabel>
              </div>
              <SelectedStudent student={student} onChange={() => selectStudent(null)} />

              <div>
                <SectionLabel step={2}>Category</SectionLabel>
                <CategoryPicker value={category} onChange={chooseCategory} />
              </div>

              {cat && (
                <div className="animate-fade-up">
                  <SectionLabel step={3}>Points</SectionLabel>
                  <div className="lq-card p-4" style={{ borderColor: rgba(color, 0.45) }}>
                    {isLedgerKey(category) ? (
                      <div className="flex flex-col items-center gap-3">
                        <div className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3">
                          {LEDGER_AWARDS[category].map((a) => {
                            const active = ledger?.label === a.label;
                            return (
                              <button
                                key={a.label}
                                type="button"
                                onClick={() => chooseLedger(a)}
                                className="chip flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-semibold transition active:scale-[0.97]"
                                style={active ? { borderColor: color, background: rgba(color, 0.22), color: lighten(color, 0.35) } : { borderColor: rgba(color, 0.35), color: 'rgba(255,255,255,0.78)' }}
                                aria-pressed={active}
                              >
                                <span className="truncate">{a.label}</span>
                                <span className="scoreboard shrink-0" style={{ color: active ? lighten(color, 0.4) : rgba(color, 0.9) }}>+{a.amount}</span>
                              </button>
                            );
                          })}
                        </div>
                        <span className="scoreboard mt-1 text-5xl leading-none" style={{ color: amount > 0 ? lighten(color, 0.25) : 'rgba(255,255,255,0.18)', textShadow: amount > 0 ? `0 0 22px ${rgba(color, 0.55)}` : 'none' }}>
                          {amount > 0 ? `+${amount}` : '—'}
                        </span>
                        <span className="mt-1 h-4 font-heading text-[10px] uppercase tracking-[0.2em] text-white/45">
                          {ledger ? ledger.label : 'Tap an item to award'}
                        </span>
                      </div>
                    ) : rate > 0 ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="flex items-center gap-2.5">
                          <input
                            inputMode="numeric"
                            value={aCount}
                            onChange={(e) => {
                              const v = e.target.value.replace(/\D/g, '').slice(0, 3);
                              setACount(v);
                              setAmountText(v ? String(parseInt(v, 10) * rate) : '');
                            }}
                            autoFocus
                            placeholder="0"
                            className="input w-24 py-2 text-center text-2xl font-bold"
                            aria-label={`Number of ${units}`}
                          />
                          <span className="font-heading text-sm font-semibold uppercase tracking-[0.14em] text-white/60">{units}</span>
                        </div>
                        <span className="scoreboard mt-2 text-5xl leading-none" style={{ color: amountText ? lighten(color, 0.25) : 'rgba(255,255,255,0.18)', textShadow: amountText ? `0 0 22px ${rgba(color, 0.55)}` : 'none' }}>
                          {amountText ? `+${amountText}` : '—'}
                        </span>
                        <span className="mt-1 font-heading text-[10px] uppercase tracking-[0.2em] text-white/45">
                          {aCount ? `${aCount} ${units} × ${rate} pts` : `${rate} points per ${unit}`}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        {isPresetCategory(category) && presets[category].length > 0 && (
                          <div className="flex flex-wrap justify-center gap-2.5">
                            {presets[category].map((n) => {
                              const active = amountText === String(n);
                              return (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() => setAmountText(String(n))}
                                  className="chip px-5 py-2.5 text-lg font-bold transition"
                                  style={active ? { borderColor: color, background: rgba(color, 0.22), color: lighten(color, 0.35) } : { borderColor: rgba(color, 0.35), color: 'rgba(255,255,255,0.75)' }}
                                  aria-pressed={active}
                                >
                                  +{n}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {/* Any amount can be awarded — the preset chips are just shortcuts. */}
                        <div className="flex items-center gap-2">
                          <input
                            inputMode="numeric"
                            value={amountText}
                            onChange={(e) => setAmountText(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder={isPresetCategory(category) && presets[category].length > 0 ? 'Other amount' : 'Enter amount'}
                            className="input w-40 py-2 text-center text-lg font-bold"
                            style={{ borderColor: rgba(color, 0.4) }}
                            aria-label={`Point amount for ${cat.label}`}
                          />
                          <span className="font-heading text-[11px] font-semibold uppercase tracking-wider text-white/45">points</span>
                        </div>
                        {isPresetCategory(category) && presets[category].length === 0 && (
                          <p className="text-center text-xs text-white/40">
                            Enter any amount. An admin can add quick-pick buttons under <span className="font-semibold">Admin → Point Standards</span>.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {cat && (
                <div className="animate-fade-up">
                  <SectionLabel step={4}>Note (optional)</SectionLabel>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX_LENGTH))}
                    rows={2}
                    placeholder="What did they do? e.g. Led the team through the final edit."
                    className="input resize-none"
                  />
                  <p className="mt-1 text-right text-[11px] text-white/35">
                    {note.length}/{NOTE_MAX_LENGTH}
                  </p>
                </div>
              )}

              {error && <Notice tone="error">{error}</Notice>}

              <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-10 -mx-4 bg-gradient-to-t from-royal-night via-royal-night/90 to-transparent px-4 pb-1 pt-4 md:static md:mx-0 md:bg-none md:p-0">
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="btn btn-color w-full py-4 text-base"
                  style={{ '--btn': color } as CSSProperties}
                >
                  {submitting && <Spinner size={16} className="border-black/20 border-t-black/80" />}
                  {cat ? `Award +${amountValid ? amount : '…'} to ${firstName}` : 'Choose a category'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {celebration && <AwardConfirm award={celebration} onDone={reset} />}
    </div>
  );
}
