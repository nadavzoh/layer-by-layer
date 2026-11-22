import type { ReactNode } from 'react';

/** Body paragraph style shared by topic pages. */
export const PROSE = 'prose-measure mt-3 text-[16px] leading-[1.7] text-ds-ink-body';

export function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="font-ds-display text-[28px] font-extrabold text-ds-ink">{children}</h2>;
}

export function LoadingNote({ error, what }: { error: string | null; what: string }) {
  return (
    <p className="mt-10 font-ds-mono text-xs font-semibold text-ds-muted" role={error ? 'alert' : 'status'}>
      {error ?? `Loading ${what}...`}
    </p>
  );
}

/** A labelled reading inside a lab: a number with the sentence that makes it mean something. */
export function Meter({
  label,
  value,
  detail,
  highlight = false,
  onSheet = false,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  highlight?: boolean;
  /** Use on a draft-coloured panel, where the meter needs a white fill to stand out */
  onSheet?: boolean;
}) {
  return (
    <div className={`ds-meter ${highlight ? 'ds-meter-highlight' : onSheet ? '!bg-ds-sheet' : ''}`}>
      <div className="text-xs font-semibold text-ds-muted">{label}</div>
      <div className="mt-1 text-[17px] font-bold leading-snug text-ds-ink">{value}</div>
      {detail && <div className="mt-1 font-ds-sans text-[13px] leading-snug text-ds-muted">{detail}</div>}
    </div>
  );
}
