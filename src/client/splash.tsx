import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { LEVEL_NAMES, MAX_SPILLS } from '../shared/api';
import type { InitResponse } from '../shared/api';
import { DeskScene, Logo } from './art';
import { deskTitle, nextDesk, PITCH, untilNext, word } from './copy';
import { Sign } from './Sign';

export const Splash = () => {
  const [data, setData] = useState<InitResponse | null>(null);

  useEffect(() => {
    let alive = true;
    let last = 0;
    // The card reads the post again when it comes back into view, so it shows what was just played in the game.
    const load = async () => {
      const now = Date.now();
      if (now - last < 2000) return;
      last = now;
      try {
        const res = await fetch('/api/init');
        const json = (await res.json()) as InitResponse;
        if (alive && res.ok && json.type === 'init') setData(json);
      } catch (err) {
        console.error('init failed', err);
      }
    };
    void load();
    const onFocus = () => void load();
    const onShow = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onShow);
    return () => {
      alive = false;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, []);

  const open = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'game');

  // A daily post has three desks, each a hunt for the perfect save. The button opens the game's home screen, so it
  // says Play until every desk is finished, then See your results; the line under it says where the player stands.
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
      line = `${word(left).replace(/^./, (c) => c.toUpperCase())} ${left === 1 ? 'spill' : 'spills'} left ${many ? `on ${name}` : 'to save everything'}.`;
    } else {
      line = `${solved} of ${levels.length} spotless so far${today}. ${nextDesk(name, levels[next]?.desk.napkins)}`;
    }
  } else if (data) {
    const players = levels[0]?.players ?? 0;
    const tried = players > 0 ? ` ${players} ${players === 1 ? 'player' : 'players'} so far.` : '';
    line = many ? `Three desks${today}, six spills each.${tried}` : `Six spills to save everything.${tried}`;
  }

  return (
    <div className="mx-auto flex h-full min-h-[100dvh] max-w-[460px] flex-col px-4 pb-4 pt-3">
      {/* The same title as the game's home screen: the logo, the day, the scene and the pitch. */}
      <h1 className="mx-auto w-[min(100%,230px)] shrink-0">
        <Logo />
      </h1>
      <p className="display min-h-[20px] shrink-0 truncate text-center text-[16px] leading-tight opacity-85">{data ? deskTitle(data) : ''}</p>
      <div className="mt-2 min-h-[90px] flex-1">
        <DeskScene />
      </div>
      <p className="mt-2 shrink-0 text-center text-[15.5px] leading-snug">{PITCH}</p>
      <div className="mt-2.5 shrink-0">
        <Sign days={data ? data.sign.daysSince : null} compact />
      </div>
      {data?.todayPost && (
        <button className="btn btn-secondary btn-small mx-auto mt-3" onClick={() => navigateTo(data.todayPost!)}>
          Today's desks: day {data.today}
        </button>
      )}
      <div className="shrink-0 pt-3">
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
