'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/ceremony.css';
import { HOUSE_IDS, HOUSES, type HouseId } from '../../lib/constants';
import { emptyCounts, pickHouse, WHEEL_STOP_MS, type HouseCounts } from '../../lib/sorting';
import { cn, lighten } from '../../lib/utils';
import { useCeremonySound } from '../../hooks/useCeremonySound';
import { Panther } from '../shared/Panther';
import { HouseReveal } from './HouseReveal';
import { PantherRunner, type PantherRunnerHandle } from './PantherRunner';
import { SortingWheel, type SortingWheelHandle } from './SortingWheel';
import { DenBalance } from './SortLog';
import { CeremonyQueueRail } from './CeremonyQueueRail';

/** Made-up students, so the demo sorts a believable roster without touching any real data. */
const SAMPLE = [
  'Jordan Carter', 'Maya Robinson', 'Devin Brooks', 'Aaliyah Price', 'Marcus Lee',
  'Sofia Nguyen', 'Elijah Turner', 'Priya Patel', 'Noah Williams', 'Zoe Campbell',
  'Isaiah Bennett', 'Camila Flores',
];

type Phase = 'idle' | 'spinning' | 'stopping' | 'reveal';
type Student = { id: string; displayName: string };

const AUTO_STOP_MIN_MS = 3000;
const AUTO_STOP_MAX_MS = 5000;
const REVEAL_PAUSE_MS = 500;
const REVEAL_HOLD_MS = 3000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ADVANCE_KEYS = new Set(['Space', 'Enter', 'ArrowRight', 'PageDown', 'KeyN']);

/**
 * A self-contained, no-login rehearsal of the broadcast feed. It runs the real wheel, the
 * real auto-balance (pickHouse) and the real celebration against a sample roster — nothing
 * is written to Firestore and no real student is sorted. Use it to test the livestream look.
 */
