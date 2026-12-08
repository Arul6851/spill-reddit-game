// The home screen of a post: its desks, how each stands for the player, and the way into the next one.
import type { ReactNode } from 'react';
import { navigateTo } from '@devvit/web/client';
import { LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { InitResponse, PlayerRecord, ResultPayload } from '../shared/api';
import { careerOf } from '../shared/career';
import { rowsOf } from '../shared/engine';
import { C, DeskScene } from './art';
import { deskTitle, PITCH, untilNext } from './copy';
import { Sign } from './Sign';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A desk's badge: the spill that left it spotless (green), a cross if none did (red), the spills used so far, or a small desk as long as the real one. */
export function DeskBadge({ result, rows, open, big = false }: { result: ResultPayload | null; rows: number; open: boolean; big?: boolean }) {
  const h = result?.hunt;
  if (h) {
    return (
      <span
        className={`display grid shrink-0 place-items-center leading-none ${big ? 'h-[30px] min-w-[30px] rounded-[9px] px-1.5 text-[17px]' : 'h-[21px] min-w-[20px] rounded-[7px] px-1 text-[13px]'}`}
        style={h.done ? { background: h.solvedAt ? C.saved : C.lost, color: C.napkin } : { background: C.napkin, color: C.ink, boxShadow: `inset 0 0 0 1.8px ${C.ink}` }}
      >
        {h.solvedAt ?? (h.done ? 'X' : h.spills)}
      </span>
    );
  }
  const tall = 6 + rows;
  const desk = (
    <svg width={big ? 20 : 14} height={big ? 28 : 20} viewBox="0 0 14 20" aria-hidden="true">
      <rect x="1.5" y={(20 - tall) / 2} width="11" height={tall} rx="2.5" fill={C.oak} stroke={C.ink} strokeWidth="1.8" strokeDasharray={open ? undefined : '2.4 2'} />
    </svg>
  );
  return big ? <span className="grid h-[30px] w-[30px] shrink-0 place-items-center">{desk}</span> : desk;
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
  /** Present when the player may make a desk today. */
  onMake: (() => void) | null;
  onLogin: () => void;
}) {
  const { init, results, tried, isOpen } = props;
  const levels = init.levels;
  const daily = init.kind === 'daily';
  const name = (i: number) => (daily ? cap(LEVEL_NAMES[i] ?? `desk ${i + 1}`) : `u/${init.author ?? 'someone'}'s desk`);

  // The next desk: the first one not finished, or for a logged-out player the first one not practised.
  const next = init.loggedIn ? levels.findIndex((_, i) => !results[i]?.hunt.done) : levels.findIndex((_, i) => !tried[i]);
  const isToday = daily && init.day >= init.today;
  let label: string;
  let go: () => void;
  if (next === -1 && init.loggedIn) {
    label = 'More desks';
    go = props.onMore;
  } else if (next === -1) {
    label = 'Log in to make it count';
    go = props.onLogin;
  } else {
    const what = daily ? (LEVEL_NAMES[next] ?? 'the next desk') : 'the desk';
    label = results[next] ? `Back to ${what}` : daily ? `Play ${what}` : 'Play';
    go = () => props.onDesk(next);
  }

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
  if (init.loggedIn && props.record) {
    const title = careerOf(props.record.points).title;
    links.push({ label: title, go: props.onCareer, aria: `Your career: ${title}` });
  }
  if (label !== 'More desks') links.push({ label: 'More desks', go: props.onMore });
  if (props.onMake) links.push({ label: 'Make a desk', go: props.onMake });
  if (init.todayPost) {
    const url = init.todayPost;
    links.push({ label: `Today's desk: day ${init.today}`, go: () => navigateTo(url) });
  }
  if (!init.loggedIn && label !== 'Log in to make it count') links.push({ label: 'Log in to make it count', go: props.onLogin });

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col px-4 pb-2 pt-3">
      <header className="flex items-center justify-between gap-2">
        <h1 className="display text-[30px] leading-none">Spill</h1>
        {props.corner}
      </header>
      <p className="display mt-1 truncate text-[18px] leading-tight opacity-85">{deskTitle(init)}</p>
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
              <button type="button" className="home-desk" disabled={!open} onClick={() => props.onDesk(i)} aria-label={`${name(i)}: ${line(i)}`}>
                <DeskBadge result={results[i] ?? null} rows={rowsOf(l.desk.grid)} open={open} big />
                <span className="min-w-0 flex-1">
                  <span className="display block truncate text-[17px] leading-tight">{name(i)}</span>
                  <span className="block truncate text-[13.5px] leading-snug opacity-80">{line(i)}</span>
                </span>
                {open && <Chevron />}
              </button>
            </li>
          );
        })}
      </ol>
      {next === -1 && init.loggedIn && isToday && <p className="mt-2 shrink-0 text-center text-[14px] leading-snug opacity-85">Next desks in {untilNext()}.</p>}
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
