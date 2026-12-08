import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { InitResponse } from '../shared/api';
import { C, Cup, Laptop, Paw } from './art';
import { deskTitle, PITCH, word } from './copy';
import { Sign } from './Sign';

/** Feed card art: the paw mid-push, the puddle reaching for the laptop. */
function Scene() {
  return (
    <svg viewBox="0 0 460 214" className="block h-full w-full" role="img" aria-label="A cat's paw pushes a mug over. Coffee runs towards a laptop.">
      <defs>
        <clipPath id="scene-clip">
          <rect x="8" y="10" width="444" height="190" rx="26" />
        </clipPath>
        <filter id="scene-goo" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" />
        </filter>
      </defs>
      <rect x="8" y="22" width="444" height="190" rx="26" fill={C.edge} />
      <rect x="8" y="10" width="444" height="190" rx="26" fill={C.oak} />
      <g clipPath="url(#scene-clip)">
        <path d="M0 70c120-12 220 8 330-4s100-6 140 0M0 162c110 8 230-10 330 2s90 8 140-4" stroke={C.edge} strokeOpacity="0.35" strokeWidth="3" fill="none" />
        <g filter="url(#scene-goo)">
          <rect x="226" y="66" width="70" height="70" rx="26" fill={C.coffee} />
          <rect x="176" y="78" width="66" height="58" rx="24" fill={C.coffee} />
          <rect x="250" y="110" width="58" height="54" rx="22" fill={C.coffee} />
          <circle cx="168" cy="96" r="10" fill={C.coffee} />
        </g>
        <g filter="url(#scene-goo)" opacity="0.85">
          <rect x="238" y="78" width="34" height="18" rx="9" fill={C.coffeeHi} />
          <rect x="190" y="88" width="28" height="14" rx="7" fill={C.coffeeHi} />
        </g>
        <Laptop x={-6} y={52} />
        <g transform="rotate(-14 330 102)">
          <Cup x={280} y={52} deg={180} />
        </g>
        <Paw x={336} y={56} deg={180} />
      </g>
    </svg>
  );
}

/** Time left until the next daily desk at 00:05 UTC, as "5 h" or "40 min". */
function untilNext(now = Date.now()): string {
  const d = new Date(now);
  let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 5);
  if (next <= now) next += 24 * 3600 * 1000;
  const mins = Math.ceil((next - now) / 60000);
  return mins >= 60 ? `${Math.round(mins / 60)} h` : `${mins} min`;
}

export const Splash = () => {
  const [data, setData] = useState<InitResponse | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/init');
        const json = (await res.json()) as InitResponse;
        if (res.ok && json.type === 'init') setData(json);
      } catch (err) {
        console.error('init failed', err);
      }
    })();
  }, []);

  const open = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'game');

  // A daily post has three desks, each a hunt for the perfect save. The button leads to the first one not finished.
  const levels = data?.levels ?? [];
  const hunts = levels.map((l) => l.result?.hunt ?? null);
  const many = levels.length > 1;
  const next = hunts.findIndex((h) => !h || !h.done);
  const solved = hunts.filter((h) => h?.solvedAt).length;
  const isToday = data?.kind === 'daily' && data.day >= data.today;
  const today = isToday ? ' today' : '';
  let label = 'Play';
  let line = '';
  if (hunts.some(Boolean)) {
    const here = hunts[next] ?? null;
    const name = LEVEL_NAMES[next] ?? 'the next desk';
    if (next === -1) {
      label = many ? 'See your results' : 'See your result';
      const only = hunts[0]?.solvedAt;
      line = many ? `Spotless on ${solved} of ${levels.length} desks${today}.` : only ? `Spotless in ${only} ${only === 1 ? 'spill' : 'spills'}.` : 'The cat won this one.';
      if (isToday) line += ` Next ${many ? 'desks' : 'desk'} in ${untilNext()}.`;
    } else if (here) {
      const left = MAX_SPILLS - here.spills;
      label = many ? `Back to ${name}` : 'Spill again';
      line = `${word(left).replace(/^./, (c) => c.toUpperCase())} ${left === 1 ? 'spill' : 'spills'} left to save everything.`;
    } else {
      label = `Play ${name}`;
      line = `${solved} of ${levels.length} desks spotless so far${today}.`;
    }
  } else if (data) {
    const players = levels[0]?.players ?? 0;
    const tried = players > 0 ? ` ${players} ${players === 1 ? 'player' : 'players'} so far.` : '';
    line = many ? `Three desks${today}, six spills each.${tried}` : `Six spills to save everything.${tried}`;
  }

  return (
    <div className="mx-auto flex h-full min-h-[100dvh] max-w-[460px] flex-col px-4 pb-4 pt-3">
      <div className="h-[30%] min-h-[118px] shrink-0">
        <Scene />
      </div>
      <div className="mt-2.5 flex items-baseline justify-between gap-3">
        <h1 className="display text-[30px] leading-none">Spill</h1>
        <p className="display min-h-[22px] truncate text-[17px] leading-none opacity-85">{data ? deskTitle(data) : ''}</p>
      </div>
      <p className="mt-2 text-[16px] leading-snug">{PITCH}</p>
      <div className="mt-3">
        <Sign days={data ? data.sign.daysSince : null} compact />
      </div>
      {data?.todayPost && (
        <button className="btn btn-secondary btn-small mx-auto mt-3" onClick={() => navigateTo(data.todayPost!)}>
          Today's desk: day {data.today}
        </button>
      )}
      <div className="mt-auto pt-3">
        <button className="btn btn-primary w-full text-[20px]" style={{ minHeight: 54 }} onClick={open}>
          {label}
        </button>
        <p className="mt-2 min-h-[20px] text-center text-[14.5px] leading-snug opacity-85">{line}</p>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