export function BroadcastDemo() {
  const root = useRef<HTMLDivElement>(null);
  const wheel = useRef<SortingWheelHandle>(null);
  const runner = useRef<PantherRunnerHandle>(null);
  const timers = useRef<number[]>([]);
  const winnerRef = useRef<HouseId | null>(null);
  const phaseRef = useRef<Phase>('idle');

  const [queue, setQueue] = useState<Student[]>(() => SAMPLE.map((displayName, i) => ({ id: `demo-${i}`, displayName })));
  const [counts, setCounts] = useState<HouseCounts>(emptyCounts);
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [result, setResult] = useState<{ student: Student; houseId: HouseId } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  useCeremonySound(phase);
  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);
  useEffect(() => clearTimers, [clearTimers]);

  const active = queue[0] ?? null;
  const current = phase !== 'idle' && result ? result.student : active;
  const landed = phase === 'reveal' && result ? result.houseId : null;
  const allSorted = queue.length === 0;

  const finishReveal = useCallback(() => {
    if (phaseRef.current !== 'reveal') return;
    clearTimers();
    runner.current?.reset();
    setResult(null);
    setQueue((q) => q.slice(1)); // drop the student we just sorted; the next one steps up
    setPhase('idle');
  }, [clearTimers, setPhase]);

  const stop = useCallback(async () => {
    const house = winnerRef.current;
    const student = active;
    if (phaseRef.current !== 'spinning' || !house || !student) return;
    clearTimers();
    setPhase('stopping');
    setResult({ student, houseId: house });
    runner.current?.stop();
    await (wheel.current?.stop(house) ?? wait(WHEEL_STOP_MS));
    await wait(REVEAL_PAUSE_MS);
    setCounts((c) => ({ ...c, [house]: c[house] + 1 }));
    setPhase('reveal');
    timers.current.push(window.setTimeout(finishReveal, REVEAL_HOLD_MS + 900));
  }, [active, clearTimers, finishReveal, setPhase]);

  const spin = useCallback(() => {
    if (phaseRef.current !== 'idle' || !active) return;
    winnerRef.current = pickHouse(counts); // auto-balanced, exactly like the real ceremony
    setPhase('spinning');
    wheel.current?.spin();
    runner.current?.run();
    const autoStop = AUTO_STOP_MIN_MS + Math.random() * (AUTO_STOP_MAX_MS - AUTO_STOP_MIN_MS);
    timers.current.push(window.setTimeout(() => void stop(), autoStop));
  }, [active, counts, setPhase, stop]);

  const restart = useCallback(() => {
    clearTimers();
    runner.current?.reset();
    winnerRef.current = null;
    setResult(null);
    setCounts(emptyCounts());
    setQueue(SAMPLE.map((displayName, i) => ({ id: `demo-${i}`, displayName })));
    setPhase('idle');
  }, [clearTimers, setPhase]);

  const advance = useCallback(() => {
    if (phaseRef.current === 'idle') spin();
    else if (phaseRef.current === 'spinning') void stop();
    else if (phaseRef.current === 'reveal') finishReveal();
  }, [spin, stop, finishReveal]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else root.current?.requestFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code === 'KeyF' && !el.closest('input, textarea')) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (!ADVANCE_KEYS.has(e.code)) return;
      if (el.closest('button, input, textarea, select, a')) return;
      e.preventDefault();
      advance();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, toggleFullscreen]);

  const eyebrow =
    phase === 'reveal' ? 'Sorted' : phase === 'spinning' || phase === 'stopping' ? 'Now sorting' : current ? 'Up next' : 'Demo complete';

  return (
    <div ref={root} className="lq-broadcast">
      <header className="lq-broadcast__top">
        <p className="eyebrow">Rehearsal · Demo</p>
        <h1 className="lq-broadcast__title text-gold-gradient">House Sorting Ceremony</h1>
      </header>

      <div className="lq-broadcast__demo-tag">
        <span>Demo — sample students, nothing is saved</span>
        <button type="button" onClick={restart} className="btn btn-ghost btn-sm">Restart</button>
        <button type="button" onClick={toggleFullscreen} className="btn btn-ghost btn-sm">{fullscreen ? 'Exit full screen' : 'Full screen'}</button>
      </div>

      <div className="lq-broadcast__body">
        <aside className="lq-broadcast__rail">
          <DenBalance counts={counts} variant="rail" />
        </aside>

        <aside className="lq-broadcast__rail lq-broadcast__rail--right">
          <CeremonyQueueRail students={queue} currentId={current?.id} />
        </aside>

        <main className="lq-broadcast__stage">
          {allSorted ? (
            <div className="flex flex-col items-center text-center animate-fade-up">
              <p className="eyebrow">The Sorting is complete</p>
              <h2 className="mt-3 font-display text-4xl font-black text-gold-gradient sm:text-6xl">Every student has a house</h2>
              <div className="mt-8 flex flex-wrap items-end justify-center gap-6">
                {HOUSE_IDS.map((id) => (
                  <div key={id} className="flex flex-col items-center">
                    <Panther house={id} glow className="w-28" />
                    <p className="scoreboard mt-1 text-4xl">{counts[id] ?? 0}</p>
                    <p className="font-heading text-xs font-bold uppercase tracking-[0.2em]" style={{ color: lighten(HOUSES[id].color, 0.3) }}>{HOUSES[id].name}</p>
                  </div>
                ))}
              </div>
              <button type="button" onClick={restart} className="btn btn-gold mt-8 px-12 py-3.5">Run it again</button>
            </div>
          ) : (
            <>
              <div className="lq-broadcast__name">
                <p className="eyebrow">{eyebrow}</p>
                <p key={current?.id ?? 'none'} className="lq-broadcast__student animate-fade-up">{current?.displayName ?? '—'}</p>
              </div>

              <div className="relative flex justify-center">
                <SortingWheel ref={wheel} landed={landed} className={cn('transition-opacity duration-700', landed && 'opacity-40')} />
                {phase === 'reveal' && result && (
                  <HouseReveal houseId={result.houseId} studentName={result.student.displayName.split(' ')[0]} onDismiss={finishReveal} />
                )}
              </div>

              <PantherRunner ref={runner} reveal={landed} className="mt-1" />

              <div className="mt-3 flex h-16 items-center justify-center">
                {phase === 'idle' && current && (
                  <button type="button" onClick={spin} className="btn btn-gold px-16 py-4 text-lg">Spin</button>
                )}
                {phase === 'spinning' && (
                  <button type="button" onClick={() => void stop()} className="btn btn-color px-16 py-4 text-lg" style={{ ['--btn' as string]: '#E8E2D0' }}>Stop</button>
                )}
                {phase === 'stopping' && <p className="font-heading text-sm font-bold uppercase tracking-[0.3em] text-gold/80 animate-pulse">The wheel is deciding…</p>}
                {phase === 'reveal' && (
                  <button type="button" onClick={finishReveal} className="btn btn-ghost px-12 py-3.5 text-base">Next student</button>
                )}
              </div>
              <p className="lq-broadcast__hint">Press the space bar or clicker to spin, stop, and continue.</p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
