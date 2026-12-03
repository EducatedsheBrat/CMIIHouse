'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/ceremony.css';
import { useActiveSeason } from '../../hooks/useSeason';
import { useStudents } from '../../hooks/useStudents';
import { useSorting, type CeremonyStage } from '../../hooks/useSorting';
import { useCeremonySound } from '../../hooks/useCeremonySound';
import { HOUSES, HOUSE_IDS } from '../../lib/constants';
import { cn, lighten, seasonLabel } from '../../lib/utils';
import { Panther } from '../shared/Panther';
import { Notice } from '../shared/States';
import { HouseReveal } from './HouseReveal';
import { PantherRunner, type PantherRunnerHandle } from './PantherRunner';
import { SortingWheel, type SortingWheelHandle } from './SortingWheel';
import { DenBalance } from './SortLog';
import { CeremonyQueueRail } from './CeremonyQueueRail';

/** Keys a presentation clicker or keyboard sends to advance the ceremony one beat. */
const ADVANCE_KEYS = new Set(['Space', 'Enter', 'ArrowRight', 'PageDown', 'KeyN']);

/**
 * Broadcast / livestream view of the Sorting Ceremony: one clean full-bleed feed.
 * House tally down the left, the chosen student's name + wheel + running panther in the
 * centre. It pulls the next *checked-in* student up automatically — no searching or typing
 * on air — and runs the exact same auto-balanced sort + celebration as the operator page.
 */
