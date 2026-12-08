// Hand-drawn desk pieces, flat colour, seen from above. One tile is 100 units.
import type { CSSProperties, ReactNode } from 'react';

export const C = {
  cream: '#F3E9DC',
  oak: '#D9B48A',
  edge: '#B98E63',
  ink: '#2B2118',
  coffee: '#4A2C1A',
  coffeeHi: '#7A4A2B',
  napkin: '#FFFDF7',
  saved: '#2F8F6B',
  lost: '#C2452D',
  books: ['#3D5A80', '#9C6644', '#6B8F71'],
  paw: '#F2A65A',
} as const;

type At = { x: number; y: number };

/** Rotates a piece around the centre of its tile. */
function Spin({ x, y, deg, w = 100, children }: At & { deg: number; w?: number; children: ReactNode }) {
  return <g transform={`translate(${x} ${y}) rotate(${deg} ${w / 2} 50)`}>{children}</g>;
}

/**
 * How the books on tile `t` look. It depends on the tile alone, so adding or lifting a book never
 * changes the others. Blue and brown only: green is the notebook's, and must not be mistaken for it.
 */
export function bookLook(t: number): { color: string; under: string | null; deg: number } {
  return {
    color: C.books[t % 2]!,
    under: t % 3 === 0 ? C.books[(t + 1) % 2]! : null,
    deg: [-5, 3, -2, 6, 1, -4][t % 6]!,
  };
}

export function Book({ x, y, seed }: At & { seed: number }) {
  const { color, under, deg } = bookLook(seed);
  return (
    <Spin x={x} y={y} deg={deg}>
      {/* a thinner book underneath shows the stack */}
      {under && <rect x="12" y="14" width="80" height="74" rx="9" fill={under} stroke={C.ink} strokeWidth="3.5" transform="rotate(-7 50 50)" />}
      <rect x="9" y="17" width="82" height="74" rx="10" fill={C.edge} />
      <rect x="9" y="9" width="82" height="74" rx="10" fill={color} stroke={C.ink} strokeWidth="4" />
      <rect x="19" y="9" width="9" height="74" fill={C.ink} opacity="0.2" />
      <rect x="72" y="16" width="12" height="60" rx="3" fill={C.napkin} />
      <path d="M76 22v48M80 22v48" stroke={C.ink} strokeOpacity="0.18" strokeWidth="1.5" />
      <rect x="36" y="30" width="26" height="9" rx="3" fill={C.napkin} opacity="0.85" />
    </Spin>
  );
}

/** The laptop covers two tiles side by side, or one above the other when `tall`. */
export function Laptop({ x, y, tall = false }: At & { tall?: boolean }) {
  const keys: ReactNode[] = [];
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 11; k++) {
      keys.push(<rect key={`${r}-${k}`} x={30 + k * 13} y={56 + r * 8} width="9.5" height="5" rx="1.5" fill={C.ink} opacity="0.72" />);
    }
  }
  const body = (
    <>
      <rect x="10" y="7" width="180" height="42" rx="11" fill={C.ink} />
      <rect x="20" y="14" width="160" height="28" rx="5" fill={C.books[0]} />
      <path d="M128 14l-30 28h-16l30-28z" fill={C.napkin} opacity="0.16" />
      <rect x="10" y="45" width="180" height="42" rx="11" fill={C.napkin} stroke={C.ink} strokeWidth="4" />
      {keys}
      <rect x="78" y="80" width="44" height="4" rx="2" fill={C.ink} opacity="0.25" />
    </>
  );
  // The card edge under it always sits lower down the desk, whichever way the laptop faces.
  return tall ? (
    <g transform={`translate(${x} ${y})`}>
      <rect x="13" y="20" width="80" height="176" rx="12" fill={C.edge} />
      <g transform="rotate(90 50 50)">{body}</g>
    </g>
  ) : (
    <g transform={`translate(${x} ${y})`}>
      <rect x="10" y="17" width="180" height="76" rx="12" fill={C.edge} />
      {body}
    </g>
  );
}

