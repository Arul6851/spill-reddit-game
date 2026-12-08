import './index.css';

import { StrictMode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { navigateTo, showLoginPrompt, showToast } from '@devvit/web/client';
import { betterThanPercent, POINTS, rowsOf, simulate } from '../shared/engine';
import type { Outcome } from '../shared/engine';
import { ITEM_ORDER, LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { Hunt, InitResponse, LevelInit, PlayerRecord, PublicDesk, ResultPayload, ShareResponse, SubmitResponse } from '../shared/api';
import { careerOf } from '../shared/career';
import { Board, STEP_MS } from './Board';
import type { BoardMode } from './Board';
import { C, Cookie, Laptop, Notebook, Phone } from './art';
import { CatFace, catMood } from './CatFace';
import type { CatMood } from './CatFace';
import { bestSpill, dayLine, deskName, HINT, huntHeadline, huntLine, napkinsHere, perfectSaves, rarityShort, shortHeadline, took } from './copy';
import { CareerPage, CareerStrip } from './Career';
import { Editor } from './Editor';
import { Home, HomeButton } from './Home';
import { More } from './More';
import { Report } from './Report';
import { Sign } from './Sign';
import { sound } from './sound';

document.documentElement.classList.add('game-lock');

const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

// The 3D desk loads alongside the desk data. Without WebGL, or if it is slow to arrive, the 2D desk is used.
type Board3DType = typeof import('./Board3D').Board3D;
let Board3D: Board3DType | null = null;
function webgl(): boolean {
  const force = new URLSearchParams(window.location.search).get('view');
  if (force === '2d') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}
const board3d: Promise<boolean> = webgl()
  ? import('./Board3D').then(
      (m) => {
        Board3D = m.Board3D;
        return true;
      },
      (err: unknown) => {
        console.error(err);
        return false;
      }
    )
  : Promise.resolve(false);
const within = (ms: number) => new Promise<boolean>((r) => setTimeout(() => r(false), ms));

type Phase = 'loading' | 'error' | 'home' | 'report' | 'intro' | 'place' | 'spill' | 'result' | 'edit' | 'more' | 'career';
type View = 'card' | 'heat' | 'perfect';

function toast(text: string) {
  try {
    showToast(text);
  } catch {
    console.log(`[toast] ${text}`);
  }
}

function login() {
  try {
    showLoginPrompt();
  } catch {
    console.log('[login prompt]');
  }
}

function trickLine(desk: PublicDesk): string | null {
  if (desk.kind === 'two-cups') return 'Two cups today.';
  if (desk.kind === 'late-cup') return `The second cup tips at step ${desk.cup2Start ?? 3}.`;
  return null;
}

// ---------- sound ----------

const subscribeSound = (fn: () => void) => sound.subscribe(fn);
const soundIsOn = () => sound.isOn();

/** Runs `fn` once the sound is running. A browser takes up to a second to start it after the first tap. */
function whenSoundReady(fn: () => void): number {
  let tries = 0;
  const id = window.setInterval(() => {
    tries++;
    if (sound.ready()) {
      window.clearInterval(id);
      fn();
    } else if (tries > 25) window.clearInterval(id);
  }, 80);
  return id;
}

/** What a spill sounds like: a glug per step, each thing as the coffee reaches it, a ding per thing saved. */
function spillSounds(desk: PublicDesk, o: Outcome, later: (ms: number, fn: () => void) => void) {
  sound.mood('spill');
  sound.play('pour');
  for (let s = 1; s <= desk.steps; s++) {
    if (o.wetAt.includes(s)) later((s - 1) * STEP_MS + 40, () => sound.play('glug', 0, s));
  }
  for (const ch of o.lost) {
    let first = 99;
    for (let t = 0; t < desk.grid.length; t++) if (desk.grid[t] === ch && o.wetAt[t]! >= 0) first = Math.min(first, o.wetAt[t]!);
    later(Math.max(0, (first - 1) * STEP_MS + STEP_MS * 0.7), () => sound.play(ch === 'L' ? 'laptopLost' : 'itemLost'));
  }
  if (desk.kind === 'late-cup') {
    const tip = Math.max(0, ((desk.cup2Start ?? 3) - 1) * STEP_MS);
    later(Math.max(0, tip - 450), () => sound.play('paw'));
    later(tip + 120, () => sound.play('cupTip'));
  }
  const end = desk.steps * STEP_MS + 120;
  o.saved.forEach((_, i) => later(end + i * 110, () => sound.play('tick', 0, i)));
}

/** The cat has the last word. */
function outcomeSounds(o: Outcome) {
  sound.mood('calm');
  if (o.lost.length === 0) {
    sound.play('spotless');
    sound.play('hiss', 0.4);
  } else if (o.saved.length === 0) {
    sound.play('totalLoss');
    sound.play('purr', 1.1);
  } else sound.play('fine');
}

export const App = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  /** Which of the post's desks is on screen, and the player's scored result on each. */
  const [level, setLevel] = useState(0);
  const [results, setResults] = useState<(ResultPayload | null)[]>([]);
  /** Desks finished in practice this visit. Logged-out players open the next desk this way. */
  const [tried, setTried] = useState<boolean[]>([]);
  /** The player's record as of the last answer from the server, and the points the last spill earned. */
  const [record, setRecord] = useState<PlayerRecord | null>(null);
  const [gain, setGain] = useState<{ level: number; gained: number } | null>(null);
  /** The cat's mood while the coffee runs: it brightens when the first thing gets wet. */
  const [watching, setWatching] = useState<CatMood>('pleased');
  const [napkins, setNapkins] = useState<number[]>([]);
  const [shown, setShown] = useState<Outcome | null>(null);
  const [animate, setAnimate] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [practice, setPractice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [view, setView] = useState<View>('card');
  const [pulse, setPulse] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [use3D, setUse3D] = useState(false);
  /** Where More desks, the career page and the desk editor go back to: the screen they were opened from. */
  const [backTo, setBackTo] = useState<'home' | 'report' | 'result'>('home');
  const busy = useRef(false);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  /** Puts desk `i` on screen: its result card if the hunt there is over, the desk with the last spill's napkins down if it is under way, else a fresh desk. */
  const openLevel = useCallback(
    (i: number, r: ResultPayload | null, desk: PublicDesk) => {
      clearTimers();
      setLevel(i);
      setPractice(false);
      setSaveError(null);
      setView('card');
      setAnimate(false);
      if (r && r.hunt.done) {
        // The finished card draws the last spill: on a spotless desk, the one that saved everything.
        setNapkins(r.lastNapkins);
        setShown(simulate(desk, r.lastNapkins));
        setPhase('result');
        sound.mood('calm');
      } else if (r) {
        // As after "Spill again": the napkins stay where the last spill had them, ready to move.
        setNapkins(r.lastNapkins);
        setShown(null);
        setPhase('place');
        sound.mood('desk');
      } else {
        setNapkins([]);
        setShown(null);
        setPhase(reducedMotion ? 'place' : 'intro');
        sound.mood('desk');
      }
    },
    [clearTimers]
  );

  // The game opens on the home screen, whose button plays the first desk not finished. A player who has
  // finished every desk here opens on the results instead, as a daily game does for someone back for more.
  const applyInit = useCallback((data: InitResponse) => {
    setInit(data);
    setResults(data.levels.map((l) => l.result));
    setRecord(data.record);
    setPhase(data.loggedIn && data.levels.every((l) => l.result?.hunt.done) ? 'report' : 'home');
    sound.mood('calm');
  }, []);

  const load = useCallback(() => {
    getInit().then(
      async (data) => {
        const ready = await Promise.race([board3d, within(1500)]);
        setUse3D(ready && Board3D !== null);
        applyInit(data);
      },
      (err: unknown) => {
        console.error(err);
        setPhase('error');
      }
    );
  }, [applyInit]);

  useEffect(load, [load]);

  // The opening beat: the paw comes in, the cat says so, the cup goes over.
  useEffect(() => {
    if (phase !== 'intro') return;
    const ids = [
      window.setTimeout(() => sound.play('paw'), 80),
      window.setTimeout(() => sound.play('meow'), 300),
      window.setTimeout(() => sound.play('cupTip'), 580),
      window.setTimeout(() => sound.play('pour'), 760),
      window.setTimeout(() => setPhase('place'), 1550),
    ];
    return () => ids.forEach(clearTimeout);
  }, [phase, level]);

  // Browsers hold sound back until the first tap, and that tap starts it. The opening on a desk always follows a tap on the home screen, so the cat is heard.
  useEffect(() => {
    const onGesture = () => sound.unlock();
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture);
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  if (phase === 'loading' || (!init && phase !== 'error')) {
    return (
      <div className="grid h-[100dvh] place-items-center">
        <p className="display text-[18px] opacity-70">Setting up the desk</p>
      </div>
    );
  }
  if (phase === 'error' || !init) {
    return (
      <div className="grid h-[100dvh] place-items-center px-6 text-center">
        <div>
          <p className="display text-[20px]">Could not load the desk.</p>
          <button
            className="btn btn-secondary mt-4"
            onClick={() => {
              setPhase('loading');
              load();
            }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  /** Back from More desks, the career page or the desk editor, to the screen it was opened from. */
  const goBack = () => {
    if (backTo !== 'result') sound.mood('calm');
    setPhase(backTo);
  };
  /** Opens one of those pages, remembering the way back. */
  const openPage = (p: 'more' | 'career' | 'edit') => {
    sound.play('tap');
    if (phase === 'home' || phase === 'report' || phase === 'result') setBackTo(phase);
    setPhase(p);
  };

  if (phase === 'edit') {
    return <Editor onBack={goBack} madeUrl={init.madeToday} onPosted={(url) => setInit((d) => (d ? { ...d, madeToday: url } : d))} />;
  }

  // Making a desk is for logged-in players who have played a desk here. "Your desk" is the first desk of the day, so a desk the player made is "the desk you made".
  const makeLabel = init.loggedIn && results.some(Boolean) ? (init.madeToday ? 'The desk you made' : 'Make a desk') : null;
  // Once today's desk is made, the link opens its post: the editor only knows the post's link, not the desk.
  const madeUrl = init.madeToday;
  const showMade = () => {
    if (!madeUrl) return;
    try {
      navigateTo(madeUrl);
    } catch {
      window.open(madeUrl, '_blank');
    }
  };
  if (phase === 'career' && record) {
    return <CareerPage record={record} results={results} daily={init.kind === 'daily'} onBack={goBack} />;
  }
  if (phase === 'more') {
    return <More onBack={goBack} makeLabel={makeLabel} onMake={() => (madeUrl ? showMade() : setPhase('edit'))} />;
  }

  const levels = init.levels;
  const current: LevelInit = levels[level] ?? levels[0]!;
  const desk = current.desk;
  const result = results[level] ?? null;
  const canPlace = phase === 'place';
  /** A desk opens once the one before it is done: scored when logged in, practised when not. */
  const isOpen = (i: number) => i === 0 || Boolean(results[i - 1]) || (!init.loggedIn && Boolean(tried[i - 1]));
  const nextLevel = level + 1 < levels.length && !results[level + 1]?.hunt.done ? level + 1 : -1;
  /** Logged in, with spills left on this desk, every spill goes to the server and counts: this is the number of the next one. Zero in practice. */
  const spillNo = init.loggedIn && !practice && !result?.hunt.done ? (result?.hunt.spills ?? 0) + 1 : 0;

  /** Opens desk `i` from the home screen: the paw's opening on a fresh desk, the result card on a finished one. */
  const enterDesk = (i: number) => {
    if (busy.current || !isOpen(i)) return;
    sound.play('tap');
    openLevel(i, results[i] ?? null, levels[i]!.desk);
  };
  /** Where the game opens: the results once every desk here is done (logged in), else the home screen. */
  const landing: 'home' | 'report' = init.loggedIn && results.every((r) => r?.hunt.done) ? 'report' : 'home';
  /** Home from a desk, at any moment but the spill: to where the game opens. */
  const goHome = () => {
    if (phase === 'spill' || busy.current) return;
    sound.play('tap');
    clearTimers();
    setView('card');
    setPhase(landing);
    sound.mood('calm');
  };
  const showReport = () => {
    sound.play('tap');
    setPhase('report');
  };

  if (phase === 'home') {
    return <Home init={init} results={results} tried={tried} isOpen={isOpen} corner={<SoundButton />} onPlay={enterDesk} onResults={showReport} onLogin={login} />;
  }
  if (phase === 'report') {
    return (
      <Report
        init={init}
        results={results}
        isOpen={isOpen}
        record={record}
        onBack={() => {
          sound.play('tap');
          setPhase('home');
        }}
        onDesk={enterDesk}
        onMore={() => openPage('more')}
        onCareer={() => openPage('career')}
        make={makeLabel ? { label: makeLabel, go: () => (madeUrl ? showMade() : openPage('edit')) } : null}
      />
    );
  }

  const storeResult = (i: number, r: ResultPayload) => {
    setResults((rs) => rs.map((x, k) => (k === i ? r : x)));
    setRecord(r.record);
    if (r.gained > 0) {
      setGain({ level: i, gained: r.gained });
      // A promotion gets its own chime, after the cat has had its say.
      if (careerOf(r.record.points).rung > careerOf(r.record.points - r.gained).rung) later(1700, () => sound.play('unlock'));
    }
  };

  /** Puts the stored result back on screen after practice, the heatmap or the perfect save. It is already stored: storing it again would put back the record as it was when it arrived. */
  function showOfficial(r: ResultPayload) {
    clearTimers();
    const drawn = r.hunt.done ? r.lastNapkins : r.napkins;
    setNapkins(drawn);
    setShown(r.hunt.done ? simulate(desk, drawn) : r.outcome);
    setAnimate(false);
    setPractice(false);
    setView('card');
    setPhase('result');
  }

  const pickLevel = (i: number) => {
    if (i === level || phase === 'spill' || busy.current || !isOpen(i)) return;
    sound.play(results[i] ? 'tap' : 'unlock');
    openLevel(i, results[i] ?? null, levels[i]!.desk);
  };

  const onTile = (t: number) => {
    if (!canPlace || desk.grid[t] !== '.') return;
    if (napkins.includes(t)) sound.play('lift');
    else if (napkins.length >= desk.napkins) sound.play('nope');
    else sound.play('napkin');
    setNapkins((prev) => {
      if (prev.includes(t)) return prev.filter((x) => x !== t);
      if (prev.length >= desk.napkins) {
        setPulse((p) => p + 1);
        return prev;
      }
      return [...prev, t];
    });
  };

  const spill = async () => {
    if (!canPlace || busy.current) return;
    if (napkins.length < desk.napkins) {
      sound.play('nope');
      setPulse((p) => p + 1);
      return;
    }
    busy.current = true;
    const at = level;
    const layout = [...napkins];
    const o = simulate(desk, layout);
    setShown(o);
    setAnimate(!reducedMotion);
    setRunKey((k) => k + 1);
    setPhase('spill');
    setSaveError(null);
    if (!reducedMotion) spillSounds(desk, o, later);
    // The cat watches: smug from the moment something gets wet, uneasy if nothing has by the last steps.
    setWatching('pleased');
    let firstLoss = 99;
    for (let t = 0; t < desk.grid.length; t++) if ('LPNC'.includes(desk.grid[t]!) && o.wetAt[t]! >= 0) firstLoss = Math.min(firstLoss, o.wetAt[t]!);
    if (firstLoss < 99) later(Math.max(0, (firstLoss - 1) * STEP_MS + STEP_MS * 0.7), () => setWatching('smug'));
    else later(desk.steps * STEP_MS * 0.6, () => setWatching('grumpy'));
    const scored = init.loggedIn && !practice && (!result || !result.hunt.done);
    const waitForSpill = new Promise((r) => setTimeout(r, reducedMotion ? 0 : desk.steps * STEP_MS + 900));
    if (!scored) {
      await waitForSpill;
      setTried((ts) => {
        const next = [...ts];
        next[at] = true;
        return next;
      });
      outcomeSounds(o);
      setView('card');
      setPhase('result');
      busy.current = false;
      return;
    }
    const submit = submitLayout(layout, at);
    const [out] = await Promise.all([submit, waitForSpill]);
    if (out.type === 'result') {
      storeResult(at, out.result);
      setShown((cur) => cur ?? out.result.outcome);
      outcomeSounds(o);
    } else {
      setSaveError(out.message);
      outcomeSounds(o);
    }
    setView('card');
    setPhase('result');
    busy.current = false;
  };

  const retrySave = async () => {
    if (busy.current) return;
    busy.current = true;
    const out = await submitLayout(napkins, level);
    if (out.type === 'result') {
      setSaveError(null);
      storeResult(level, out.result);
    } else setSaveError(out.message);
    busy.current = false;
  };

  /** Another spill at the same desk: the napkins stay where they were, ready to move. */
  const tryAgain = () => {
    sound.play('tap');
    sound.mood('desk');
    setShown(null);
    setAnimate(false);
    setView('card');
    setPhase('place');
  };

  const practiceAgain = () => {
    sound.play('tap');
    sound.mood('desk');
    setPractice(true);
    setNapkins([]);
    setShown(null);
    setAnimate(false);
    setView('card');
    setPhase('place');
  };

  const back = () => {
    if (!result) return;
    sound.play('tap');
    showOfficial(result);
  };

  // The perfect save: napkins go down one by one, then the coffee runs out of road.
  const watchPerfect = () => {
    if (!result) return;
    clearTimers();
    const best = result.bestLayout;
    setView('perfect');
    setShown(null);
    setNapkins([]);
    setAnimate(false);
    best.forEach((_, i) =>
      later(250 + i * 240, () => {
        sound.play('napkin');
        setNapkins(best.slice(0, i + 1));
      })
    );
    later(350 + best.length * 240, () => {
      const o = simulate(desk, best);
      setShown(o);
      setAnimate(!reducedMotion);
      setRunKey((k) => k + 1);
      if (!reducedMotion) {
        spillSounds(desk, o, later);
        later(desk.steps * STEP_MS + 700, () => sound.mood('calm'));
      }
    });
  };

  const share = async () => {
    if (sharing) return;
    sound.play('tap');
    setSharing(true);
    const at = level;
    try {
      const res = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ level: at }) });
      const data = (await res.json()) as ShareResponse;
      if (data.type === 'shared') {
        setResults((rs) => rs.map((x, k) => (k === at && x ? { ...x, shared: true } : x)));
        toast('Shared under the results comment.');
      } else toast(data.message);
    } catch {
      toast('Could not post your result. Try again.');
    }
    setSharing(false);
  };

  // What the board shows.
  let mode: BoardMode = { kind: 'play' };
  if (phase === 'intro') mode = { kind: 'intro' };
  else if (shown && view !== 'heat') mode = { kind: 'spill', wetAt: shown.wetAt, animate, lost: shown.lost, saved: shown.saved };
  const boardNapkins = view === 'heat' ? [] : napkins;

  // The one line of help shows before a new player's very first spill.
  const showHint = init.firstVisit && level === 0 && !practice && !result && (phase === 'intro' || phase === 'place' || phase === 'spill');
  const trick = trickLine(desk);
  const isPractice = practice || !init.loggedIn;
  const settled = phase === 'result';
  const isToday = init.kind === 'daily' && init.day >= init.today;
  const next = nextLevel !== -1 && isOpen(nextLevel) ? { name: LEVEL_NAMES[nextLevel] ?? 'the next desk', go: () => pickLevel(nextLevel) } : null;
  /** The finished desk's card is up: its verdict is stamped over the desk. */
  const finished = phase === 'result' && view === 'card' && Boolean(shown) && !isPractice && !saveError && result?.hunt.done === true;
  const won = Boolean(result?.hunt.solvedAt);
  // The cat at the far edge of the desk. On the hunt and practice cards it is beside the headline instead.
  const cat: CatMood | null =
    phase === 'spill'
      ? watching
      : phase === 'result'
        ? finished
          ? won
            ? 'furious'
            : 'smug'
          : view === 'card' || !shown
            ? null
            : catMood(shown)
        : napkins.length >= desk.napkins
          ? 'grumpy'
          : 'pleased';
  const boardProps = {
    desk,
    cat,
    napkins: boardNapkins,
    mode,
    runKey,
    heat: view === 'heat' ? (result?.heat ?? null) : null,
    heatPlayers: result?.today.players,
    heatMine: result?.napkins,
    interactive: canPlace,
    onTile,
    onSkipIntro: () => setPhase('place'),
  };

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col">
      <header className="px-4 pb-1 pt-3">
        <div className="flex items-center gap-2">
          <HomeButton onClick={goHome} disabled={phase === 'spill'} />
          <h1 className={`display min-w-0 flex-1 truncate leading-tight ${settled ? 'text-[19px]' : 'text-[22px]'}`}>{deskName(init, level)}</h1>
          <SoundButton />
        </div>
        {!settled && (
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <p className="min-w-0 pt-0.5 text-[14px] leading-snug opacity-80">
              {/* A bigger desk names its napkins until its first spill: the pitch promised four. */}
              {level > 0 && spillNo <= 1 ? (
                <span className="block">{napkinsHere(desk.napkins)}</span>
              ) : (
                spillNo > 0 && <span className="block">{`Spill ${spillNo} of ${MAX_SPILLS}.`}</span>
              )}
              Coffee spreads {desk.steps} steps.{trick ? ` ${trick}` : ''}
            </p>
            <Pips total={desk.napkins} left={desk.napkins - napkins.length} pulse={pulse} dim={phase === 'spill'} />
          </div>
        )}
        {showHint && <p className="mt-1.5 text-[14px] leading-snug">{HINT}</p>}
        {isPractice && (phase === 'place' || phase === 'spill') && (
          <p className="mt-1.5 text-[14px] leading-snug">
            {init.loggedIn ? (
              'Practice round. Your result is already in.'
            ) : (
              <>
                Practice round.{' '}
                <button className="underline underline-offset-2" onClick={login}>
                  Log in to make it count.
                </button>
              </>
            )}
          </p>
        )}
      </header>

      {use3D && Board3D ? (
        <main className="board-area min-h-0 flex-1 py-1">
          <Board3D key={desk.id} {...boardProps} onFail={() => setUse3D(false)} />
          {finished && <DeskStamp key={`${desk.id}-stamp`} won={won} />}
        </main>
      ) : (
        <main className="board-area min-h-0 flex-1 px-3 py-1">
          <div className="board-fit" style={{ ['--board-h' as string]: rowsOf(desk.grid) * 100 + 62 }}>
            <Board key={desk.id} {...boardProps} />
          </div>
          {finished && <DeskStamp key={`${desk.id}-stamp`} won={won} />}
        </main>
      )}

      {phase === 'result' && shown && view === 'card' ? (
        isPractice || !result || saveError ? (
          <PracticeCard
            outcome={shown}
            level={current}
            result={result}
            loggedIn={init.loggedIn}
            saveError={saveError}
            next={next}
            onMore={() => openPage('more')}
            onRetry={() => void retrySave()}
            onPractice={practiceAgain}
            onBack={back}
          />
        ) : !result.hunt.done ? (
          <HuntCard
            outcome={shown}
            level={current}
            hunt={result.hunt}
            next={next}
            onAgain={tryAgain}
            onMore={() => openPage('more')}
          />
        ) : (
          <ResultCard
            result={result}
            first={level === 0}
            isToday={isToday}
            dayTotal={dayLine(results)}
            career={record ? { total: record.points, gained: gain?.level === level ? gain.gained : 0, streak: record.streak } : null}
            onCareer={() => openPage('career')}
            next={next}
            onHome={goHome}
            sharing={sharing}
            makeLabel={makeLabel}
            onMake={() => (madeUrl ? showMade() : openPage('edit'))}
            onMore={() => openPage('more')}
            onHeat={() => {
              sound.play('tap');
              setView('heat');
            }}
            onPerfect={watchPerfect}
            onPractice={practiceAgain}
            onShare={() => void share()}
          />
        )
      ) : phase === 'result' && view !== 'card' ? (
        <footer className="sheet border-t-[2.5px] border-ink bg-napkin px-4 pb-4 pt-3">
          <p className="display text-[18px]">{view === 'heat' ? 'Where everyone put napkins' : 'The perfect save'}</p>
          <p className="mt-0.5 text-[14px] opacity-80">
            {view === 'heat'
              ? `The share of players who put a napkin on each tile. Yours are outlined.`
              : `One of ${result?.rarity.bestCount ?? 0} layouts that save everything.`}
          </p>
          <button className="btn btn-secondary mt-3 w-full" onClick={back}>
            Back to your result
          </button>
        </footer>
      ) : (
        <footer className="flex gap-3 px-4 pb-4 pt-2">
          <button
            className="btn btn-secondary flex-1 text-[16px]"
            onClick={() => {
              sound.play('lift');
              setNapkins([]);
            }}
            disabled={!canPlace || napkins.length === 0}
          >
            Clear napkins
          </button>
          <button className="btn btn-primary flex-[1.35] text-[18px]" onClick={() => void spill()} disabled={!canPlace}>
            {phase === 'spill' ? 'Spilling' : 'Let it spill'}
          </button>
        </footer>
      )}
    </div>
  );
};

async function getInit(): Promise<InitResponse> {
  const res = await fetch('/api/init');
  const data = (await res.json()) as InitResponse;
  if (!res.ok || data.type !== 'init') throw new Error('init failed');
  return data;
}

async function submitLayout(napkins: number[], level: number): Promise<SubmitResponse> {
  try {
    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ napkins, level }),
    });
    return (await res.json()) as SubmitResponse;
  } catch {
    return { type: 'error', message: 'Could not save your spill. Check your connection and try again.' };
  }
}

