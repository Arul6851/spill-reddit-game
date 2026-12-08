import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { W, rowsOf } from '../shared/engine';
import type { PublicDesk } from '../shared/api';
import type { CatMood } from './CatFace';
import { Book, C, Cookie, Cup, Laptop, MugUp, Napkin, Notebook, Paw, Phone, Tick } from './art';

export const STEP_MS = 350;

export type BoardMode =
  | { kind: 'intro' }
  | { kind: 'play' }
  | { kind: 'spill'; wetAt: number[]; animate: boolean; lost: string[]; saved: string[] };

export type BoardProps = {
  desk: PublicDesk;
  napkins: number[];
  mode: BoardMode;
  /** Changing it restarts the spill animation. */
  runKey: number;
  heat?: number[] | null;
  /** Players behind the heat counts, to turn them into shares. */
  heatPlayers?: number | undefined;
  /** The player's own napkins, outlined on the heatmap. */
  heatMine?: number[] | undefined;
  interactive: boolean;
  onTile?: (tile: number) => void;
  onSkipIntro?: () => void;
  /** The cat's mood as it watches over the far edge of the desk. The 3D desk draws it when there is room. */
  cat?: CatMood | null | undefined;
  /** The editor: tiles the coffee reaches in six steps with no napkins, shaded. */
  range?: number[] | null | undefined;
  /** The editor: a small − on what the next tap takes off the desk, in that thing's colour. */
  minus?: { tile: number; color: string }[] | undefined;
};

export type Layout = {
  books: number[];
  items: { ch: string; tiles: number[] }[];
  puddle: number[];
  cup2: number[];
  free: Set<number>;
  cup: { tile: number; deg: number; from: { x: number; y: number } } | null;
  cup2At: { tile: number; deg: number } | null;
};

const col = (t: number) => t % W;
const row = (t: number) => Math.floor(t / W);

function nearestEdge(t: number, rows: number): { x: number; y: number; deg: number } {
  const c = col(t);
  const r = row(t);
  const d = [
    { dist: c, x: -1, y: 0, deg: 0 },
    { dist: W - 1 - c, x: 1, y: 0, deg: 180 },
    { dist: r, x: 0, y: -1, deg: 90 },
    { dist: rows - 1 - r, x: 0, y: 1, deg: -90 },
  ].sort((a, b) => a.dist - b.dist)[0]!;
  return { x: d.x, y: d.y, deg: d.deg };
}

/** The mug lies on the puddle tile closest to an edge, mouth towards the rest of the desk. */
function cupFor(tiles: number[], rows: number) {
  if (!tiles.length) return null;
  let best = tiles[0]!;
  let bestDist = 99;
  for (const t of tiles) {
    const dist = Math.min(col(t), W - 1 - col(t), row(t), rows - 1 - row(t));
    if (dist < bestDist) {
      best = t;
      bestDist = dist;
    }
  }
  const edge = nearestEdge(best, rows);
  // The paw comes in from the edge, so the mouth points away from it.
  return { tile: best, deg: edge.deg, from: { x: edge.x, y: edge.y } };
}

export function layoutOf(desk: PublicDesk): Layout {
  const books: number[] = [];
  const byItem: Record<string, number[]> = {};
  const puddle: number[] = [];
  const cup2: number[] = [];
  const free = new Set<number>();
  const rows = rowsOf(desk.grid);
  for (let t = 0; t < desk.grid.length; t++) {
    const ch = desk.grid[t];
    if (ch === 'B') books.push(t);
    else if (ch === '~') puddle.push(t);
    else if (ch === '2') cup2.push(t);
    else if (ch === '.') free.add(t);
    else if (ch) (byItem[ch] = byItem[ch] ?? []).push(t);
  }
  const items = Object.keys(byItem).map((ch) => ({ ch, tiles: byItem[ch]! }));
  const c2 = cupFor(cup2, rows);
  return { books, items, puddle, cup2, free, cup: cupFor(puddle, rows), cup2At: c2 ? { tile: c2.tile, deg: c2.deg } : null };
}

