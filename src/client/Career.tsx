// The office ladder: a strip on the result card, and a page with every rung.
import { useEffect, useState } from 'react';
import { ITEM_ORDER, LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { PlayerRecord, ResultPayload } from '../shared/api';
import { careerOf, RANKS } from '../shared/career';
import type { Career as CareerInfo } from '../shared/career';
import { C } from './art';
import { BackButton } from './Home';

const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

/** How full the bar is between this title and the next. */
function fill(c: CareerInfo, total: number): number {
  if (!c.next) return 1;
  return Math.max(0, Math.min(1, (total - c.from) / (c.next.at - c.from)));
}

/**
 * The player's title and streak, a bar towards the next title, and under it what the last spill earned and what is left.
 * The bar keeps what was there before that spill, faded, and the new points grow in after it.
 * The streak is the days in a row with a first spill on the daily desk; it is left out at 0.
 */
export function CareerStrip({ total, gained, streak, onOpen }: { total: number; gained: number; streak: number; onOpen: () => void }) {
  const now = careerOf(total);
  const before = careerOf(total - gained);
  const promoted = gained > 0 && now.rung > before.rung;
  const to = fill(now, total);
  // Where the bar stood before this spill, on the current title's bar: nothing yet after a promotion.
  const from = gained === 0 ? to : promoted ? 0 : fill(before, total - gained);
  const [shown, setShown] = useState(from);
  useEffect(() => {
    const id = window.setTimeout(() => setShown(to), 450);
    return () => window.clearTimeout(id);
  }, [to]);
  const left = now.next ? `${now.next.at - total} to ${now.next.title}` : 'Top of the ladder';
  return (
    <button
      type="button"
      className="career-strip"
      onClick={onOpen}
      aria-label={`${promoted ? 'Promoted to' : 'Your title:'} ${now.title}, ${points(total)}${gained > 0 ? `, ${gained} today` : ''}${now.next ? `, ${points(now.next.at - total)} to ${now.next.title}` : ''}${streak > 0 ? `, ${streak}-day streak` : ''}. Open your career.`}
    >
      <span className="flex items-baseline gap-3">
        <span className="display min-w-0 flex-1 truncate text-[15.5px] leading-tight">{now.title}</span>
        {streak > 0 && <span className="display shrink-0 text-[14px] leading-tight">{streak}-day streak</span>}
      </span>
      <span className="career-bar" aria-hidden="true">
        <span className="career-gain" style={{ width: `${shown * 100}%` }} />
        {gained > 0 && from > 0 && <span className="career-before" style={{ width: `${from * 100}%` }} />}
      </span>
      {promoted ? (
        <span className="career-promoted display">Promoted to {now.title}</span>
      ) : (
        <span className="block truncate text-[13.5px] leading-tight">
          {gained > 0 && (
            <>
              <span className="display" style={{ color: C.saved }}>
                +{gained} today
              </span>
              <span className="opacity-60"> · </span>
            </>
          )}
          <span className="opacity-85">{left}</span>
        </span>
      )}
    </button>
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

/** What the player did on one desk of this post, in a line. */
function deskLine(r: ResultPayload | null): string {
  if (!r) return 'Not played yet';
  const h = r.hunt;
  if (h.solvedAt === 1) return 'Spotless on the first spill';
  if (h.solvedAt) return `Spotless in ${h.solvedAt} spills`;
  if (h.done) return 'The cat won';
  return `${MAX_SPILLS - h.spills} ${MAX_SPILLS - h.spills === 1 ? 'spill' : 'spills'} left`;
}

export function CareerPage(props: { record: PlayerRecord; results: (ResultPayload | null)[]; daily: boolean; onBack: () => void }) {
  const { record } = props;
  const now = careerOf(record.points);
  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col">
      <header className="px-4 pt-3">
        <div className="flex items-center gap-2">
          <BackButton onClick={props.onBack} />
          <h1 className="display min-w-0 flex-1 truncate text-[22px] leading-tight">Your career</h1>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
        <p className="mt-1 text-[14.5px] leading-snug opacity-80">
          Every daily desk earns a point for playing it, and up to six more for leaving it spotless: six on the first spill, one on the sixth.
        </p>

        <ol className="ladder mt-3" reversed>
          {[...RANKS].reverse().map((r, i) => {
            const rung = RANKS.length - 1 - i;
            const here = rung === now.rung;
            const reached = rung <= now.rung;
            return (
              <li key={r.title} className={`ladder-rung ${here ? 'is-here' : reached ? 'is-reached' : ''}`} aria-current={here ? 'step' : undefined}>
                <span className="ladder-dot" aria-hidden="true" />
                <span className="display min-w-0 flex-1 truncate text-[15.5px] leading-tight">{r.title}</span>
                <span className="shrink-0 text-[13px] opacity-75">{here ? `You, with ${points(record.points)}` : r.at === 0 ? 'Start' : points(r.at)}</span>
              </li>
            );
          })}
        </ol>

        {props.daily && props.results.length > 1 && (
          <>
            <h2 className="display mt-5 text-[17px]">This day's desks</h2>
            <ul className="mt-1">
              {props.results.map((r, i) => (
                <li key={i} className="flex items-center gap-3 border-b-2 border-ink/10 py-2">
                  <span className="display w-[124px] shrink-0 text-[15px] leading-tight">{(LEVEL_NAMES[i] ?? 'Desk').replace(/^./, (c) => c.toUpperCase())}</span>
                  <span className="grid shrink-0 gap-[3px]" aria-hidden="true">
                    {(r?.hunt.rows ?? []).map((row, k) => (
                      <span key={k} className="flex gap-[3px]">
                        {ITEM_ORDER.map((ch) => (
                          <span key={ch} className="h-[9px] w-[9px] rounded-[2.5px]" style={row.includes(ch) ? { background: C.saved } : { boxShadow: `inset 0 0 0 1.6px ${C.lost}`, opacity: 0.6 }} />
                        ))}
                      </span>
                    ))}
                  </span>
                  <span className="min-w-0 flex-1 text-right text-[13.5px] leading-tight opacity-85">{deskLine(r)}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="display mt-5 text-[17px]">Your record</h2>
        <dl className="mt-2 grid grid-cols-3 gap-y-3 text-center">
          <Stat value={String(record.streak)} label="day streak" />
          <Stat value={String(record.bestStreak)} label="best streak" />
          <Stat value={String(record.spotless)} label={record.spotless === 1 ? 'spotless desk' : 'spotless desks'} />
          <Stat value={String(record.plays)} label={record.plays === 1 ? 'desk played' : 'desks played'} />
          <Stat value={String(record.laptopsSaved)} label="laptops saved first time" />
          <Stat value={`${record.avgBetterThan}%`} label="average rarity" />
        </dl>
      </main>
    </div>
  );
}