/** The speaker in the corner. Music and effects go on and off together, and the choice is remembered. */
function SoundButton() {
  const on = useSyncExternalStore(subscribeSound, soundIsOn);
  return (
    <button
      type="button"
      className="sound-btn"
      aria-label={on ? 'Turn the sound off' : 'Turn the sound on'}
      aria-pressed={on}
      onClick={() => {
        sound.setOn(!on);
        sound.unlock();
        if (!on) whenSoundReady(() => sound.play('tick', 0, 2));
      }}
    >
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke={C.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3.5 10.2h3.6l5.4-4.4v14.4l-5.4-4.4H3.5z" fill={on ? C.paw : C.napkin} />
        {on ? (
          <>
            <path d="M16.4 9.6a4.6 4.6 0 0 1 0 6.8" />
            <path d="M19.4 6.8a8.6 8.6 0 0 1 0 12.4" />
          </>
        ) : (
          <path d="M16.6 10.2l5.6 5.6M22.2 10.2l-5.6 5.6" />
        )}
      </svg>
    </button>
  );
}

function Pips({ total, left, pulse, dim }: { total: number; left: number; pulse: number; dim: boolean }) {
  return (
    <div key={pulse} className={`pips flex shrink-0 gap-1.5 ${pulse ? 'pulse' : ''}`} style={{ opacity: dim ? 0.45 : 1 }} aria-label={`${left} of ${total} napkins left`} role="img">
      {Array.from({ length: total }, (_, i) => {
        const full = i < left;
        return (
          <svg key={i} width="22" height="24" viewBox="0 0 22 24" aria-hidden="true">
            {full && <rect x="2" y="5" width="18" height="18" rx="5" fill={C.edge} opacity="0.6" />}
            <rect x="2" y="2" width="18" height="18" rx="5" fill={full ? C.napkin : 'none'} stroke={C.ink} strokeWidth="2" strokeDasharray={full ? undefined : '3.2 3'} />
            {full && <path d="M12.5 2.6h3a4 4 0 0 1 4 4v3z" fill={C.ink} opacity="0.13" />}
          </svg>
        );
      })}
    </div>
  );
}

/** The score, big, with its unit under it: "8" over "of 11", or "2" over "spills". */
function Score({ value, unit }: { value: number; unit: string }) {
  return (
    <p className="display flex shrink-0 flex-col items-center leading-none" aria-label={`${value} ${unit}`}>
      <span className="text-[44px]">{value}</span>
      <span className="mt-0.5 text-[15px] opacity-80">{unit}</span>
    </p>
  );
}

/** A few short lines beside the squares. The first is in the display face. */
function Stats({ lines }: { lines: (string | null | false | undefined)[] }) {
  const shown = lines.filter((l): l is string => Boolean(l));
  return (
    <div className="min-w-0 flex-1">
      {shown.map((l, i) => (
        <p key={i} className={i === 0 ? 'display text-[15.5px] leading-tight' : 'mt-0.5 text-[14px] leading-tight opacity-85'}>
          {l}
        </p>
      ))}
    </div>
  );
}

type Next = { name: string; go: () => void } | null;

/** The result in a few words, and the cat's face saying the same thing. */
function Headline({ text, mood }: { text: string; mood: CatMood }) {
  return (
    <div className="flex items-center gap-3">
      <h2 className="display min-w-0 flex-1 text-[23px] leading-[1.15]">{text}</h2>
      <CatFace mood={mood} />
    </div>
  );
}

/** The verdict on a finished desk, inked over the desk itself with a rubber stamp. */
function DeskStamp({ won }: { won: boolean }) {
  return (
    <div className="desk-stamp" aria-hidden="true">
      <span className={`stamp display ${won ? 'stamp-saved' : 'stamp-lost'}`}>{won ? 'Spotless' : 'Cat wins'}</span>
    </div>
  );
}

const rowScore = (row: string) => [...row].reduce((n, ch) => n + (POINTS[ch] ?? 0), 0);

/** One thing on the desk, drawn small with the desk's own art, over its column of squares. */
function ItemIcon({ ch }: { ch: string }) {
  return (
    <svg width="17" height="17" viewBox="0 0 100 100" aria-hidden="true" className="mb-[2px]">
      {ch === 'L' ? (
        <g transform="translate(0 27) scale(0.5)">
          <Laptop x={0} y={0} />
        </g>
      ) : ch === 'P' ? (
        <Phone x={0} y={-2} />
      ) : ch === 'N' ? (
        <Notebook x={0} y={-2} />
      ) : (
        <Cookie x={0} y={-6} />
      )}
    </svg>
  );
}

/** One row of four squares per spill: filled for a thing that stayed dry, under the laptop, phone, notebook and cookie. */
function Squares({ rows }: { rows: string[] }) {
  const said = rows.map((row, i) => `spill ${i + 1} saved ${rowScore(row)}`).join(', ');
  // Four or more rows get smaller squares, so the card leaves the desk room.
  const small = rows.length > 3;
  return (
    <div className={`grid shrink-0 grid-cols-[repeat(4,17px)] justify-items-center ${small ? 'gap-y-[2px]' : 'gap-y-[3px]'}`} role="img" aria-label={`What each spill saved: ${said}`}>
      {ITEM_ORDER.map((ch) => (
        <ItemIcon key={ch} ch={ch} />
      ))}
      {rows.flatMap((row, i) =>
        ITEM_ORDER.map((ch) => (
          <span
            key={`${i}${ch}`}
            className={small ? 'h-[10px] w-[10px] rounded-[3px]' : 'h-[12px] w-[12px] rounded-[3.5px]'}
            style={row.includes(ch) ? { background: C.saved } : { boxShadow: `inset 0 0 0 ${small ? 1.8 : 2}px ${C.lost}`, opacity: 0.6 }}
          />
        ))
      )}
    </div>
  );
}

/** After a spill that left something wet, with spills to spare: what it saved, and another go. */
function HuntCard(props: { outcome: Outcome; level: LevelInit; hunt: Hunt; next: Next; onAgain: () => void; onMore: () => void }) {
  const o = props.outcome;
  const { hist, total, bestCount } = props.level.odds;
  const left = MAX_SPILLS - props.hunt.spills;
  return (
    <section className="sheet result-card slip px-4 pb-2" aria-live="polite">
      <Headline text={shortHeadline(o)} mood={catMood(o)} />
      <div className="mt-1.5 flex items-center gap-3.5">
        <Score value={o.score} unit={`of ${o.maxScore}`} />
        <Squares rows={props.hunt.rows} />
        <Stats lines={[`${left} ${left === 1 ? 'spill' : 'spills'} left`, rarityShort(o.score, o.maxScore, betterThanPercent(hist, total, o.score), bestCount)]} />
      </div>
      <div className={`mt-3 grid gap-2.5 ${props.next ? 'grid-cols-2' : ''}`}>
        {props.next && (
          <button className="btn btn-secondary text-[15px] leading-tight" onClick={props.next.go}>
            Next: {props.next.name}
          </button>
        )}
        <button className="btn btn-primary text-[16px]" onClick={props.onAgain}>
          Spill again
        </button>
      </div>
      <div className="flex justify-center">
        <button className="btn-quiet text-[14.5px]" onClick={props.onMore}>
          More desks
        </button>
      </div>
    </section>
  );
}

function ResultCard(props: {
  result: ResultPayload;
  /** The first desk of the post: the one the sign and the streak count. */
  first: boolean;
  /** Today's daily post, as opposed to a player's desk or an old one. */
  isToday: boolean;
  /** The day's score over every desk played, once there is more than one. */
  dayTotal: string | null;
  /** The player's career points, and those the spill that finished this desk earned. */
  career: { total: number; gained: number; streak: number } | null;
  onCareer: () => void;
  /** The next desk of the day, while the player has not scored it. */
  next: Next;
  /** With no next desk, the main button goes home. */
  onHome: () => void;
  sharing: boolean;
  makeLabel: string | null;
  onMake: () => void;
  onMore: () => void;
  onHeat: () => void;
  onPerfect: () => void;
  onPractice: () => void;
  onShare: () => void;
}) {
  const { result: r, next } = props;
  const o = r.outcome;
  const h = r.hunt;
  const solved = h.solvedAt;
  return (
    <section className="sheet result-card slip max-h-[calc(100dvh-108px)] overflow-y-auto px-4 pb-2" aria-live="polite">
      {/* The verdict is stamped over the desk; this says it for screen readers. */}
      <h2 className="sr-only">{huntHeadline(h)}</h2>
      <div className="flex items-center gap-3.5">
        <Score value={h.spills} unit={h.spills === 1 ? 'spill' : 'spills'} />
        <Squares rows={h.rows} />
        <Stats
          lines={[
            huntLine(h, props.isToday),
            solved ? perfectSaves(r.rarity.bestCount) : bestSpill(Math.max(...h.rows.map(rowScore)), o.maxScore),
            solved && solved > 1 && h.ms ? took(h.ms) : null,
          ]}
        />
      </div>
      {props.first ? (
        <div className="mt-3">
          <Sign days={r.sign.daysSince} note={`${r.today.laptopPercent}% saved it ${props.isToday ? 'today' : 'on this desk'}`} compact />
        </div>
      ) : (
        props.dayTotal && <p className="display mt-2.5 text-[16px] leading-snug">{props.dayTotal}</p>
      )}
      {props.career && (
        <div className="mt-2.5">
          <CareerStrip total={props.career.total} gained={props.career.gained} streak={props.career.streak} onOpen={props.onCareer} />
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn btn-secondary btn-card" onClick={props.onHeat} aria-label="Where everyone put napkins">
          Everyone's napkins
        </button>
        <button className="btn btn-secondary btn-card" onClick={props.onPerfect} aria-label="Watch the perfect save">
          Perfect save
        </button>
        <button className="btn btn-secondary btn-card" onClick={props.onShare} disabled={r.shared || props.sharing} aria-label={r.shared ? 'Shared' : 'Share your result as a reply under the pinned results comment'}>
          {r.shared ? 'Shared' : props.sharing ? 'Sharing' : 'Share in comments'}
        </button>
        {next ? (
          <button className="btn btn-primary btn-card" onClick={next.go}>
            Next: {next.name}
          </button>
        ) : (
          <button className="btn btn-primary btn-card" onClick={props.onHome}>
            Home
          </button>
        )}
      </div>
      <div className="flex justify-center gap-5">
        <button className="btn-quiet text-[14.5px]" onClick={props.onPractice}>
          Practice
        </button>
        {props.makeLabel && (
          <button className="btn-quiet text-[14.5px]" onClick={props.onMake}>
            {props.makeLabel}
          </button>
        )}
        <button className="btn-quiet text-[14.5px]" onClick={props.onMore}>
          More desks
        </button>
      </div>
    </section>
  );
}

function PracticeCard(props: {
  outcome: Outcome;
  level: LevelInit;
  result: ResultPayload | null;
  loggedIn: boolean;
  saveError: string | null;
  next: Next;
  onMore: () => void;
  onRetry: () => void;
  onPractice: () => void;
  onBack: () => void;
}) {
  const o = props.outcome;
  const r = props.result;
  // How rare the score is comes from the desk's counts. They say nothing about where the napkins go.
  const { hist, total, bestCount } = props.level.odds;
  return (
    <section className="sheet result-card slip px-4 pb-2" aria-live="polite">
      <Headline text={shortHeadline(o)} mood={catMood(o)} />
      <div className="mt-1.5 flex items-center gap-3.5">
        <Score value={o.score} unit={`of ${o.maxScore}`} />
        <Stats lines={[props.saveError ? null : props.loggedIn ? 'Practice round' : 'Practice round, not saved', rarityShort(o.score, o.maxScore, betterThanPercent(hist, total, o.score), bestCount)]} />
      </div>
      {props.saveError && (
        <p className="mt-2 text-[15px] leading-snug" style={{ color: C.lost }}>
          {props.saveError}
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {props.saveError ? (
          <button className="btn btn-primary text-[15px]" onClick={props.onRetry}>
            Save my spill
          </button>
        ) : (
          <button className="btn btn-secondary text-[15px]" onClick={props.onPractice}>
            Practice again
          </button>
        )}
        {r ? (
          <button className="btn btn-primary text-[15px] leading-tight" onClick={props.onBack}>
            Back to your result
          </button>
        ) : props.next && !props.saveError ? (
          <button className="btn btn-primary text-[15px] leading-tight" onClick={props.next.go}>
            Next: {props.next.name}
          </button>
        ) : !props.loggedIn ? (
          <button className="btn btn-primary text-[15px] leading-tight" onClick={login}>
            Log in to make it count
          </button>
        ) : null}
      </div>
      <div className="flex justify-center gap-5">
        {!props.loggedIn && (props.next || r) && (
          <button className="btn-quiet text-[14.5px]" onClick={login}>
            Log in to make it count
          </button>
        )}
        <button className="btn-quiet text-[14.5px]" onClick={props.onMore}>
          More desks
        </button>
      </div>
    </section>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