export function Phone({ x, y }: At) {
  return (
    <Spin x={x} y={y} deg={-9}>
      <rect x="28" y="18" width="48" height="76" rx="11" fill={C.edge} />
      <rect x="26" y="11" width="48" height="76" rx="11" fill={C.ink} />
      <rect x="31" y="19" width="38" height="58" rx="5" fill={C.books[0]} />
      <path d="M31 40l24-21h10L31 52z" fill={C.napkin} opacity="0.16" />
      <circle cx="50" cy="82" r="2.6" fill={C.napkin} opacity="0.7" />
    </Spin>
  );
}

export function Notebook({ x, y }: At) {
  const rings: ReactNode[] = [];
  for (let i = 0; i < 6; i++) rings.push(<circle key={i} cx="20" cy={22 + i * 11.5} r="4.2" fill={C.napkin} stroke={C.ink} strokeWidth="2.5" />);
  return (
    <Spin x={x} y={y} deg={7}>
      <rect x="18" y="16" width="68" height="78" rx="7" fill={C.edge} />
      <rect x="18" y="9" width="68" height="78" rx="7" fill={C.books[2]} stroke={C.ink} strokeWidth="4" />
      <rect x="38" y="26" width="38" height="15" rx="3" fill={C.napkin} />
      <path d="M43 33.5h26" stroke={C.ink} strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
      {rings}
    </Spin>
  );
}

export function Cookie({ x, y }: At) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="51" cy="57" r="31" fill={C.edge} opacity="0.9" />
      <path
        d="M50 19a31 31 0 1 0 31 33 10 10 0 0 1-11-11 9 9 0 0 1-9-11 10 10 0 0 1-11-11z"
        fill={C.paw}
        stroke={C.ink}
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <circle cx="38" cy="42" r="4.5" fill={C.coffee} />
      <circle cx="56" cy="61" r="5" fill={C.coffee} />
      <circle cx="35" cy="64" r="4" fill={C.coffee} />
      <circle cx="61" cy="40" r="3.2" fill={C.coffee} />
      <circle cx="47" cy="74" r="3" fill={C.coffee} />
    </g>
  );
}

/**
 * A mug on its side, mouth pointing along `deg` (0 = right). Drawn in its own box
 * centred on the tile so CSS can tip it over.
 */
