// The results page of a post: how each desk went, the player's title and streak, the sign, and what to play next.
// A player who has finished every desk here lands on it, as a daily game shows its results to someone back for more.
import { navigateTo } from '@devvit/web/client';
import { LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { InitResponse, PlayerRecord, ResultPayload } from '../shared/api';
import { rowsOf } from '../shared/engine';
import { CareerStrip } from './Career';
import { deskName, deskTitle, untilNext } from './copy';
import { BackButton, Chevron, DeskMark } from './Home';
import { Sign } from './Sign';

export function Report(props: {
  init: InitResponse;
  results: (ResultPayload | null)[];
  isOpen: (i: number) => boolean;
  record: PlayerRecord | null;
  onBack: () => void;
  onDesk: (i: number) => void;
  onMore: () => void;
  onCareer: () => void;
  /** "Make a desk", or the desk the player made today. */
  make: { label: string; go: () => void } | null;
}) {
  const { init, results, isOpen } = props;
  const levels = init.levels;
  const daily = init.kind === 'daily';
  const todayPost = init.todayPost;
  const isToday = daily && init.day >= init.today;

  // The next desk not finished; once all are, today's desks on an older post, else more desks.
  const next = levels.findIndex((_, i) => !results[i]?.hunt.done);
  const primary: 'desk' | 'today' | 'more' = next !== -1 ? 'desk' : todayPost ? 'today' : 'more';
  const label = primary === 'desk' ? (daily ? `Play ${LEVEL_NAMES[next] ?? 'the next desk'}` : 'Play') : primary === 'today' ? "Play today's desks" : 'Play more desks';
  const go = () => {
    if (primary === 'desk') props.onDesk(next);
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
    const d = levels[i]!.desk;
    return `${d.napkins} napkins, ${d.steps} steps`;
  };

  const first = results[0];
  const note = daily && first ? `${first.today.laptopPercent}% saved it ${isToday ? 'today' : 'on this desk'}` : undefined;

  const links: { label: string; go: () => void }[] = [];
  if (primary !== 'more') links.push({ label: 'More desks', go: props.onMore });
  if (props.make) links.push(props.make);
  if (todayPost && primary !== 'today') links.push({ label: `Today's desks: day ${init.today}`, go: () => navigateTo(todayPost) });

  return (
    // It fits a phone without scrolling; if a large text setting makes it too tall, it scrolls rather than hide the button.
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col overflow-y-auto px-4 pb-2 pt-3">
      <header className="shrink-0">
        <div className="flex items-center gap-2">
          <BackButton onClick={props.onBack} />
          <h1 className="display min-w-0 flex-1 truncate text-[22px] leading-tight">Your results</h1>
        </div>
        <p className="display mt-0.5 truncate text-[16px] leading-tight opacity-85">{deskTitle(init)}</p>
      </header>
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
      {props.record && (
        <div className="mt-3 shrink-0">
          <CareerStrip total={props.record.points} gained={0} streak={props.record.streak} onOpen={props.onCareer} />
        </div>
      )}
      <div className="mt-2 shrink-0">
        <Sign days={init.sign.daysSince} note={note} compact />
      </div>
      <div className="min-h-2 flex-1" />
      {primary === 'more' && isToday && <p className="shrink-0 text-center text-[14px] leading-snug opacity-85">Next desks in {untilNext()}.</p>}
      <button className="btn btn-primary mt-2 w-full shrink-0 text-[19px]" style={{ minHeight: 54 }} onClick={go}>
        {label}
      </button>
      <nav className="mt-1 flex shrink-0 flex-wrap justify-center gap-x-5" aria-label="More from Spill">
        {links.map((l) => (
          <button key={l.label} className="btn-quiet text-[14.5px]" onClick={l.go}>
            {l.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