/** Opening beat: each puddle tile's distance from the mug, and the neighbour it fills from. */
export function fromMug(tiles: number[], mug: number): Map<number, { dist: number; src: number }> {
  const out = new Map<number, { dist: number; src: number }>([[mug, { dist: 0, src: mug }]]);
  const set = new Set(tiles);
  const queue = [mug];
  while (queue.length) {
    const t = queue.shift()!;
    const c = col(t);
    for (const n of [c > 0 ? t - 1 : -1, c < W - 1 ? t + 1 : -1, t - W, t + W]) {
      if (set.has(n) && !out.has(n)) {
        out.set(n, { dist: out.get(t)!.dist + 1, src: t });
        queue.push(n);
      }
    }
  }
  return out;
}

/** For each wet tile, the neighbour the coffee came from (or itself for a source). */
export function sourceOf(wetAt: number[], t: number): number {
  const s = wetAt[t]!;
  if (s <= 0) return t;
  const c = col(t);
  const n = [c > 0 ? t - 1 : -1, c < W - 1 ? t + 1 : -1, t - W, t + W];
  for (const m of n) if (m >= 0 && m < wetAt.length && wetAt[m] === s - 1) return m;
  return t;
}

/** How far back the paw starts: off the screen, which sits close to the desk at the sides and far from it above and below. */
const reach = (deg: number) => (deg === 0 || deg === 180 ? 320 : 600);

export const ITEM_NAMES: Record<string, string> = { L: 'laptop', P: 'phone', N: 'notebook', C: 'cookie' };

