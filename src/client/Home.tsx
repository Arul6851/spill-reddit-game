// The home screen of a post: a title screen. The logo and the desk scene say what the game is, three small desks
// show how the day stands, and one button plays the next desk, or shows the results once every desk is done.
import type { ReactNode } from 'react';
import { navigateTo } from '@devvit/web/client';
import { LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { InitResponse, ResultPayload } from '../shared/api';
import { rowsOf } from '../shared/engine';
import { C, Cup, DeskScene } from './art';
import { deskName, deskTitle, PITCH, untilNext, word } from './copy';

/**
 * How a desk stands, at a glance: a tick when it was left spotless, a cross when the cat won, otherwise a small
 * desk as long as the real one, dashed while it is locked and stained once it has been spilled on.
 */
export function DeskMark({ result, rows, open }: { result: ResultPayload | null; rows: number; open: boolean }) {
  const h = result?.hunt;
  if (h?.done) {
    return (
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" className="shrink-0">
        <rect x="1" y="1" width="28" height="28" rx="9" fill={h.solvedAt ? C.saved : C.lost} />
        <path
          d={h.solvedAt ? 'M8.6 15.6l4.3 4.3 8.5-9.3' : 'M10.4 10.4l9.2 9.2M19.6 10.4l-9.2 9.2'}
          fill="none"
          stroke={C.napkin}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  const tall = 6 + rows;
  const top = (20 - tall) / 2;
  return (
    <span className="grid h-[30px] w-[30px] shrink-0 place-items-center">
      <svg width="20" height="28" viewBox="0 0 14 20" aria-hidden="true">
        <rect x="1.5" y={top} width="11" height={tall} rx="2.5" fill={C.oak} stroke={C.ink} strokeWidth="1.8" strokeDasharray={open ? undefined : '2.4 2'} />
        {h && <circle cx="6.2" cy={top + 4.4} r="2.6" fill={C.coffee} />}
      </svg>
    </span>
  );
}

/** The way home from a desk: a small house, left of the title. */
export function HomeButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" className="home-btn" aria-label="Home" onClick={onClick} disabled={disabled}>
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke={C.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5.6 11.4v10.1h14.8V11.4" fill={C.napkin} />
        <path d="M3 12.6 13 4.2l10 8.4" />
        <path d="M10.8 21.5v-5.4h4.4v5.4" fill={C.oak} />
      </svg>
    </button>
  );
}

/** The way back from a page opened over the game (more desks, the career, the editor): an arrow where a desk has its house. */
export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="home-btn" aria-label="Back" onClick={onClick}>
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke={C.ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21.5 13H5.5M11.8 6.6 5.4 13l6.4 6.4" />
      </svg>
    </button>
  );
}

export function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke={C.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 opacity-70">
      <path d="M6 3.2l4.8 4.8L6 12.8" />
    </svg>
  );
}

/** The logo: the word standing in the coffee that runs out of a mug knocked on its side. */
export function Logo() {
  return (
    <svg viewBox="-14 0 314 112" className="block h-auto w-full" role="img" aria-label="Spill">
      <defs>
        <filter id="logo-goo" x="-5%" y="-20%" width="110%" height="140%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" />
        </filter>
      </defs>
      <g filter="url(#logo-goo)">
        <rect x="52" y="60" width="62" height="32" rx="16" fill={C.coffee} />
        <rect x="92" y="74" width="190" height="28" rx="14" fill={C.coffee} />
        <rect x="122" y="88" width="44" height="18" rx="9" fill={C.coffee} />
        <rect x="206" y="90" width="50" height="16" rx="8" fill={C.coffee} />
        <circle cx="146" cy="104" r="5.5" fill={C.coffee} />
        <circle cx="66" cy="40" r="4" fill={C.coffee} />
        <circle cx="80" cy="33" r="3" fill={C.coffee} />
      </g>
      <g opacity="0.85">
        <rect x="108" y="80" width="34" height="7" rx="3.5" fill={C.coffeeHi} />
        <rect x="222" y="83" width="26" height="6" rx="3" fill={C.coffeeHi} />
      </g>
      <Cup x={-16} y={8} deg={-6} />
      <text
        x="98"
        y="84"
        className="display"
        fontSize="78"
        textLength="176"
        lengthAdjust="spacing"
        fill={C.ink}
        stroke={C.cream}
        strokeWidth="9"
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        Spill
      </text>
    </svg>
  );
}

