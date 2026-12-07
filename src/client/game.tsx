import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { showLoginPrompt, showToast } from '@devvit/web/client';
import { betterThanPercent, simulate, solve } from '../shared/engine';
import type { Outcome } from '../shared/engine';
import type { InitResponse, PublicDesk, ResultPayload, ShareResponse, SubmitResponse } from '../shared/api';
import { Board, STEP_MS } from './Board';
import type { BoardMode } from './Board';
import { C } from './art';
import { deskTitle, HINT, headline, playersLine, rarityLine } from './copy';
import { Editor } from './Editor';
import { Sign } from './Sign';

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

type Phase = 'loading' | 'error' | 'intro' | 'place' | 'spill' | 'result' | 'edit';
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

export const App = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [napkins, setNapkins] = useState<number[]>([]);
  const [shown, setShown] = useState<Outcome | null>(null);
  const [animate, setAnimate] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [result, setResult] = useState<ResultPayload | null>(null);
  const [practice, setPractice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [view, setView] = useState<View>('card');
  const [pulse, setPulse] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [use3D, setUse3D] = useState(false);
  const busy = useRef(false);
  const timers = useRef<number[]>([]);

  const applyInit = useCallback((data: InitResponse) => {
    setInit(data);
    if (data.result) {
      setResult(data.result);
      setNapkins(data.result.napkins);
      setShown(data.result.outcome);
      setPhase('result');
    } else setPhase(reducedMotion ? 'place' : 'intro');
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

  useEffect(() => {
    if (phase !== 'intro') return;
    const t = setTimeout(() => setPhase('place'), 1550);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function clearTimers() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }

  function showOfficial(r: ResultPayload) {
    clearTimers();
    setResult(r);
    setNapkins(r.napkins);
    setShown(r.outcome);
    setAnimate(false);
    setPractice(false);
    setView('card');
    setPhase('result');
  }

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

  if (phase === 'edit') {
    return <Editor onBack={() => setPhase('result')} madeUrl={init.madeToday} onPosted={(url) => setInit((d) => (d ? { ...d, madeToday: url } : d))} />;
  }

  const desk = init.desk;
  const canPlace = phase === 'place';

  const onTile = (t: number) => {
    if (!canPlace || desk.grid[t] !== '.') return;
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
      setPulse((p) => p + 1);
      return;
    }
    busy.current = true;
    const layout = [...napkins];
    const o = simulate(desk, layout);
    setShown(o);
    setAnimate(!reducedMotion);
    setRunKey((k) => k + 1);
    setPhase('spill');
    setSaveError(null);
    const scored = init.loggedIn && !result && !practice;
    const waitForSpill = new Promise((r) => setTimeout(r, reducedMotion ? 0 : desk.steps * STEP_MS + 900));
    if (!scored) {
      await waitForSpill;
      setView('card');
      setPhase('result');
      busy.current = false;
      return;
    }
    const submit = submitLayout(layout);
    const [out] = await Promise.all([submit, waitForSpill]);
    if (out.type === 'result') {
      setResult(out.result);
      setNapkins(out.result.napkins);
      setShown((cur) => cur ?? out.result.outcome);
    } else {
      setSaveError(out.message);
    }
    setView('card');
    setPhase('result');
    busy.current = false;
  };

  const retrySave = async () => {
    if (busy.current) return;
    busy.current = true;
    const out = await submitLayout(napkins);
    if (out.type === 'result') {
      setSaveError(null);
      showOfficial(out.result);
    } else setSaveError(out.message);
    busy.current = false;
  };

  const practiceAgain = () => {
    setPractice(true);
    setNapkins([]);
    setShown(null);
    setAnimate(false);
    setView('card');
    setPhase('place');
  };

  const back = () => {
    if (!result) return;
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
    best.forEach((_, i) => timers.current.push(window.setTimeout(() => setNapkins(best.slice(0, i + 1)), 250 + i * 240)));
    timers.current.push(
      window.setTimeout(() => {
        setShown(simulate(desk, best));
        setAnimate(!reducedMotion);
        setRunKey((k) => k + 1);
      }, 350 + best.length * 240)
    );
  };

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const res = await fetch('/api/share', { method: 'POST' });
      const data = (await res.json()) as ShareResponse;
      if (data.type === 'shared') {
        setResult((r) => (r ? { ...r, shared: true } : r));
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

  const showHint = init.firstVisit && !practice && (phase === 'intro' || phase === 'place' || phase === 'spill');
  const trick = trickLine(desk);
  const isPractice = practice || !init.loggedIn;
  const settled = phase === 'result';

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col">
      <header className="px-4 pb-1 pt-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className={`display min-w-0 leading-tight ${settled ? 'text-[19px]' : 'text-[22px]'}`}>{deskTitle(init)}</h1>
          {settled && view === 'card' && init.loggedIn && result && !practice && (
            <button className="btn btn-secondary btn-small shrink-0" onClick={() => setPhase('edit')}>
              {init.madeToday ? 'Your desk' : 'Make a desk'}
            </button>
          )}
        </div>
        {!settled && (
          <div className="mt-0.5 flex items-start justify-between gap-3">
            <p className="min-w-0 pt-0.5 text-[14px] leading-snug opacity-80">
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
          <Board3D
            desk={desk}
            napkins={boardNapkins}
            mode={mode}
            runKey={runKey}
            heat={view === 'heat' ? (result?.heat ?? null) : null}
            heatPlayers={result?.today.players}
            heatMine={result?.napkins}
            interactive={canPlace}
            onTile={onTile}
            onSkipIntro={() => setPhase('place')}
            onFail={() => setUse3D(false)}
          />
        </main>
      ) : (
        <main className="board-area min-h-0 flex-1 px-3 py-1">
          <div className="board-fit">
            <Board
              desk={desk}
              napkins={boardNapkins}
              mode={mode}
              runKey={runKey}
              heat={view === 'heat' ? (result?.heat ?? null) : null}
              heatPlayers={result?.today.players}
              heatMine={result?.napkins}
              interactive={canPlace}
              onTile={onTile}
              onSkipIntro={() => setPhase('place')}
            />
          </div>
        </main>
      )}

      {phase === 'result' && shown && view === 'card' ? (
        isPractice || !result ? (
          <PracticeCard
            outcome={shown}
            desk={desk}
            napkins={desk.napkins}
            result={result}
            loggedIn={init.loggedIn}
            saveError={saveError}
            onRetry={() => void retrySave()}
            onPractice={practiceAgain}
            onBack={back}
          />
        ) : (
          <ResultCard
            result={result}
            isToday={init.kind === 'daily' && init.day >= init.today}
            napkinsPerDesk={desk.napkins}
            sharing={sharing}
            onHeat={() => setView('heat')}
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
          <button className="btn btn-secondary flex-1 text-[16px]" onClick={() => setNapkins([])} disabled={!canPlace || napkins.length === 0}>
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

async function submitLayout(napkins: number[]): Promise<SubmitResponse> {
  try {
    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ napkins }),
    });
    return (await res.json()) as SubmitResponse;
  } catch {
    return { type: 'error', message: 'Could not save your spill. Check your connection and try again.' };
  }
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

function Score({ score, max }: { score: number; max: number }) {
  return (
    <p className="display shrink-0 leading-none" aria-label={`${score} of ${max}`}>
      <span className="text-[44px]">{score}</span>
      <span className="text-[21px]"> of {max}</span>
    </p>
  );
}

function ResultCard(props: {
  result: ResultPayload;
  /** Today's daily desk, as opposed to a player's desk or an old one. */
  isToday: boolean;
  napkinsPerDesk: number;
  sharing: boolean;
  onHeat: () => void;
  onPerfect: () => void;
  onPractice: () => void;
  onShare: () => void;
}) {
  const { result: r } = props;
  const o = r.outcome;
  return (
    <section className="sheet result-card max-h-[calc(100dvh-56px)] overflow-y-auto rounded-t-[26px] border-t-[2.5px] border-ink bg-napkin px-4 pb-3 pt-3.5" aria-live="polite">
      <h2 className="display text-[19px] leading-[1.22]">{headline(o)}</h2>
      <div className="mt-2 flex items-center gap-3.5">
        <Score score={o.score} max={o.maxScore} />
        <p className="text-[14px] leading-snug">{rarityLine(o.score, o.maxScore, r.rarity.betterThan, r.rarity.total, r.rarity.bestCount, props.napkinsPerDesk)}</p>
      </div>
      <p className="mt-1.5 text-[14.5px] leading-snug">{playersLine(r.today, props.isToday)}</p>
      <div className="mt-2.5">
        <Sign
          days={r.sign.daysSince}
          note={props.isToday ? `So far, ${r.today.laptopPercent}% of players have saved the laptop today.` : `So far, ${r.today.laptopPercent}% of players have saved the laptop on this desk.`}
          compact
        />
      </div>
      <dl className="mt-2.5 grid grid-cols-3 text-center">
        <Stat value={String(r.record.streak)} label="day streak" />
        <Stat value={String(r.record.laptopsSaved)} label={r.record.laptopsSaved === 1 ? 'laptop saved' : 'laptops saved'} />
        <Stat value={`${r.record.avgBetterThan}%`} label="average rarity" />
      </dl>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button className="btn btn-secondary btn-card" onClick={props.onHeat}>
          Where everyone put napkins
        </button>
        <button className="btn btn-secondary btn-card" onClick={props.onPerfect}>
          Watch the perfect save
        </button>
        <button className="btn btn-secondary btn-card" onClick={props.onPractice}>
          Practice again
        </button>
        <button className="btn btn-primary btn-card" onClick={props.onShare} disabled={r.shared || props.sharing}>
          {r.shared ? 'Shared' : props.sharing ? 'Sharing' : 'Share my result'}
        </button>
      </div>
      {!r.shared && <p className="mt-1.5 text-center text-[12px] leading-tight opacity-70">Sharing posts a reply from your account under the pinned results comment.</p>}
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="display text-[21px] leading-none">{value}</dd>
      <dd className="mt-0.5 text-[12.5px] leading-tight opacity-75">{label}</dd>
    </div>
  );
}

function PracticeCard(props: {
  outcome: Outcome;
  desk: PublicDesk;
  napkins: number;
  result: ResultPayload | null;
  loggedIn: boolean;
  saveError: string | null;
  onRetry: () => void;
  onPractice: () => void;
  onBack: () => void;
}) {
  const o = props.outcome;
  const r = props.result;
  // Without a scored attempt there is no histogram from the server, so count the layouts here.
  // The desk is public; only the rarity line is shown, never the answer.
  const own = useMemo(() => (r ? null : solve(props.desk)), [r, props.desk]);
  const hist = r ? r.hist : own!.hist;
  const total = r ? r.rarity.total : own!.total;
  const bestCount = r ? r.rarity.bestCount : own!.bestCount;
  return (
    <section className="sheet result-card rounded-t-[26px] border-t-[2.5px] border-ink bg-napkin px-4 pb-4 pt-3.5" aria-live="polite">
      <h2 className="display text-[19px] leading-[1.22]">{headline(o)}</h2>
      <div className="mt-2 flex items-center gap-3.5">
        <Score score={o.score} max={o.maxScore} />
        <p className="text-[14px] leading-snug">{rarityLine(o.score, o.maxScore, betterThanPercent(hist, total, o.score), total, bestCount, props.napkins)}</p>
      </div>
      {props.saveError ? (
        <p className="mt-2 text-[15px] leading-snug" style={{ color: C.lost }}>
          {props.saveError}
        </p>
      ) : (
        <p className="mt-2 text-[15px] leading-snug opacity-80">
          {props.loggedIn ? 'Practice round. It does not change your result.' : 'Practice round. Your score was not saved.'}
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
          <button className="btn btn-primary text-[15px]" onClick={props.onBack}>
            Back to your result
          </button>
        ) : !props.loggedIn ? (
          <button className="btn btn-primary text-[15px]" onClick={login}>
            Log in to make it count
          </button>
        ) : null}
      </div>
    </section>
  );
}


createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
