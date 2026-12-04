'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/ceremony.css';
import { useAuth } from '../../hooks/useAuth';
import { useActiveSeason } from '../../hooks/useSeason';
import { useStudents } from '../../hooks/useStudents';
import { useSorting, type CeremonyPhase, type CeremonyStage } from '../../hooks/useSorting';
import { useCeremonySound } from '../../hooks/useCeremonySound';
import { useCeremonyLive } from '../../hooks/useCeremonyLive';
import { publishCeremonyLive, type LivePhase } from '../../lib/ceremonyLive';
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
 * Broadcast / livestream view of the Sorting Ceremony: one clean full-bleed feed. House tally
 * down the left, the checked-in queue on the right, the chosen student's name + wheel + running
 * panther in the centre.
 *
 * Two modes so a lobby crew can run it on several screens:
 *  - **drive** (admin/faculty): pulls the next checked-in student up automatically, runs the real
 *    auto-balanced sort on the space bar / clicker, and *publishes* each beat to a shared live doc.
 *  - **watch** (the default, and all media/viewer screens): subscribes to that live doc and replays
 *    the exact same wheel + reveal, so the media feed shows precisely what the admin is doing. A
 *    watch screen never drives and never records a sort.
 */
export function BroadcastCeremony() {
  const { role } = useAuth();
  const canDrive = role === 'admin' || role === 'faculty';
  // Default to watching, so opening a screen never seizes control from the admin running the show.
  const [mode, setMode] = useState<'drive' | 'watch'>('watch');
  const driving = mode === 'drive';

  const { season, loading: seasonLoading } = useActiveSeason();
  const { users: students, loading } = useStudents(seasonLoading ? null : season?.id ?? null);

  const root = useRef<HTMLDivElement>(null);
  const wheel = useRef<SortingWheelHandle>(null);
  const runner = useRef<PantherRunnerHandle>(null);
  const stageRef = useRef<CeremonyStage | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  // A passive broadcast screen gets no tap, so the browser blocks ceremony audio until the user
  // enables it once. The driver's own clicks already unlock it, but the button is shown there too.
  const [soundOn, setSoundOn] = useState(false);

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

  // The sorting engine always runs — in watch mode we only read its derived counts/queue (which
  // come straight from the roster), never its phase; the live doc drives the wheel instead.
  const ceremony = useSorting(students, stageRef);
  const { unsorted, counts, log, error, select } = ceremony;

  // A watch screen follows the live doc the driver publishes.
  const live = useCeremonyLive(!driving);

  // ---- The single source of truth for what's on screen, by mode ----
  const phase: CeremonyPhase = driving ? ceremony.phase : ((live?.phase as CeremonyPhase) ?? 'idle');
  const currentId = driving ? ceremony.current?.id ?? null : live?.studentId ?? null;
  const currentName = driving ? ceremony.current?.displayName ?? null : live?.studentName ?? null;
  const landed = phase === 'reveal' ? (driving ? ceremony.result?.houseId ?? null : live?.houseId ?? null) : null;
  const revealName = driving ? ceremony.result?.student.displayName ?? null : live?.studentName ?? null;

  const { unlock } = useCeremonySound(phase);

  const enableSound = () => {
    unlock();
    setSoundOn(true);
  };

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

  // Auto-advance (driver only): when the stage is clear, put the next checked-in student on deck.
  useEffect(() => {
    if (driving && ceremony.phase === 'idle' && !ceremony.current && nextUp) select(nextUp.id);
  }, [driving, ceremony.phase, ceremony.current, nextUp, select]);

  // Driver → publish each beat so mirrors can follow. Includes the landing house from 'stopping'
  // on, so mirrors decelerate onto the same house in step.
  const pubSeq = useRef(0);
  useEffect(() => {
    if (!driving) return;
    pubSeq.current += 1;
    void publishCeremonyLive({
      phase: ceremony.phase as LivePhase,
      studentId: ceremony.current?.id ?? null,
      studentName: ceremony.current?.displayName ?? null,
      houseId: ceremony.result?.houseId ?? null,
      seq: pubSeq.current,
      seasonId: season?.id ?? null,
    });
  }, [driving, ceremony.phase, ceremony.current, ceremony.result, season?.id]);

  // Mirror → replay the wheel + panther on each phase change the driver publishes.
  const lastPhase = useRef<LivePhase | null>(null);
  useEffect(() => {
    if (driving || !live) return;
    if (lastPhase.current === live.phase) return;
    lastPhase.current = live.phase;
    if (live.phase === 'spinning') {
      wheel.current?.spin();
      runner.current?.run();
    } else if (live.phase === 'stopping') {
      runner.current?.stop();
      if (live.houseId) void wheel.current?.stop(live.houseId);
    } else if (live.phase === 'idle') {
      runner.current?.reset();
    }
    // 'reveal': the wheel already landed during 'stopping'; the overlay + `landed` prop show it.
  }, [driving, live]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Space bar / clicker drives the ceremony — but only on the screen that's driving.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !(e.target as HTMLElement).closest('input, textarea')) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (!driving || !ADVANCE_KEYS.has(e.code)) return;
      // A focused button handles its own key press; don't fire twice.
      if ((e.target as HTMLElement).closest('button, input, textarea, select, a')) return;
      e.preventDefault();
      advance();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driving, ceremony]);

  function advance() {
    if (ceremony.phase === 'idle' && ceremony.current) ceremony.spin();
    else if (ceremony.phase === 'spinning') void ceremony.stop();
    else if (ceremony.phase === 'reveal') ceremony.finishReveal();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else root.current?.requestFullscreen?.().catch(() => undefined);
  }

  const allSorted = !loading && !seasonLoading && !!season && unsorted.length === 0;
  const eyebrow =
    phase === 'reveal'
      ? 'Sorted'
      : phase === 'spinning' || phase === 'stopping'
        ? 'Now sorting'
        : currentName
          ? 'Up next'
          : 'Awaiting check-in';

  return (
    <div ref={root} className="lq-broadcast">
      <header className="lq-broadcast__top">
        <p className="eyebrow">{season ? seasonLabel(season) : 'The Sorting'}</p>
        <h1 className="lq-broadcast__title text-gold-gradient">House Sorting Ceremony</h1>
      </header>

      {/* Drive / watch control. Only faculty/admin can take the wheel; everyone else mirrors. */}
      <div className="lq-broadcast__mode">
        {driving ? (
          <>
            <span className="lq-broadcast__mode-dot lq-broadcast__mode-dot--live" />
            <span>You’re driving — the cast mirrors this screen</span>
            <button type="button" onClick={() => setMode('watch')} className="btn btn-ghost btn-sm">Hand off</button>
          </>
        ) : (
          <>
            <span className="lq-broadcast__mode-dot" />
            <span>Mirroring the live ceremony</span>
            {canDrive && (
              <button type="button" onClick={() => setMode('drive')} className="btn btn-gold btn-sm">Drive this screen</button>
            )}
          </>
        )}
        <button
          type="button"
          onClick={enableSound}
          className={cn('btn btn-sm', soundOn ? 'btn-ghost' : 'btn-gold')}
          title="Turn on the ceremony sound for this screen (needed once per screen)"
        >
          {soundOn ? '🔊 Sound on' : '🔊 Enable sound'}
        </button>
      </div>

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
          <CeremonyQueueRail students={present} currentId={currentId} />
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
                <p key={currentId ?? 'none'} className="lq-broadcast__student animate-fade-up">
                  {currentName ?? 'Waiting for the next student…'}
                </p>
              </div>

              <div className="relative flex justify-center">
                <SortingWheel ref={wheel} landed={landed} className={cn('transition-opacity duration-700', landed && 'opacity-40')} />
                {phase === 'reveal' && landed && (
                  <HouseReveal
                    houseId={landed}
                    studentName={(revealName ?? '').split(' ')[0]}
                    onDismiss={driving ? ceremony.finishReveal : () => undefined}
                  />
                )}
              </div>

              <PantherRunner ref={runner} reveal={landed} className="mt-1" />

              <div className="mt-3 flex h-16 items-center justify-center">
                {driving ? (
                  <>
                    {phase === 'idle' && ceremony.current && (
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
                    {phase === 'idle' && !ceremony.current && (
                      <p className="font-heading text-sm uppercase tracking-[0.25em] text-white/40">Students appear here as they check in</p>
                    )}
                  </>
                ) : (
                  <p className="font-heading text-sm uppercase tracking-[0.25em] text-white/40">
                    {currentName ? 'Following the admin’s screen' : 'Waiting for the ceremony to begin'}
                  </p>
                )}
              </div>
              {driving && <p className="lq-broadcast__hint">Press the space bar or clicker to spin, stop, and continue.</p>}
              {error && driving && <Notice tone="error" className="mt-3 max-w-lg">{error}</Notice>}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
