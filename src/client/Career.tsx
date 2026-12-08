// The office ladder: a strip on the result card, and a page with every rung.
import { useEffect, useState } from 'react';
import { ITEM_ORDER, LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { PlayerRecord, ResultPayload } from '../shared/api';
import { careerOf, RANKS } from '../shared/career';
import type { Career as CareerInfo } from '../shared/career';
import { C } from './art';

const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

/** How full the bar is between this title and the next. */
function fill(c: CareerInfo, total: number): number {
  if (!c.next) return 1;
  return Math.max(0, Math.min(1, (total - c.from) / (c.next.at - c.from)));
}

/**
 * The player's title, the way to the next one, and what the last spill earned.
 * The bar starts where it was before that spill and grows to where it is now.
 */
export function CareerStrip({ total, gained, onOpen }: { total: number; gained: number; onOpen: () => void }) {
  const now = careerOf(total);
  const before = careerOf(total - gained);
  const promoted = gained > 0 && now.rung > before.rung;
  const to = fill(now, total);
  const [shown, setShown] = useState(promoted || gained === 0 ? (gained === 0 ? to : 0) : fill(before, total - gained));
  useEffect(() => {
    const id = window.setTimeout(() => setShown(to), 450);
    return () => window.clearTimeout(id);
  }, [to]);
  return (
    <button type="button" className="career-strip" onClick={onOpen} aria-label={`Your title: ${now.title}, ${points(total)}. Open your career.`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="display min-w-0 truncate text-[15.5px] leading-tight">
          {promoted && <span className="career-new">Promoted </span>}
          {now.title}
        </span>
        {gained > 0 && (
          <span className="display shrink-0 text-[14px] leading-none" style={{ color: C.saved }}>
            +{gained}
          </span>
        )}
      </span>
      <span className="career-bar" aria-hidden="true">
        <span style={{ width: `${shown * 100}%` }} />
      </span>
      <span className="block text-[12.5px] leading-tight opacity-75">{now.next ? `${points(now.next.at - total)} to ${now.next.title}` : 'Top of the ladder'}</span>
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
        <div className="flex items-center justify-between gap-3">
          <h1 className="display text-[22px] leading-tight">Your career</h1>
          <button className="btn btn-quiet -mr-2 px-2 text-[16px]" onClick={props.onBack}>
            Back
          </button>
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