export function Board({ desk, napkins, mode, runKey, heat, heatPlayers, heatMine, interactive, onTile, onSkipIntro, range, minus }: BoardProps) {
  const lay = useMemo(() => layoutOf(desk), [desk]);
  // The desk is 700 units wide and 100 per row. The drawing adds a margin and the desk's edge.
  const tiles = desk.grid.length;
  const deep = rowsOf(desk.grid) * 100;
  const napkinSet = new Set(napkins);
  const spill = mode.kind === 'spill' ? mode : null;
  const animate = spill?.animate ?? false;
  const twoCupsNow = desk.kind === 'two-cups' || (desk.cup2Start ?? 0) === 0;

  // Coffee: rounded tiles under a goo filter, so neighbours merge into one puddle.
  const blobs: ReactNode[] = [];
  const shines: ReactNode[] = [];
  const wet = spill?.wetAt ?? null;
  const introFill =
    mode.kind === 'intro'
      ? new Map([
          ...(lay.cup ? fromMug(lay.puddle, lay.cup.tile) : []),
          ...(lay.cup2At && twoCupsNow ? fromMug(lay.cup2, lay.cup2At.tile) : []),
        ])
      : null;
  for (let t = 0; t < tiles; t++) {
    let step: number;
    if (wet) step = wet[t]!;
    else if (lay.puddle.includes(t) || (twoCupsNow && lay.cup2.includes(t))) step = 0;
    else step = -1;
    if (step < 0) continue;
    const x = col(t) * 100;
    const y = row(t) * 100;
    let cls: string | undefined;
    let style: CSSProperties | undefined;
    if (introFill && step === 0) {
      const f = introFill.get(t) ?? { dist: 0, src: t };
      cls = 'puddle-in';
      style = {
        ['--delay' as string]: `${f.dist * 130}ms`,
        ['--dx' as string]: `${(col(f.src) - col(t)) * 62}px`,
        ['--dy' as string]: `${(row(f.src) - row(t)) * 62}px`,
      };
    } else if (animate && step > 0) {
      const src = sourceOf(wet!, t);
      cls = 'blob';
      style = {
        ['--delay' as string]: `${(step - 1) * STEP_MS}ms`,
        ['--dx' as string]: `${(col(src) - col(t)) * 62}px`,
        ['--dy' as string]: `${(row(src) - row(t)) * 62}px`,
      };
    }
    blobs.push(<rect key={`b${t}-${runKey}`} className={cls} style={style} x={x + 2} y={y + 2} width="96" height="96" rx="30" fill={C.coffee} />);
    shines.push(
      <rect key={`s${t}-${runKey}`} className={cls} style={style} x={x + 18} y={y + 16} width="44" height="26" rx="13" fill={C.coffeeHi} />
    );
  }

  // Where four wet tiles meet, their rounded corners would leave a hole. A patch fills it once the last of the four is wet.
  const stepOf = (t: number) => (wet ? wet[t]! : lay.puddle.includes(t) || (twoCupsNow && lay.cup2.includes(t)) ? 0 : -1);
  for (let t = 0; t + W < tiles; t++) {
    if (col(t) === W - 1) continue;
    const four = [t, t + 1, t + W, t + W + 1].map(stepOf);
    if (four.some((s) => s < 0)) continue;
    const last = Math.max(...four);
    const style: CSSProperties | undefined = animate && last > 0 ? { ['--delay' as string]: `${(last - 1) * STEP_MS + 140}ms`, ['--dx' as string]: '0px', ['--dy' as string]: '0px' } : undefined;
    blobs.push(<rect key={`c${t}-${runKey}`} className={style ? 'blob' : undefined} style={style} x={col(t) * 100 + 70} y={row(t) * 100 + 70} width="60" height="60" rx="10" fill={C.coffee} />);
  }

  // Items, with a tint and a shake when lost and a tick when saved.
  const lostSet = new Set(spill?.lost ?? []);
  const endDelay = desk.steps * STEP_MS + 120;
  const itemNodes: ReactNode[] = [];
  const marks: ReactNode[] = [];
  for (const it of lay.items) {
    const t0 = Math.min(...it.tiles);
    const x = col(t0) * 100;
    const y = row(t0) * 100;
    // The laptop lies across two tiles, side by side or one above the other.
    const tall = it.tiles.length > 1 && it.tiles[1]! - it.tiles[0]! === W;
    const wide = it.tiles.length > 1 && !tall;
    const art =
      it.ch === 'L' ? <Laptop x={x} y={y} tall={tall} /> : it.ch === 'P' ? <Phone x={x} y={y} /> : it.ch === 'N' ? <Notebook x={x} y={y} /> : <Cookie x={x} y={y} />;
    const isLost = spill && lostSet.has(it.ch);
    const firstWet = isLost && wet ? Math.min(...it.tiles.map((t) => (wet[t]! >= 0 ? wet[t]! : 99))) : 0;
    const delay = animate ? Math.max(0, (firstWet - 1) * STEP_MS + STEP_MS * 0.7) : 0;
    itemNodes.push(
      <g key={`i${it.ch}-${runKey}`} className={isLost && animate ? 'piece shake' : 'piece'} style={{ ['--delay' as string]: `${delay}ms` }}>
        {art}
        {isLost && (
          <rect
            className={animate ? 'tint' : undefined}
            style={{ ['--delay' as string]: `${delay}ms` }}
            x={x + 6}
            y={y + 6}
            width={wide ? 188 : 88}
            height={tall ? 188 : 88}
            rx="16"
            fill={C.lost}
            fillOpacity="0.45"
            stroke={C.lost}
            strokeWidth="5"
          />
        )}
      </g>
    );
    if (spill && !isLost) {
      marks.push(<Tick key={`t${it.ch}-${runKey}`} x={x + (wide ? 184 : 84)} y={y + 16} delay={animate ? endDelay : 0} />);
    }
  }

  const heatMax = heat ? Math.max(1, ...heat) : 1;
  const cup = lay.cup;
  const cup2 = lay.cup2At ? { x: col(lay.cup2At.tile) * 100, y: row(lay.cup2At.tile) * 100, deg: lay.cup2At.deg } : null;
  const cup2Start = desk.cup2Start ?? 0;
  // The late cup's coffee starts to run at this moment of the spill.
  const lateTipMs = Math.max(0, (cup2Start - 1) * STEP_MS);
  const introPaw = mode.kind === 'intro' && cup;

  return (
    <div className="relative w-full" style={{ aspectRatio: `740 / ${deep + 62}` }}>
      <svg viewBox={`-20 -20 740 ${deep + 62}`} className="absolute inset-0 h-full w-full" style={{ overflow: 'visible' }} aria-hidden="true">
        <defs>
          <filter id="goo" filterUnits="userSpaceOnUse" x="-20" y="-20" width="740" height={deep + 62} colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" />
          </filter>
          <clipPath id="desk-clip">
            <rect x="-12" y="-12" width="724" height={deep + 24} rx="26" />
          </clipPath>
        </defs>

        {/* The desk: an oak top on a thicker edge, like cut card. */}
        <rect x="-12" y="2" width="724" height={deep + 36} rx="26" fill={C.edge} />
        <rect x="-12" y="-12" width="724" height={deep + 24} rx="26" fill={C.oak} />
        <g clipPath="url(#desk-clip)" stroke={C.edge} strokeOpacity="0.35" strokeWidth="3" fill="none" strokeLinecap="round">
          {/* Three lines of grain on the standard desk, and the same three again further down a long one. */}
          {[0, 651].map((dy) =>
            dy < deep - 100 ? (
              <g key={dy} transform={`translate(0 ${dy})`}>
                <path d="M-20 118c140-14 260 10 380-4s240-18 380-2" />
                <path d="M-20 334c170-12 290 14 420 0s200-10 340 4" />
                <path d="M-20 552c120 10 280-12 400 2s230 12 340-6" />
              </g>
            ) : null
          )}
        </g>
        {Array.from({ length: tiles }, (_, t) =>
          lay.free.has(t) ? <rect key={t} x={col(t) * 100 + 10} y={row(t) * 100 + 10} width="80" height="80" rx="16" fill={C.edge} opacity="0.13" /> : null
        )}

        {range?.map((t) => (
          <rect key={`r${t}`} x={col(t) * 100 + 4} y={row(t) * 100 + 4} width="92" height="92" rx="18" fill={C.coffee} opacity="0.26" />
        ))}

        {/* Where everyone put napkins: a ghost napkin per tile, more solid where more players used it. */}
        {heat && (
          <g className="fade-in">
            {heat.map((h, t) =>
              h > 0 ? (
                <g key={`h${t}`} opacity={0.22 + 0.78 * (h / heatMax)}>
                  <rect x={col(t) * 100 + 8} y={row(t) * 100 + 12} width="84" height="84" rx="9" fill={C.edge} opacity="0.55" />
                  <rect x={col(t) * 100 + 8} y={row(t) * 100 + 6} width="84" height="84" rx="9" fill={C.napkin} />
                </g>
              ) : null
            )}
          </g>
        )}

        <g filter="url(#goo)">{blobs}</g>
        <g filter="url(#goo)" opacity="0.85">
          {shines}
        </g>

        {lay.books.map((t) => (
          <Book key={`bk${t}`} x={col(t) * 100} y={row(t) * 100} seed={t} />
        ))}
        {itemNodes}

        {cup && (
          <Cup
            x={col(cup.tile) * 100}
            y={row(cup.tile) * 100}
            deg={cup.deg}
            className={mode.kind === 'intro' ? 'cup-tip' : undefined}
            style={{ ['--from' as string]: '-90deg' }}
          />
        )}
        {cup2 && twoCupsNow && <Cup x={cup2.x} y={cup2.y} deg={cup2.deg} className={mode.kind === 'intro' ? 'cup-tip' : undefined} style={{ ['--from' as string]: '-90deg' }} />}
        {/* Late cup: it stands until its step, then the paw comes back and tips it. */}
        {cup2 && !twoCupsNow && (!spill || animate) && (
          <g key={`mu-${runKey}`} className={spill ? 'vanish' : undefined} style={{ ['--delay' as string]: `${lateTipMs}ms` }}>
            <MugUp x={cup2.x} y={cup2.y} deg={cup2.deg} label={String(cup2Start)} />
          </g>
        )}
        {cup2 && !twoCupsNow && spill && (
          <Cup
            key={`ml-${runKey}`}
            x={cup2.x}
            y={cup2.y}
            deg={cup2.deg}
            className={animate ? 'cup-tip-late' : undefined}
            style={{ ['--delay' as string]: `${lateTipMs}ms`, ['--from' as string]: '-90deg' }}
          />
        )}

        {napkins.map((t) => (
          <Napkin key={`n${t}`} x={col(t) * 100} y={row(t) * 100} className="piece napkin-drop" />
        ))}

        {heat &&
          heatMine?.map((t) => (
            <rect key={`hm${t}`} x={col(t) * 100 + 4} y={row(t) * 100 + 2} width="92" height="92" rx="13" fill="none" stroke={C.ink} strokeWidth="5" strokeDasharray="13 9" />
          ))}
        {heat &&
          heat.map((h, t) => {
            const pct = Math.round((100 * h) / Math.max(1, heatPlayers ?? heatMax));
            return h > 0 && pct >= 10 ? (
              <text key={`hn${t}`} x={col(t) * 100 + 50} y={row(t) * 100 + 59} textAnchor="middle" fontSize="27" fill={C.ink} className="display">
                {pct}%
              </text>
            ) : null;
          })}

        {marks}

        {introPaw && (
          <Paw
            x={col(cup.tile) * 100}
            y={row(cup.tile) * 100}
            deg={cup.deg}
            size={1.45}
            className="paw-push"
            style={{ ['--px' as string]: `${-reach(cup.deg)}px`, ['--py' as string]: '0px' }}
          />
        )}
        {cup2 && !twoCupsNow && spill && animate && (
          <Paw
            key={`lp-${runKey}`}
            x={cup2.x}
            y={cup2.y}
            deg={cup2.deg}
            size={1.45}
            className="paw-poke"
            style={{ ['--px' as string]: `${-reach(cup2.deg)}px`, ['--py' as string]: '0px', ['--delay' as string]: `${Math.max(0, lateTipMs - 600)}ms` }}
          />
        )}
        {minus?.map((m) => (
          <g key={`m${m.tile}`} transform={`translate(${col(m.tile) * 100 + 82} ${row(m.tile) * 100 + 18})`}>
            <circle r="17" fill={m.color} stroke={C.napkin} strokeWidth="5" />
            <path d="M-8 0h16" stroke={C.napkin} strokeWidth="6" strokeLinecap="round" />
          </g>
        ))}
      </svg>

      {/* Real buttons over the tiles: 44 px or more on a 360 px screen, and readable by screen readers. */}
      <div
        className="absolute grid"
        style={{ left: `${(20 / 740) * 100}%`, top: `${(20 / (deep + 62)) * 100}%`, width: `${(700 / 740) * 100}%`, height: `${(deep / (deep + 62)) * 100}%`, gridTemplateColumns: `repeat(${W}, 1fr)` }}
        onClick={mode.kind === 'intro' ? onSkipIntro : undefined}
      >
        {Array.from({ length: tiles }, (_, t) => {
          const isFree = lay.free.has(t);
          const label = napkinSet.has(t) ? 'napkin' : isFree ? 'empty' : tileName(desk.grid[t]);
          return (
            <button
              key={t}
              type="button"
              tabIndex={interactive && isFree ? 0 : -1}
              aria-label={`Row ${row(t) + 1}, column ${col(t) + 1}: ${label}`}
              disabled={!interactive}
              className="h-full w-full cursor-pointer bg-transparent outline-none focus-visible:rounded-xl focus-visible:ring-4 focus-visible:ring-book-blue disabled:cursor-default"
              onClick={interactive && onTile ? () => onTile(t) : undefined}
              style={{ pointerEvents: mode.kind === 'intro' ? 'none' : undefined }}
            />
          );
        })}
      </div>
    </div>
  );
}

function tileName(ch: string | undefined): string {
  if (ch === 'B') return 'books';
  if (ch === '~') return 'coffee';
  if (ch === '2') return 'second cup';
  return ITEM_NAMES[ch ?? ''] ?? 'desk';
}
