// The desk editor: a player lays out their own desk and posts it for the subreddit.
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { navigateTo } from '@devvit/web/client';
import { checkPlayerDesk, MAX_SCORE, PLAYER_DESK, TILES, W } from '../shared/engine';
import type { DeskCheck, DeskStage } from '../shared/engine';
import { SAMPLE_DESKS } from '../shared/samples';
import type { MakeDeskResponse, PublicDesk } from '../shared/api';
import { Board } from './Board';
import { Book, C, Cookie, Cup, Laptop, Notebook, Phone } from './art';
import { fmt } from './copy';
import { BackButton } from './Home';

type Tool = '~' | 'B' | 'L' | 'P' | 'N' | 'C' | '.';

const TOOLS: { tool: Tool; name: string; hint: string; icon: ReactNode }[] = [
  { tool: '~', name: 'Cup', hint: 'The cup spills where you tap. Up to three tiles, side by side.', icon: <Cup x={0} y={0} deg={0} /> },
  { tool: 'B', name: 'Books', hint: 'Books stop the coffee. Tap a book again to lift it.', icon: <Book x={0} y={0} seed={0} /> },
  { tool: 'L', name: 'Laptop', hint: 'The laptop takes two tiles side by side. It is worth 5.', icon: <g transform="translate(0 25) scale(0.5)"><Laptop x={0} y={0} /></g> },
  { tool: 'P', name: 'Phone', hint: 'The phone is worth 3.', icon: <Phone x={0} y={0} /> },
  { tool: 'N', name: 'Notebook', hint: 'The notebook is worth 2.', icon: <Notebook x={0} y={0} /> },
  { tool: 'C', name: 'Cookie', hint: 'The cookie is worth 1.', icon: <Cookie x={0} y={0} /> },
  {
    tool: '.',
    name: 'Clear',
    hint: 'Tap anything to take it off the desk.',
    icon: (
      <g transform="rotate(-32 50 50)">
        <rect x="16" y="33" width="68" height="34" rx="9" fill={C.napkin} stroke={C.ink} strokeWidth="5" />
        <path d="M43 33h-18a9 9 0 0 0-9 9v16a9 9 0 0 0 9 9h18z" fill={C.lost} stroke={C.ink} strokeWidth="5" strokeLinejoin="round" />
      </g>
    ),
  },
];

const EMPTY = '.'.repeat(TILES);

/** The rules a desk must pass, in the order the check tries them, ticked off under the desk as they pass. */
const RULES: { stage: DeskStage; label: string }[] = [
  { stage: 'cup', label: 'The cup' },
  { stage: 'items', label: 'All four things' },
  { stage: 'reach', label: 'Coffee reaches all' },
  { stage: 'best', label: 'A save of 8 or more' },
];
type RuleState = 'pass' | 'fail' | 'todo';

