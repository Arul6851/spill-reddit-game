// The home screen of a post: its desks, how each stands for the player, and the way into the next one.
import type { ReactNode } from 'react';
import { navigateTo } from '@devvit/web/client';
import { LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { InitResponse, PlayerRecord, ResultPayload } from '../shared/api';
import { careerOf } from '../shared/career';
import { rowsOf } from '../shared/engine';
import { C, DeskScene } from './art';
import { deskName, deskTitle, PITCH, untilNext } from './copy';
import { Sign } from './Sign';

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

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke={C.ink} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 opacity-70">
      <path d="M6 3.2l4.8 4.8L6 12.8" />
    </svg>
  );
}

export function Home(props: {
  init: InitResponse;
  results: (ResultPayload | null)[];
  /** Desks finished in practice this visit: how a logged-out player opens the next desk. */
  tried: boolean[];
  isOpen: (i: number) => boolean;
  record: PlayerRecord | null;
  /** The sound button, top right as on every desk. */
  corner: ReactNode;
  onDesk: (i: number) => void;
  onMore: () => void;
  onCareer: () => void;
  /** "Make a desk", or the desk the player made today. Null until the player has played a desk here. */
  make: { label: string; go: () => void } | null;
  onLogin: () => void;
}) {
  const { init, results, tried, isOpen } = props;
  const levels = init.levels;
  const daily = init.kind === 'daily';
  const todayPost = init.todayPost;

  // The next desk: the first one not finished, or for a logged-out player the first one not practised.
  const next = init.loggedIn ? levels.findIndex((_, i) => !results[i]?.hunt.done) : levels.findIndex((_, i) => !tried[i]);
  const isToday = daily && init.day >= init.today;
  // The big button always plays something: the next desk here, then today's desks or more desks.
  // A logged-out player who has practised them all is asked to log in instead.
  const primary: 'desk' | 'login' | 'today' | 'more' = next !== -1 ? 'desk' : !init.loggedIn ? 'login' : todayPost ? 'today' : 'more';
  const label =
    primary === 'desk'
      ? daily
        ? `Play ${LEVEL_NAMES[next] ?? 'the next desk'}`
        : 'Play'
      : primary === 'login'
        ? 'Log in to make it count'
        : primary === 'today'
          ? "Play today's desks"
          : 'Play more desks';
  const go = () => {
    if (primary === 'desk') props.onDesk(next);
    else if (primary === 'login') props.onLogin();
    else if (primary === 'today' && todayPost) navigateTo(todayPost);
    else props.onMore();
  };

  const line = (i: number): string => {
    const r = results[i];
    if (!isOpen(i)) return `Opens after ${daily ? (LEVEL_NAMES[i - 1] ?? 'the desk before') : 'the desk before'}`;
    if (r) {
      const h = r.hunt;
      if (h.solvedAt) return h.solvedAt === 1 ? 'Spotless on the first spill' : `Spotless in ${h.solvedAt} spills`;
      if (h.done) return 'The cat won';
      const left = MAX_SPILLS - h.spills;
      return `${left} ${left === 1 ? 'spill' : 'spills'} left`;
    }
    if (!init.loggedIn && tried[i]) return 'Practised';
    const d = levels[i]!.desk;
    return `${d.napkins} napkins, ${d.steps} steps`;
  };

  const links: { label: string; go: () => void; aria?: string }[] = [];
  if (init.loggedIn && props.record) links.push({ label: 'Your career', go: props.onCareer, aria: `Your career: ${careerOf(props.record.points).title}` });
  if (primary !== 'more') links.push({ label: 'More desks', go: props.onMore });
  if (props.make) links.push(props.make);
  if (todayPost && primary !== 'today') links.push({ label: `Today's desks: day ${init.today}`, go: () => navigateTo(todayPost) });
  if (!init.loggedIn && primary !== 'login') links.push({ label: 'Log in to make it count', go: props.onLogin });

  return (
    // It never needs to scroll on a phone; if a large text setting makes it too tall, it scrolls rather than hide the button.
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col overflow-y-auto px-4 pb-2 pt-3">
      <header className="flex shrink-0 items-center justify-between gap-2">
        <h1 className="display text-[30px] leading-none">Spill</h1>
        {props.corner}
      </header>
      <p className="display mt-1 shrink-0 truncate text-[18px] leading-tight opacity-85">{deskTitle(init)}</p>
      {/* The picture and its caption stay together in the room left over; on a short screen the picture shrinks first. */}
      <div className="mt-2 flex min-h-0 flex-1 flex-col justify-center">
        <div className="aspect-[460/214] min-h-0 w-full shrink">
          <DeskScene />
        </div>
        <p className="home-pitch mt-2 shrink-0 text-[16px] leading-snug">{PITCH}</p>
      </div>
      <div className="mt-2 shrink-0">
        <Sign days={init.sign.daysSince} compact />
      </div>
      <ol className="home-list mt-3 shrink-0" aria-label="The desks of this post">
        {levels.map((l, i) => {
          const open = isOpen(i);
          return (
            <li key={l.desk.id}>
              <button type="button" className="home-desk" disabled={!open} onClick={() => props.onDesk(i)} aria-label={`${deskName(init, i)}: ${line(i)}`}>
                <DeskMark result={results[i] ?? null} rows={rowsOf(l.desk.grid)} open={open} />
                <span className="min-w-0 flex-1">
                  <span className="display block truncate text-[17px] leading-tight">{deskName(init, i)}</span>
                  <span className="block truncate text-[13.5px] leading-snug opacity-80">{line(i)}</span>
                </span>
                {open && <Chevron />}
              </button>
            </li>
          );
        })}
      </ol>
      {primary === 'more' && isToday && <p className="mt-2 shrink-0 text-center text-[14px] leading-snug opacity-85">Next desks in {untilNext()}.</p>}
      <button className="btn btn-primary mt-3 w-full shrink-0 text-[19px]" style={{ minHeight: 54 }} onClick={go}>
        {label}
      </button>
      <nav className="mt-1 flex shrink-0 flex-wrap justify-center gap-x-5" aria-label="More from Spill">
        {links.map((l) => (
          <button key={l.label} className="btn-quiet text-[14.5px]" onClick={l.go} aria-label={l.aria}>
            {l.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
