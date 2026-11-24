import type { ReactNode } from 'react';
import { Meter } from './prose';

/*
 * Controls and panels that the labs of a topic share: the step buttons, the
 * legend swatch, and the text panel beside the drawing.
 */

export const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';
export const INLINE_LINK = 'font-semibold text-ds-mint-deep underline';
export const NUM = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
export const HEAD_ROW = 'border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted';
export const CAPTION = 'border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink';
export const LAB_TOOLBAR = 'flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5';
export const LAB_GRID = 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]';
export const LAB_STAGE = 'min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]';
export const LAB_LEGEND = 'mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2';

export function count(value: number): string {
  return value.toLocaleString('en-US');
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}

export function StepControls({ steps, index, onChange }: { steps: { id: string; label: string }[]; index: number; onChange: (index: number) => void }) {
  return (
    <>
      <div className="flex gap-2.5">
        <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => onChange(index - 1)}>
          Previous step
        </button>
        <button type="button" className="ds-btn ds-btn-compact ds-btn-primary" disabled={index === steps.length - 1} onClick={() => onChange(index + 1)}>
          Next step
        </button>
      </div>
      <ol className="flex flex-wrap gap-1.5" aria-label="Jump to a step">
        {steps.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              aria-current={i === index ? 'step' : undefined}
              onClick={() => onChange(i)}
              className={`rounded-[8px] border-[1.5px] px-3 py-2 text-[13px] font-semibold transition-colors ${
                i === index
                  ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                  : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
              }`}
            >
              <span className="font-ds-mono font-bold">{i + 1}</span> {s.label}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

/** A row of mutually exclusive choices, drawn as one segmented control. */
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className = '',
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div className={`ds-segmented ${className}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.id)}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          className={`ds-segmented-item ${o.id === value ? 'is-active' : ''}`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Swatch({ color, line = false, dashed = false, children }: { color: string; line?: boolean; dashed?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ds-ink-body">
      {line ? (
        <span className="h-[3px] w-5 shrink-0" style={{ backgroundColor: color }} aria-hidden />
      ) : (
        <span
          className={`h-3 w-5 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line ${dashed ? 'border-dashed' : ''}`}
          style={{ backgroundColor: color }}
          aria-hidden
        />
      )}
      {children}
    </span>
  );
}

export interface PanelMeter {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  highlight?: boolean;
}

export interface StepText {
  title: ReactNode;
  body: ReactNode;
  meters: PanelMeter[];
}

/** The text beside a lab drawing: a heading, a few sentences and up to four numbers. */
export function LabPanel({ kicker, text }: { kicker: string; text: StepText }) {
  return (
    <div className="space-y-4 p-5" aria-live="polite">
      <div>
        <p className="font-ds-mono text-xs font-bold text-ds-muted">{kicker}</p>
        <h3 className="mt-1.5 font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{text.title}</h3>
        <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-ds-ink-body">{text.body}</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {text.meters.map((m) => (
          <Meter key={m.label} label={m.label} value={m.value} detail={m.detail} highlight={m.highlight} />
        ))}
      </div>
    </div>
  );
}

export function StepPanel({ index, total, text }: { index: number; total: number; text: StepText }) {
  return <LabPanel kicker={`Step ${index + 1} of ${total}`} text={text} />;
}