function RuleMark({ state }: { state: RuleState }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      {state === 'pass' && (
        <>
          <circle cx="8" cy="8" r="7.5" fill={C.saved} />
          <path d="M4.6 8.3l2.2 2.2 4.6-4.8" fill="none" stroke={C.napkin} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {state === 'fail' && (
        <>
          <circle cx="8" cy="8" r="7.5" fill={C.lost} />
          <path d="M5.3 5.3l5.4 5.4M10.7 5.3l-5.4 5.4" stroke={C.napkin} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {state === 'todo' && <circle cx="8" cy="8" r="6.5" fill="none" stroke={C.ink} strokeOpacity="0.35" strokeWidth="2" />}
    </svg>
  );
}

/** Puts `tool` on tile `t`. Items are one of each, so placing one moves it. */
function place(grid: string, t: number, tool: Tool): string {
  const g = grid.split('');
  const lift = (i: number) => {
    if (g[i] === 'L') {
      for (let j = 0; j < TILES; j++) if (g[j] === 'L') g[j] = '.';
    } else g[i] = '.';
  };
  if (tool === '.') {
    lift(t);
  } else if (tool === '~' || tool === 'B') {
    if (g[t] === tool) g[t] = '.';
    else {
      lift(t);
      g[t] = tool;
    }
  } else if (tool === 'L') {
    // Tapping the laptop again leaves it where it is.
    if (g[t] === 'L') return grid;
    // It lies across the tapped tile and the one to its right, or the one to its left at the
    // right edge, or when the right one holds something and the left one is free.
    const c = t % W;
    const room = (i: number) => g[i] === '.' || g[i] === 'L';
    const left = c === W - 1 || (c > 0 && !room(t + 1) && room(t - 1)) ? t - 1 : t;
    for (let j = 0; j < TILES; j++) if (g[j] === 'L') g[j] = '.';
    lift(left);
    lift(left + 1);
    g[left] = 'L';
    g[left + 1] = 'L';
  } else {
    for (let j = 0; j < TILES; j++) if (g[j] === tool) g[j] = '.';
    lift(t);
    g[t] = tool;
  }
  return g.join('');
}

const count = (grid: string, ch: string) => grid.split(ch).length - 1;

function open(url: string) {
  try {
    navigateTo(url);
  } catch {
    window.open(url, '_blank');
  }
}

export function Editor({ onBack, madeUrl, onPosted }: { onBack: () => void; madeUrl: string | null; onPosted: (url: string) => void }) {
  const [grid, setGrid] = useState(EMPTY);
  const [tool, setTool] = useState<Tool>('~');
  const [checked, setChecked] = useState<{ grid: string; check: DeskCheck } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [postedUrl, setPostedUrl] = useState<string | null>(madeUrl);
  const [sample, setSample] = useState(0);

  // The full check solves every layout, so it waits until the taps settle.
  useEffect(() => {
    const id = window.setTimeout(() => setChecked({ grid, check: checkPlayerDesk(grid) }), 220);
    return () => window.clearTimeout(id);
  }, [grid]);

  const desk: PublicDesk = useMemo(() => ({ id: 'draft', kind: 'plain', grid, steps: PLAYER_DESK.steps, napkins: PLAYER_DESK.napkins }), [grid]);
  const current = checked && checked.grid === grid ? checked.check : null;
  const ready = Boolean(current?.ok) && !postedUrl;
  // The ticks follow the last finished check, so they do not flicker while the next one runs.
  const shown = grid === EMPTY ? null : (checked?.check ?? null);
  const failedAt = shown && !shown.ok ? RULES.findIndex((r) => r.stage === shown.stage) : shown ? RULES.length : 0;
  const ruleState = (i: number): RuleState => (!shown ? 'todo' : i < failedAt ? 'pass' : i === failedAt ? 'fail' : 'todo');

  const trySample = () => {
    setNote(null);
    setError(null);
    setGrid(SAMPLE_DESKS[sample % SAMPLE_DESKS.length]!);
    setSample((n) => n + 1);
  };

  const onTile = (t: number) => {
    if (postedUrl) return;
    if (tool === '~' && grid[t] !== '~' && count(grid, '~') >= PLAYER_DESK.maxPuddle) {
      setNote(`One cup spills on ${PLAYER_DESK.maxPuddle} tiles at most. Tap a coffee tile to lift it.`);
      return;
    }
    if (tool === 'B' && grid[t] !== 'B' && count(grid, 'B') >= PLAYER_DESK.maxBooks) {
      setNote(`${PLAYER_DESK.maxBooks} books at most.`);
      return;
    }
    setNote(null);
    setError(null);
    setGrid((g) => place(g, t, tool));
  };

  const post = async () => {
    if (!ready || posting) return;
    setPosting(true);
    setError(null);
    try {
      const res = await fetch('/api/desk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ grid }) });
      const data = (await res.json()) as MakeDeskResponse;
      if (data.type === 'made') {
        setPostedUrl(data.url);
        onPosted(data.url);
      } else {
        setError(data.message);
        if (data.url) {
          setPostedUrl(data.url);
          onPosted(data.url);
        }
      }
    } catch {
      setError('Could not post your desk. Try again.');
    }
    setPosting(false);
  };

  const hint = TOOLS.find((x) => x.tool === tool)!.hint;
  let verdict: string;
  if (postedUrl) verdict = error ?? 'It is up as its own post. It plays like a daily desk: six spills, and the first one counts.';
  else if (error) verdict = error;
  else if (note) verdict = note;
  else if (!current) verdict = grid === EMPTY ? 'Start with the cup, or try a sample desk.' : 'Checking every way to place four napkins.';
  else if (current.ok) {
    const s = current.solution;
    verdict =
      `Ready. The best napkins save ${s.best} of ${MAX_SCORE}, and ` +
      (s.bestCount === 1 ? `only one of ${fmt(s.total)} layouts does it.` : `${fmt(s.bestCount)} of ${fmt(s.total)} layouts do it.`);
  } else verdict = current.reason;

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col">
      <header className="px-4 pt-3">
        <div className="flex items-center gap-2">
          <BackButton onClick={onBack} />
          <h1 className="display min-w-0 flex-1 truncate text-[22px] leading-tight">{postedUrl ? 'The desk you made' : 'Make a desk'}</h1>
        </div>
        <p className="text-[14px] leading-snug opacity-80">Players get four napkins and six steps. It goes up as its own post.</p>
        <div className="mt-2.5 flex justify-between" role="radiogroup" aria-label="What to put on the desk">
          {TOOLS.map((x) => (
            <button key={x.tool} type="button" role="radio" aria-checked={tool === x.tool} aria-label={x.name} className="tool" onClick={() => setTool(x.tool)} disabled={Boolean(postedUrl)}>
              <svg viewBox="0 0 100 100" width="34" height="34" aria-hidden="true">
                {x.icon}
              </svg>
            </button>
          ))}
        </div>
        {/* Fixed heights here and under the desk, so the desk never moves while you tap it. */}
        <p className="mt-1.5 h-[36px] overflow-hidden text-[13px] leading-snug opacity-75">{postedUrl ? '' : hint}</p>
      </header>

      <main className="board-area min-h-0 flex-1 px-3 py-1">
        <div className="board-fit">
          <Board desk={desk} napkins={[]} mode={{ kind: 'play' }} runKey={0} interactive={!postedUrl} onTile={onTile} />
        </div>
      </main>

      <footer className="px-4 pb-4 pt-1">
        {!postedUrl && (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1" aria-label="What a desk needs">
            {RULES.map((r, i) => {
              const state = ruleState(i);
              return (
                <li key={r.stage} className="flex min-w-0 items-center gap-1.5 text-[13.5px] leading-tight" style={state === 'todo' ? { opacity: 0.6 } : undefined}>
                  <RuleMark state={state} />
                  <span className="truncate">{r.label}</span>
                  <span className="sr-only">{state === 'pass' ? ': done' : state === 'fail' ? ': not yet' : ''}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className={`${postedUrl ? 'h-[60px]' : 'mt-1.5 h-[56px] line-clamp-3'} text-[13.5px] leading-snug`} aria-live="polite" style={error && !postedUrl ? { color: C.lost } : undefined}>
          {verdict}
        </p>
        <div className="mt-2 flex gap-3">
          {postedUrl ? (
            <>
              <button className="btn btn-secondary flex-1 text-[16px]" onClick={onBack}>
                Back
              </button>
              <button className="btn btn-primary flex-[1.35] text-[17px]" onClick={() => open(postedUrl)}>
                Open the post
              </button>
            </>
          ) : (
            <>
              {grid === EMPTY ? (
                <button className="btn btn-secondary flex-1 text-[16px]" onClick={trySample}>
                  Try a sample
                </button>
              ) : (
                <button className="btn btn-secondary flex-1 text-[16px]" onClick={() => setGrid(EMPTY)}>
                  Clear desk
                </button>
              )}
              <button className="btn btn-primary flex-[1.35] text-[17px]" onClick={() => void post()} disabled={!ready || posting}>
                {posting ? 'Posting' : 'Post this desk'}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
