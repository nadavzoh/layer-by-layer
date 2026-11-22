import { memo } from 'react';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export type SegmentKind = 'clock' | 'shared' | 'flop' | 'logic';

export interface TimelineRow {
  id: string;
  label: string;
  sublabel?: string;
  /** Row is announced but not drawn yet */
  pending?: boolean;
  /** Where the bar begins, in ns */
  start: number;
  segments: { length: number; kind: SegmentKind }[];
  /** The time the row is measured against */
  marker?: { at: number; label: string };
  /** The span between the marker and the end of the bar, and whether it is on the right side of it */
  verdict?: { pass: boolean; label: string };
  /** A span given back at the end of the bar, drawn as a bracket: before the end when the bar was too long, after it when it was too short */
  givenBack?: { amount: number; label: string; side: 'before' | 'after' };
  note?: string;
}

export const TIMELINE_SWATCHES = {
  clock: SURFACES.line,
  flop: SURFACES.fiducial,
  logic: INK.separator,
  pass: ACCENTS.mint,
  fail: ACCENTS.rose,
} as const;

const TEXT = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;
const NICE_STEPS = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10];

function fillOf(kind: SegmentKind, hatch: string): string {
  if (kind === 'shared') return `url(#${hatch})`;
  if (kind === 'clock') return TIMELINE_SWATCHES.clock;
  if (kind === 'flop') return TIMELINE_SWATCHES.flop;
  return TIMELINE_SWATCHES.logic;
}

/** Rows of delays laid end to end on one time axis, each measured against a marker. */
export const PathTimeline = memo(function PathTimeline({
  rows,
  maxNs,
  summary,
  idPrefix,
}: {
  rows: TimelineRow[];
  /** Largest time the axis must show */
  maxNs: number;
  summary: string;
  /** Makes the pattern ids unique when two timelines share a page */
  idPrefix: string;
}) {
  const W = 760;
  const LEFT = 132;
  const RIGHT = 132;
  const TOP = 14;
  const ROW = 74;
  const BAR = 22;
  const axisY = TOP + rows.length * ROW + 4;
  const H = axisY + 40;
  const step = NICE_STEPS.find((s) => maxNs / s <= 8) ?? 10;
  const top = Math.max(step, Math.ceil((maxNs * 1.02) / step) * step);
  const x = (t: number) => LEFT + (t / top) * (W - LEFT - RIGHT);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const hatch = `${idPrefix}-hatch`;
  // As many decimals as the step itself has, so that 2.5 is not printed as 3.
  const tickDigits = (String(step).split('.')[1] ?? '').length;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      <defs>
        <pattern id={hatch} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={6} height={6} fill={TIMELINE_SWATCHES.clock} />
          <line x1={0} y1={0} x2={0} y2={6} stroke={INK.separator} strokeWidth={2} />
        </pattern>
      </defs>

      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={TOP - 4} y2={axisY} stroke={SURFACES.line} strokeWidth={1} />
          <text x={x(t)} y={axisY + 17} textAnchor="middle" {...TEXT}>
            {t.toFixed(tickDigits)}
          </text>
        </g>
      ))}
      <line x1={LEFT} x2={W - RIGHT} y1={axisY} y2={axisY} stroke={INK.separator} strokeWidth={1.5} />
      <text x={W - RIGHT + 22} y={axisY + 17} {...TEXT}>
        ns
      </text>

      {rows.map((row, r) => {
        const y = TOP + r * ROW + 20;
        const mid = y + BAR / 2;
        let cursor = row.start;
        const end = row.start + row.segments.reduce((s, seg) => s + seg.length, 0);
        const marker = row.marker;
        const spanFrom = marker ? Math.min(marker.at, end) : end;
        const spanTo = marker ? Math.max(marker.at, end) : end;
        const back = row.givenBack;
        const backFrom = back ? (back.side === 'before' ? end - back.amount : end) : end;
        const backTo = back ? (back.side === 'before' ? end : end + back.amount) : end;
        const labelX = x(back ? backTo : spanTo) + 10;
        return (
          <g key={row.id} opacity={row.pending ? 0.45 : 1}>
            <text x={12} y={row.sublabel ? mid - 3 : mid + 4} {...TEXT} fontFamily={TYPOGRAPHY.sans} fontSize={14} fontWeight={700} fill={INK.primary}>
              {row.label}
            </text>
            {row.sublabel && (
              <text x={12} y={mid + 13} {...TEXT} fontSize={11.5}>
                {row.sublabel}
              </text>
            )}
            {row.pending ? (
              <line x1={x(0)} x2={W - RIGHT} y1={mid} y2={mid} stroke={INK.separator} strokeWidth={1.5} strokeDasharray="4 5" />
            ) : (
              <>
                {row.segments.map((seg, i) => {
                  const x0 = x(cursor);
                  cursor += seg.length;
                  const w = x(cursor) - x0;
                  return <rect key={i} x={x0} y={y} width={Math.max(0.5, w)} height={BAR} fill={fillOf(seg.kind, hatch)} stroke={SURFACES.draft} strokeWidth={w > 4 ? 1 : 0} />;
                })}
                <rect x={x(row.start)} y={y} width={x(end) - x(row.start)} height={BAR} fill="none" stroke={SURFACES.inkLine} strokeWidth={1.5} />
                {marker && row.verdict && spanTo - spanFrom > 0 && (
                  <rect
                    x={x(spanFrom)}
                    y={y + BAR + 4}
                    width={Math.max(2, x(spanTo) - x(spanFrom))}
                    height={9}
                    fill={row.verdict.pass ? TIMELINE_SWATCHES.pass : TIMELINE_SWATCHES.fail}
                    stroke={SURFACES.inkLine}
                    strokeWidth={1.5}
                  />
                )}
                {marker && (
                  <>
                    <line x1={x(marker.at)} x2={x(marker.at)} y1={y - 7} y2={y + BAR + 13} stroke={SURFACES.inkLine} strokeWidth={2.5} />
                    <text x={x(marker.at)} y={y - 11} textAnchor="middle" {...TEXT} fontSize={11.5} fontWeight={700} fill={INK.primary}>
                      {marker.label}
                    </text>
                  </>
                )}
                {back && back.amount > 0 && (
                  <g>
                    <line x1={x(backFrom)} x2={x(backTo)} y1={y + BAR + 8} y2={y + BAR + 8} stroke={SURFACES.inkLine} strokeWidth={2} />
                    <line x1={x(backFrom)} x2={x(backFrom)} y1={y + BAR + 3} y2={y + BAR + 13} stroke={SURFACES.inkLine} strokeWidth={2} />
                    <line x1={x(backTo)} x2={x(backTo)} y1={y + BAR + 3} y2={y + BAR + 13} stroke={SURFACES.inkLine} strokeWidth={2} />
                  </g>
                )}
                {(row.verdict || row.givenBack) && (
                  <text x={labelX} y={mid + 4} {...TEXT} fontSize={12.5} fontWeight={700} fill={INK.primary}>
                    {row.verdict?.label ?? row.givenBack?.label}
                  </text>
                )}
                {row.note && (
                  <text x={x(row.start)} y={y + BAR + 28} {...TEXT} fontSize={11.5}>
                    {row.note}
                  </text>
                )}
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
});