export function BroadcastCeremony() {
  const { season, loading: seasonLoading } = useActiveSeason();
  const { users: students, loading } = useStudents(seasonLoading ? null : season?.id ?? null);

  const root = useRef<HTMLDivElement>(null);
  const wheel = useRef<SortingWheelHandle>(null);
  const runner = useRef<PantherRunnerHandle>(null);
  const stageRef = useRef<CeremonyStage | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    stageRef.current = {
      spin: () => {
        wheel.current?.spin();
        runner.current?.run();
      },
      stop: (houseId) => {
        runner.current?.stop();
        return wheel.current?.stop(houseId) ?? Promise.resolve();
      },
      reset: () => runner.current?.reset(),
    };
  }, []);

  const ceremony = useSorting(students, stageRef);
  const { phase, current, result, unsorted, counts, log, error, select } = ceremony;
  useCeremonySound(phase);

  // Students who've tapped "I'm here" and still need a house, in arrival order.
  const present = useMemo(
    () =>
      unsorted
        .filter((s) => s.checkedIn)
        .sort((a, b) => (a.checkedInAt?.toMillis?.() ?? 0) - (b.checkedInAt?.toMillis?.() ?? 0)),
    [unsorted],
  );

  // The next student to bring up. Skip the one just sorted until the snapshot drops them
  // from `unsorted`, so a reveal never auto-selects the same person a second time.
  const nextUp = useMemo(() => {
    const justSorted = log[0]?.student.id;
    return present.find((s) => s.id !== justSorted) ?? null;
  }, [present, log]);

  // Auto-advance: when the stage is clear, put the next checked-in student on deck.
  useEffect(() => {
    if (phase === 'idle' && !current && nextUp) select(nextUp.id);
  }, [phase, current, nextUp, select]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Space bar / clicker drives the whole ceremony — one button, one beat at a time.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !(e.target as HTMLElement).closest('input, textarea')) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (!ADVANCE_KEYS.has(e.code)) return;
      // A focused button handles its own key press; don't fire twice.
      if ((e.target as HTMLElement).closest('button, input, textarea, select, a')) return;
      e.preventDefault();
      advance();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, current, ceremony]);

  function advance() {
    if (phase === 'idle' && current) ceremony.spin();
    else if (phase === 'spinning') void ceremony.stop();
    else if (phase === 'reveal') ceremony.finishReveal();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else root.current?.requestFullscreen?.().catch(() => undefined);
  }

  const landed = phase === 'reveal' && result ? result.houseId : null;
  const allSorted = !loading && !seasonLoading && !!season && unsorted.length === 0;
  const eyebrow =
    phase === 'reveal'
      ? 'Sorted'
      : phase === 'spinning' || phase === 'stopping'
        ? 'Now sorting'
        : current
          ? 'Up next'
          : 'Awaiting check-in';

  return (
    <div ref={root} className="lq-broadcast">
      <header className="lq-broadcast__top">
        <p className="eyebrow">{season ? seasonLabel(season) : 'The Sorting'}</p>
        <h1 className="lq-broadcast__title text-gold-gradient">House Sorting Ceremony</h1>
      </header>

      <button
        type="button"
        onClick={toggleFullscreen}
        className="lq-broadcast__fs btn btn-ghost btn-sm"
        title="Fill the screen for the broadcast (press F)"
      >
        {fullscreen ? 'Exit full screen' : 'Full screen'}
      </button>

      <div className="lq-broadcast__body">
        <aside className="lq-broadcast__rail">
          <DenBalance counts={counts} variant="rail" />
        </aside>

        <aside className="lq-broadcast__rail lq-broadcast__rail--right">
          <CeremonyQueueRail students={present} currentId={current?.id} />
        </aside>

        <main className="lq-broadcast__stage">
          {!seasonLoading && !season ? (
            <Notice tone="error">No active season. An admin needs to activate one before sorting.</Notice>
          ) : allSorted ? (
            <div className="flex flex-col items-center text-center animate-fade-up">
              <p className="eyebrow">The Sorting is complete</p>
              <h2 className="mt-3 font-display text-4xl font-black text-gold-gradient sm:text-6xl">Every student has a house</h2>
              <div className="mt-8 flex flex-wrap items-end justify-center gap-6">
                {HOUSE_IDS.map((id) => (
                  <div key={id} className="flex flex-col items-center">
                    <Panther house={id} glow className="w-28" />
                    <p className="scoreboard mt-1 text-4xl">{counts[id] ?? 0}</p>
                    <p className="font-heading text-xs font-bold uppercase tracking-[0.2em]" style={{ color: lighten(HOUSES[id].color, 0.3) }}>
                      {HOUSES[id].name}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="lq-broadcast__name">
                <p className="eyebrow">{eyebrow}</p>
                <p key={current?.id ?? 'none'} className="lq-broadcast__student animate-fade-up">
                  {current?.displayName ?? 'Waiting for the next student…'}
                </p>
              </div>

              <div className="relative flex justify-center">
                <SortingWheel ref={wheel} landed={landed} className={cn('transition-opacity duration-700', landed && 'opacity-40')} />
                {phase === 'reveal' && result && (
                  <HouseReveal houseId={result.houseId} studentName={result.student.displayName.split(' ')[0]} onDismiss={ceremony.finishReveal} />
                )}
              </div>

              <PantherRunner ref={runner} reveal={landed} className="mt-1" />

              <div className="mt-3 flex h-16 items-center justify-center">
                {phase === 'idle' && current && (
                  <button type="button" onClick={ceremony.spin} className="btn btn-gold px-16 py-4 text-lg">
                    Spin
                  </button>
                )}
                {phase === 'spinning' && (
                  <button type="button" onClick={() => void ceremony.stop()} className="btn btn-color px-16 py-4 text-lg" style={{ ['--btn' as string]: '#E8E2D0' }}>
                    Stop
                  </button>
                )}
                {phase === 'stopping' && <p className="font-heading text-sm font-bold uppercase tracking-[0.3em] text-gold/80 animate-pulse">The wheel is deciding…</p>}
                {phase === 'reveal' && (
                  <button type="button" onClick={ceremony.finishReveal} className="btn btn-ghost px-12 py-3.5 text-base">
                    Next student
                  </button>
                )}
                {phase === 'idle' && !current && (
                  <p className="font-heading text-sm uppercase tracking-[0.25em] text-white/40">Students appear here as they check in</p>
                )}
              </div>
              <p className="lq-broadcast__hint">Press the space bar or clicker to spin, stop, and continue.</p>
              {error && <Notice tone="error" className="mt-3 max-w-lg">{error}</Notice>}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
