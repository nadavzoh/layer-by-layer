import { memo } from 'react';
import { INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export interface CoverageSeries {
  id: string;
  label: string;
  /** Stroke pattern that tells this line from the others without colour */
  dash?: string;
  /** Tester clock cycles spent, and the share of all faults caught by then (0 to 1) */
  points: { cycles: number; share: number }[];
}

const TICK = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;
const NAME = { fontFamily: TYPOGRAPHY.sans, fontSize: 13, fontWeight: 600, fill: INK.primary } as const;
const halo = { stroke: SURFACES.draft, strokeWidth: 4, paintOrder: 'stroke' } as const;

const CW = 660;
const CH = 380;
const PAD = { left: 62, right: 22, top: 26, bottom: 50 };

/** Share of faults caught against tester clock cycles, on a scale of decades. Every line is named in a key inside the plot. */
function CoverageChartImpl({ series, ceiling, ceilingLabel, summary }: { series: CoverageSeries[]; ceiling: number; ceilingLabel: string; summary: string }) {
  const all = series.flatMap((s) => s.points.map((p) => p.cycles));
  const lo = Math.floor(Math.log10(Math.min(...all)) * 2) / 2;
  const hi = Math.ceil(Math.log10(Math.max(...all)) * 2) / 2;
  const X = (cycles: number) => PAD.left + ((Math.log10(cycles) - lo) / (hi - lo)) * (CW - PAD.left - PAD.right);
  const Y = (share: number) => PAD.top + (1 - share) * (CH - PAD.top - PAD.bottom);
  const decades: number[] = [];
  for (let d = Math.ceil(lo); d <= Math.floor(hi); d++) decades.push(10 ** d);
  const keyX = CW - PAD.right - 236;
  const keyY = CH - PAD.bottom - 14 - series.length * 24;
  return (
    <svg viewBox={`0 0 ${CW} ${CH}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
        <g key={v}>
          <path d={`M${PAD.left} ${Y(v)}H${CW - PAD.right}`} stroke={v === 0 ? SURFACES.inkLine : SURFACES.line} strokeWidth={v === 0 ? 1.25 : 1} />
          <text x={PAD.left - 10} y={Y(v) + 4} textAnchor="end" {...TICK}>
            {(v * 100).toFixed(0)}%
          </text>
        </g>
      ))}
      {decades.map((d) => (
        <g key={d}>
          <path d={`M${X(d)} ${CH - PAD.bottom}v6`} stroke={SURFACES.inkLine} strokeWidth={1.25} />
          <text x={X(d)} y={CH - PAD.bottom + 21} textAnchor="middle" {...TICK}>
            {d.toLocaleString('en-US')}
          </text>
        </g>
      ))}
      <text x={(PAD.left + CW - PAD.right) / 2} y={CH - 8} textAnchor="middle" {...TICK}>
        tester clock cycles
      </text>

      <path d={`M${PAD.left} ${Y(ceiling)}H${CW - PAD.right}`} stroke={INK.primary} strokeWidth={1} strokeDasharray="2 4" />
      <text x={PAD.left + 8} y={Y(ceiling) - 7} {...TICK} fill={INK.primary} {...halo}>
        {ceilingLabel}
      </text>

      {series.map((s) => (
        <g key={s.id}>
          <path
            d={s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.cycles).toFixed(1)} ${Y(p.share).toFixed(1)}`).join('')}
            fill="none"
            stroke={INK.primary}
            strokeWidth={2.25}
            strokeDasharray={s.dash}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {s.points.length <= 16 && s.points.map((p) => <circle key={p.cycles} cx={X(p.cycles)} cy={Y(p.share)} r={3} fill={INK.primary} />)}
        </g>
      ))}

      <g transform={`translate(${keyX} ${keyY})`}>
        {series.map((s, i) => (
          <g key={s.id} transform={`translate(0 ${i * 24})`}>
            <path d="M0 0H40" stroke={INK.primary} strokeWidth={2.25} strokeDasharray={s.dash} strokeLinecap="round" />
            <text x={50} y={4.5} {...NAME}>
              {s.label}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export const CoverageChart = memo(CoverageChartImpl);
