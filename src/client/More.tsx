// More desks to play: the ones players made, and the daily posts of the last week.
import { useEffect, useState } from 'react';
import { navigateTo } from '@devvit/web/client';
import type { MoreResponse } from '../shared/api';
import { C } from './art';

function open(url: string) {
  try {
    navigateTo(url);
  } catch {
    window.open(url, '_blank');
  }
}

const players = (n: number) => (n === 0 ? 'No one yet' : `${n} ${n === 1 ? 'player' : 'players'}`);

/** One post to open: a small desk, what it is, and how many have played it. */
function Row({ title, note, count, link }: { title: string; note?: string; count: number; link: string }) {
  return (
    <li>
      <button type="button" className="more-row" onClick={() => open(link)}>
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" className="shrink-0">
          <rect x="3" y="5" width="20" height="18" rx="4" fill={C.edge} />
          <rect x="3" y="3" width="20" height="18" rx="4" fill={C.oak} stroke={C.ink} strokeWidth="2" />
          <rect x="7" y="7" width="7" height="6" rx="2.5" fill={C.coffee} />
        </svg>
        <span className="min-w-0 flex-1 text-left">
          <span className="display block truncate text-[16px] leading-tight">{title}</span>
          {note && <span className="block text-[12.5px] leading-tight opacity-70">{note}</span>}
        </span>
        <span className="shrink-0 text-[13.5px] opacity-80">{players(count)}</span>
      </button>
    </li>
  );
}

export function More({ onBack, makeLabel, onMake }: { onBack: () => void; makeLabel: string | null; onMake: () => void }) {
  const [data, setData] = useState<MoreResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const res = await fetch('/api/more');
        const json = (await res.json()) as MoreResponse | { type: 'error' };
        if (!live) return;
        if (res.ok && json.type === 'more') setData(json);
        else setFailed(true);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[540px] flex-col">
      <header className="px-4 pt-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="display text-[22px] leading-tight">More desks</h1>
          <button className="btn btn-quiet -mr-2 px-2 text-[16px]" onClick={onBack}>
            Back
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {failed ? (
          <p className="mt-6 text-[15px]">Could not load the desks. Go back and try again.</p>
        ) : !data ? (
          <p className="display mt-6 text-[16px] opacity-70">Looking for desks</p>
        ) : (
          <>
            <h2 className="display mt-3 text-[17px]">Made by players</h2>
            {data.made.length > 0 ? (
              <ul className="mt-1">
                {data.made.map((m) => (
                  <Row key={m.link} title={`u/${m.author}'s desk`} note={`Made on day ${m.day}`} count={m.players} link={m.link} />
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[14.5px] leading-snug opacity-80">No one has made a desk yet. Yours could be the first.</p>
            )}
            {makeLabel && (
              <button className="btn btn-secondary btn-small mt-3" onClick={onMake}>
                {makeLabel}
              </button>
            )}

            <h2 className="display mt-6 text-[17px]">Earlier days</h2>
            {data.days.length > 0 ? (
              <ul className="mt-1">
                {data.days.map((d) => (
                  <Row key={d.link} title={`Day ${d.day}: ${d.title}`} note="Three desks" count={d.players} link={d.link} />
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[14.5px] leading-snug opacity-80">This is the first day. Three new desks go up every day at 00:05 UTC.</p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