export function Cup({ x, y, deg, label, className, style }: At & { deg: number; label?: string | undefined; className?: string | undefined; style?: CSSProperties | undefined }) {
  return (
    <g transform={`translate(${x + 50} ${y + 50}) rotate(${deg})`}>
      <g className={className} style={style}>
        <rect x="-34" y="-20" width="58" height="42" rx="9" fill={C.edge} transform="translate(0 6)" />
        <path d="M-18 -21c-10 -16 -26 -10 -24 2" fill="none" stroke={C.ink} strokeWidth="6" strokeLinecap="round" />
        <path d="M-18 -21c-10 -16 -26 -10 -24 2" fill="none" stroke={C.napkin} strokeWidth="2.5" strokeLinecap="round" />
        <rect x="-34" y="-22" width="58" height="42" rx="9" fill={C.napkin} stroke={C.ink} strokeWidth="4" />
        <rect x="-24" y="-22" width="10" height="42" fill={C.lost} opacity="0.85" />
        <ellipse cx="25" cy="-1" rx="9" ry="20" fill={C.napkin} stroke={C.ink} strokeWidth="4" />
        <ellipse cx="26" cy="-1" rx="5" ry="14" fill={C.coffee} />
      </g>
      {label && (
        <g transform={`rotate(${-deg})`}>
          <circle cx="-26" cy="-30" r="15" fill={C.ink} />
          <text x="-26" y="-24.5" textAnchor="middle" fontSize="18" fill={C.napkin} className="display">
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

/** A full mug standing upright, seen from above. Late-cup days only: it tips at the step on its badge. */
export function MugUp({ x, y, deg, label, className, style }: At & { deg: number; label?: string | undefined; className?: string | undefined; style?: CSSProperties | undefined }) {
  return (
    <g transform={`translate(${x + 50} ${y + 50})`}>
      <g className={className} style={style}>
        <g transform={`rotate(${deg + 90})`}>
          <path d="M-12 -27c0 -22 24 -22 24 0" fill="none" stroke={C.ink} strokeWidth="11" strokeLinecap="round" />
          <path d="M-12 -27c0 -22 24 -22 24 0" fill="none" stroke={C.napkin} strokeWidth="4.5" strokeLinecap="round" />
        </g>
        <circle cx="2" cy="7" r="31" fill={C.edge} />
        <circle cx="0" cy="0" r="31" fill={C.napkin} stroke={C.ink} strokeWidth="4" />
        <circle cx="0" cy="0" r="31" fill="none" stroke={C.lost} strokeOpacity="0.85" strokeWidth="5" strokeDasharray="34 160" transform="rotate(200)" />
        <circle cx="0" cy="0" r="22.5" fill={C.coffee} />
        <ellipse cx="-7" cy="-9" rx="9" ry="5" fill={C.coffeeHi} transform="rotate(-25 -7 -9)" />
      </g>
      {label && (
        <g>
          <circle cx="27" cy="-27" r="16" fill={C.ink} stroke={C.napkin} strokeWidth="3" />
          <text x="27" y="-20.5" textAnchor="middle" fontSize="19" fill={C.napkin} className="display">
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

export function Napkin({ x, y, className }: At & { className?: string | undefined }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={className}>
        <rect x="8" y="12" width="84" height="84" rx="9" fill={C.edge} opacity="0.6" />
        <rect x="8" y="6" width="84" height="84" rx="9" fill={C.napkin} stroke={C.ink} strokeOpacity="0.28" strokeWidth="2.5" />
        <path d="M14 12l72 72" stroke={C.ink} strokeOpacity="0.07" strokeWidth="3" />
        <path d="M92 52v-37a9 9 0 0 0-9-9h-37z" fill={C.ink} opacity="0.045" />
        <path d="M66 6l26 26" stroke={C.ink} strokeOpacity="0.12" strokeWidth="2" />
      </g>
    </g>
  );
}

/** The cat's paw, reaching in along `deg` (0 = from the left edge towards the right). */
export function Paw({ x, y, deg, size = 1, className, style }: At & { deg: number; size?: number; className?: string | undefined; style?: CSSProperties | undefined }) {
  return (
    <g transform={`translate(${x + 50} ${y + 50}) rotate(${deg}) scale(${size})`}>
      <g className={className} style={style}>
        <path d="M-420 0H-44" stroke={C.ink} strokeWidth="62" strokeLinecap="round" />
        <path d="M-420 0H-44" stroke={C.paw} strokeWidth="54" strokeLinecap="round" />
        <path d="M-140 -14h40M-180 12h40M-230 -10h44" stroke={C.ink} strokeOpacity="0.18" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="-34" cy="0" rx="15" ry="19" fill={C.napkin} stroke={C.ink} strokeOpacity="0.3" strokeWidth="2" />
        <circle cx="-12" cy="-19" r="8" fill={C.napkin} />
        <circle cx="-4" cy="-6" r="8" fill={C.napkin} />
        <circle cx="-4" cy="8" r="8" fill={C.napkin} />
        <circle cx="-12" cy="21" r="8" fill={C.napkin} />
      </g>
    </g>
  );
}

export function Tick({ x, y, delay }: At & { delay: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="tick" style={{ ['--delay' as string]: `${delay}ms` }}>
        <circle cx="0" cy="0" r="17" fill={C.saved} stroke={C.napkin} strokeWidth="4" />
        <path d="M-7.5 0.5l5 5 9.5-10" fill="none" stroke={C.napkin} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  );
}

/** The feed card and home screen picture: the paw mid-push, the puddle reaching for the laptop. */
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

/** The feed card's picture. `alive` (the home screen only) has the paw nudge the mug now and then, as if it might again. */
export function DeskScene({ alive = false }: { alive?: boolean } = {}) {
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
        <g className={alive ? 'scene-wobble' : undefined}>
          <g transform="rotate(-14 330 102)">
            <Cup x={280} y={52} deg={180} />
          </g>
        </g>
        <g className={alive ? 'scene-nudge' : undefined}>
          <Paw x={336} y={56} deg={180} />
        </g>
      </g>
    </svg>
  );
}