type DeskState = 'locked' | 'fresh' | 'going' | 'spotless' | 'lost' | 'practised';

const STATE_WORDS: Record<DeskState, string> = {
  locked: 'opens after the desk before',
  fresh: 'not played yet',
  going: 'spills left',
  spotless: 'spotless',
  lost: 'the cat won',
  practised: 'practised',
};

/** One of the day's desks in the row on the home screen: as long as the real one, with how it went in its corner. */
function MiniDesk({ rows, state, next }: { rows: number; state: DeskState; next: boolean }) {
  const w = 32;
  const h = Math.round((w * rows) / 7);
  const locked = state === 'locked';
  const cx = w - 1;
  const cy = h - 1;
  return (
    <svg
      width={w + 14}
      height={h + 14}
      viewBox={`-7 -6 ${w + 14} ${h + 14}`}
      aria-hidden="true"
      className={`block${next ? ' mini-next' : ''}`}
      style={locked ? { opacity: 0.45 } : undefined}
    >
      <rect x="0" y="3" width={w} height={h} rx="7" fill={C.edge} />
      <rect x="0" y="0" width={w} height={h} rx="7" fill={C.oak} stroke={next || locked ? C.ink : 'none'} strokeWidth="2.4" strokeDasharray={locked ? '3.5 3' : undefined} />
      <circle cx={w / 2} cy="9" r={state === 'going' || state === 'lost' ? 7 : 4.5} fill={C.coffee} />
      {(state === 'spotless' || state === 'practised') && (
        <g>
          <circle cx={cx} cy={cy} r="8.5" fill={state === 'spotless' ? C.saved : C.napkin} stroke={state === 'spotless' ? C.napkin : C.ink} strokeWidth="2" />
          <path d={`M${cx - 4} ${cy + 0.2}l2.8 2.8 5-5.6`} fill="none" stroke={state === 'spotless' ? C.napkin : C.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {state === 'lost' && (
        <g>
          <circle cx={cx} cy={cy} r="8.5" fill={C.lost} stroke={C.napkin} strokeWidth="2" />
          <path d={`M${cx - 3.2} ${cy - 3.2}l6.4 6.4M${cx + 3.2} ${cy - 3.2}l-6.4 6.4`} fill="none" stroke={C.napkin} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Home(props: {
  init: InitResponse;
  results: (ResultPayload | null)[];
  /** Desks finished in practice this visit: how a logged-out player opens the next desk. */
  tried: boolean[];
  isOpen: (i: number) => boolean;
  /** The sound button, top right as on every desk. */
  corner: ReactNode;
  onPlay: (i: number) => void;
  onResults: () => void;
  onLogin: () => void;
}) {
  const { init, results, tried, isOpen } = props;
  const levels = init.levels;
  const many = levels.length > 1;
  const daily = init.kind === 'daily';
  const todayPost = init.todayPost;
  const isToday = daily && init.day >= init.today;

  // The next desk: the first one not finished, or for a logged-out player the first one not practised.
  const done = (i: number) => (init.loggedIn ? Boolean(results[i]?.hunt.done) : Boolean(tried[i]));
  const next = levels.findIndex((_, i) => !done(i));
  const played = init.loggedIn && results.some(Boolean);
  // One button: it plays the next desk, and once every desk is done it shows the results.
  // A logged-out player who has practised them all is asked to log in instead.
  const primary: 'desk' | 'results' | 'login' = next !== -1 ? 'desk' : init.loggedIn ? 'results' : 'login';
  const label = primary === 'desk' ? 'Play' : primary === 'results' ? 'See your results' : 'Log in to make it count';
  const go = () => {
    if (primary === 'desk') props.onPlay(next);
    else if (primary === 'results') props.onResults();
    else props.onLogin();
  };

  const state = (i: number): DeskState => {
    const r = results[i];
    if (r?.hunt.done) return r.hunt.solvedAt ? 'spotless' : 'lost';
    if (r) return 'going';
    if (!init.loggedIn && tried[i]) return 'practised';
    return isOpen(i) ? 'fresh' : 'locked';
  };

  // One line under the desks: what the button leads to, or how the day went.
  let caption: string;
  if (primary === 'desk') {
    const r = results[next];
    const name = many ? (LEVEL_NAMES[next] ?? 'the next desk') : 'this desk';
    if (r) {
      const left = MAX_SPILLS - r.hunt.spills;
      caption = `${cap(word(left))} ${left === 1 ? 'spill' : 'spills'} left on ${name}.`;
    } else if (next === 0) caption = many ? 'Three desks, each bigger than the last.' : 'Made by a player. Four napkins, six steps.';
    else caption = `Next: ${name}.`;
  } else if (primary === 'results') {
    const solved = results.filter((r) => r?.hunt.solvedAt).length;
    caption = !many ? (solved ? 'Spotless.' : 'The cat won.') : solved === levels.length ? 'A spotless day.' : solved === 0 ? 'The cat won all three.' : `${solved} of ${levels.length} spotless.`;
    if (isToday) caption += ` Next desks in ${untilNext()}.`;
  } else caption = many ? 'All three practised.' : 'Practised.';

  const links: { label: string; go: () => void }[] = [];
  if (primary === 'desk' && played) links.push({ label: 'See your results', go: props.onResults });
  if (!init.loggedIn) links.push(primary === 'login' ? { label: 'Practise again', go: () => props.onPlay(0) } : { label: 'Log in to make it count', go: props.onLogin });
  if (todayPost) links.push({ label: `Today's desks: day ${init.today}`, go: () => navigateTo(todayPost) });

  return (
    // It never needs to scroll on a phone; if a large text setting makes it too tall, it scrolls rather than hide the button.
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col overflow-y-auto px-4 pb-2 pt-3">
      <header className="flex shrink-0 items-center justify-between gap-2">
        <p className="display min-w-0 truncate text-[16px] leading-tight opacity-85">{deskTitle(init)}</p>
        {props.corner}
      </header>
      {/* The hero: the logo, the scene, the pitch. On a short screen the scene shrinks first. */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
        <h1 className="hero-logo shrink-0">
          <Logo />
        </h1>
        <div className="mt-2 aspect-[460/214] min-h-0 w-full shrink">
          <DeskScene alive />
        </div>
        <p className="mt-3 max-w-[23em] shrink-0 text-center text-[17px] leading-snug">{PITCH}</p>
      </div>
      {many && (
        <ol className="mt-4 flex shrink-0 items-end justify-center gap-3" aria-label="The desks of this post">
          {levels.map((l, i) => (
            <li key={l.desk.id}>
              <MiniDesk rows={rowsOf(l.desk.grid)} state={state(i)} next={primary === 'desk' && i === next} />
              <span className="sr-only">{`${deskName(init, i)}: ${STATE_WORDS[state(i)]}`}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-1.5 shrink-0 text-center text-[14.5px] leading-snug opacity-85">{caption}</p>
      <button className="btn btn-primary mt-3 w-full shrink-0 text-[20px]" style={{ minHeight: 58 }} onClick={go}>
        {label}
      </button>
      <nav className="mt-1 flex min-h-[44px] shrink-0 flex-wrap justify-center gap-x-5" aria-label="More from Spill">
        {links.map((l) => (
          <button key={l.label} className="btn-quiet text-[14.5px]" onClick={l.go}>
            {l.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
