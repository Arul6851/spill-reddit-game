// The cat's face on the result card. It is kept out of art.tsx so the feed card does not carry it.
import { C } from './art';

export type CatMood = 'furious' | 'grumpy' | 'pleased' | 'smug';

const CAT_SAYS: Record<CatMood, string> = {
  furious: 'The cat is furious',
  grumpy: 'The cat is not impressed',
  pleased: 'The cat is pleased',
  smug: 'The cat is very pleased',
};

/** The cat, at last: its opinion of the result. Furious when the desk is spotless, smug when everything is lost. */
export function CatFace({ mood, size = 56, peek = false }: { mood: CatMood; size?: number; peek?: boolean }) {
  const line = { fill: 'none', stroke: C.ink, strokeWidth: 3.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg className={`${peek ? 'cat-peek' : 'cat-face'} cat-${mood}`} width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={CAT_SAYS[mood]}>
      {/* ears, flat back when furious */}
      <g transform={mood === 'furious' ? 'rotate(-14 26 34)' : undefined}>
        <path d="M14 44L20 9l28 18z" fill={C.paw} stroke={C.ink} strokeWidth="4" strokeLinejoin="round" />
        <path d="M22 34l2.5-15 12 8z" fill={C.napkin} />
      </g>
      <g transform={mood === 'furious' ? 'rotate(14 74 34)' : undefined}>
        <path d="M86 44L80 9 52 27z" fill={C.paw} stroke={C.ink} strokeWidth="4" strokeLinejoin="round" />
        <path d="M78 34l-2.5-15-12 8z" fill={C.napkin} />
      </g>
      <ellipse cx="50" cy="58" rx="40" ry="33" fill={C.paw} stroke={C.ink} strokeWidth="4" />
      <path d="M50 27v9M39 29l2.5 8M61 29l-2.5 8" fill="none" stroke={C.ink} strokeOpacity="0.2" strokeWidth="4.5" strokeLinecap="round" />
      <ellipse cx="50" cy="72" rx="19" ry="12.5" fill={C.napkin} />
      <path d="M45.5 63.5h9l-4.5 5z" fill={C.ink} stroke={C.ink} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M29 70L9 66M29 75L8 77M71 70l20-4M71 75l21 2" fill="none" stroke={C.ink} strokeWidth="2.4" strokeLinecap="round" />

      {mood === 'furious' && (
        <>
          <path d="M23 41l19 9M77 41l-19 9" {...line} strokeWidth="5" />
          <circle cx="34" cy="54" r="4.6" fill={C.ink} />
          <circle cx="66" cy="54" r="4.6" fill={C.ink} />
          <path d="M40 81q10-9 20 0" {...line} />
          <path d="M43.5 77.5l2 4.5 2.5-5zM56.5 77.5l-2 4.5-2.5-5z" fill={C.napkin} stroke={C.ink} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M84 12q4 3 0 7M92 15q-4 3-8 0M88 23q-3-4 2-7M81 19q4-1 7 3" fill="none" stroke={C.lost} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {mood === 'grumpy' && (
        <>
          <path d="M24 47h19M57 47h19" {...line} strokeWidth="4.6" />
          <circle cx="34" cy="54.5" r="4.2" fill={C.ink} />
          <circle cx="66" cy="54.5" r="4.2" fill={C.ink} />
          <path d="M42 79q8-4 16 0" {...line} />
        </>
      )}
      {mood === 'pleased' && (
        <>
          <circle cx="34" cy="53" r="5" fill={C.ink} />
          <circle cx="66" cy="53" r="5" fill={C.ink} />
          <circle cx="35.8" cy="51.2" r="1.6" fill={C.napkin} />
          <circle cx="67.8" cy="51.2" r="1.6" fill={C.napkin} />
          <path d="M50 69q-5 9-12 3M50 69q5 9 12 3" {...line} />
        </>
      )}
      {mood === 'smug' && (
        <>
          <path d="M25 55q9-10 18 0M57 55q9-10 18 0" {...line} strokeWidth="4.4" />
          <path d="M50 69q-6 11-14 3M50 69q6 11 14 3" {...line} />
          <ellipse cx="23" cy="66" rx="5.5" ry="3.4" fill={C.lost} opacity="0.35" />
          <ellipse cx="77" cy="66" rx="5.5" ry="3.4" fill={C.lost} opacity="0.35" />
        </>
      )}
    </svg>
  );
}

/** The cat's mood for an outcome, matching the headline. */
export function catMood(o: { saved: string[]; lost: string[]; laptopSaved: boolean }): CatMood {
  if (o.lost.length === 0) return 'furious';
  if (o.saved.length === 0) return 'smug';
  return o.laptopSaved ? 'grumpy' : 'pleased';
}
