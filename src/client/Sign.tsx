/** The office sign the whole subreddit shares. */
export function Sign({ days, note, compact }: { days: number | null; note?: string | undefined; compact?: boolean }) {
  return (
    <div className={`rounded-[18px] border-[2.5px] border-ink bg-cream px-3 ${compact ? 'py-2' : 'py-2.5'}`} style={{ boxShadow: '0 3px 0 #2B2118' }}>
      <div className="flex items-center gap-3">
        <p className={`display flex-1 leading-tight ${compact ? 'text-[15px]' : 'text-[16px]'}`}>Days since the cat got the laptop:</p>
        <span
          className={`display min-w-[54px] rounded-xl bg-ink px-2 text-center leading-none text-napkin ${compact ? 'py-1.5 text-[28px]' : 'py-2 text-[32px]'}`}
          aria-label={days === null ? 'loading' : String(days)}
        >
          {days ?? ' '}
        </span>
      </div>
      {note && <p className="mt-1.5 text-[13px] leading-snug opacity-85">{note}</p>}
    </div>
  );
}
