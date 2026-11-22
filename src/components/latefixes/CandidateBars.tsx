import { memo } from 'react';
import type { LateFixCandidate } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export const CANDIDATE_SWATCHES = { fail: ACCENTS.rose, pass: ACCENTS.mint } as const;

const TEXT = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;

/**
 * One row per swap the timer tried: the worst slack it would leave.
 * Bars grow leftwards from the deadline, so a shorter bar is a better swap.
 */
function CandidateBarsImpl({
  candidates,
  nowNs,
  showChosen,
  summary,
}: {
  candidates: LateFixCandidate[];
  /** Worst slack with no swap at all */
  nowNs: number;
  /** Mark the swaps that are on the change list */
  showChosen: boolean;
  summary: string;
}) {
  const W = 760;
  const LEFT = 214;
  const RIGHT = 96;
  const TOP = 30;
  const ROW = 30;
  const BAR = 16;
  const lowest = Math.min(nowNs, ...candidates.map((c) => c.worstNs));
  const highest = Math.max(0, ...candidates.map((c) => c.worstNs));
  const step = 0.1;
  const min = Math.floor(lowest / step - 0.2) * step;
  const max = Math.max(step, Math.ceil(highest / step) * step);
  const x = (v: number) => LEFT + ((v - min) / (max - min)) * (W - LEFT - RIGHT);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const bottom = TOP + candidates.length * ROW;

  return (
    <svg viewBox={`0 0 ${W} ${bottom + 44}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      {ticks.map((t) => (
        <g key={t.toFixed(2)}>
          <line x1={x(t)} x2={x(t)} y1={TOP - 6} y2={bottom} stroke={SURFACES.line} strokeWidth={1} />
          <text x={x(t)} y={bottom + 17} textAnchor="middle" {...TEXT}>
            {Math.abs(t) < 1e-9 ? '0' : t.toFixed(1)}
          </text>
        </g>
      ))}
      <text x={W - RIGHT + 24} y={bottom + 17} {...TEXT}>
        ns
      </text>
      <text x={LEFT + (W - LEFT - RIGHT) / 2} y={bottom + 37} textAnchor="middle" {...TEXT} fontFamily={TYPOGRAPHY.sans} fontSize={12.5}>
        Worst slack the timer expects, slow scene
      </text>

      {candidates.map((c, i) => {
        const y = TOP + i * ROW + (ROW - BAR) / 2;
        const pass = c.worstNs >= 0;
        const from = Math.min(x(0), x(c.worstNs));
        const width = Math.abs(x(c.worstNs) - x(0));
        const marked = showChosen && c.chosen;
        const dim = showChosen && !c.chosen;
        return (
          <g key={`${c.instance}-${c.to}`}>
            <text x={12} y={y + BAR - 3} {...TEXT} fontSize={12.5} fontWeight={marked ? 700 : 400} fill={dim ? INK.muted : INK.primary}>
              {`${c.instance}  ${c.from} to ${c.to}`}
            </text>
            <rect
              x={from}
              y={y}
              width={Math.max(1.5, width)}
              height={BAR}
              fill={pass ? CANDIDATE_SWATCHES.pass : CANDIDATE_SWATCHES.fail}
              fillOpacity={dim ? 0.4 : 1}
              stroke={dim ? SURFACES.fiducial : SURFACES.inkLine}
              strokeWidth={marked ? 2.5 : 1.25}
            />
            <text x={pass ? x(c.worstNs) + 8 : from - 8} y={y + BAR - 3} textAnchor={pass ? 'start' : 'end'} {...TEXT} fontSize={12} fontWeight={marked || !dim ? 700 : 400} fill={dim ? INK.muted : INK.primary}>
              {c.worstNs.toFixed(2)}
            </text>
          </g>
        );
      })}

      <line x1={x(0)} x2={x(0)} y1={TOP - 10} y2={bottom} stroke={SURFACES.inkLine} strokeWidth={2.5} />
      <text x={x(0)} y={TOP - 15} textAnchor="middle" {...TEXT} fontSize={11.5} fontWeight={700} fill={INK.primary}>
        on time
      </text>
      <line x1={x(nowNs)} x2={x(nowNs)} y1={TOP - 10} y2={bottom} stroke={SURFACES.inkLine} strokeWidth={1.75} strokeDasharray="5 4" />
      <text x={x(nowNs)} y={TOP - 15} textAnchor="middle" {...TEXT} fontSize={11.5} fontWeight={700} fill={INK.primary}>
        no swap
      </text>
    </svg>
  );
}

export const CandidateBars = memo(CandidateBarsImpl);
