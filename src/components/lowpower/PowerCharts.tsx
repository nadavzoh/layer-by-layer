import { memo } from 'react';
import type { SupplyPoint } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export interface BarRow {
  label: string;
  /** Second line under the label */
  sub?: string;
  value: number;
  text: string;
  /** Drawn in grey: a figure given for comparison */
  baseline?: boolean;
  /** The row the text beside the chart is about */
  active?: boolean;
}

/** Horizontal bars to one scale, with the number written at the end of each. */
export function BarList({ title, rows, max, labelWidth = 150 }: { title: string; rows: BarRow[]; max?: number; labelWidth?: number }) {
  const top = max ?? Math.max(...rows.map((r) => r.value));
  return (
    <div className="ds-sheet overflow-hidden">
      <h3 className="border-b-[1.5px] border-ds-line bg-ds-draft px-4 py-2.5 text-[13.5px] font-semibold text-ds-ink">{title}</h3>
      <ul className="px-4 py-2.5" aria-label={title}>
        {rows.map((r) => (
          <li
            key={`${r.label}-${r.sub ?? ''}`}
            className="grid items-center gap-3 py-[5px]"
            style={{ gridTemplateColumns: `${labelWidth}px minmax(0,1fr) 84px` }}
          >
            <span className={`text-[13px] leading-tight ${r.active ? 'font-bold text-ds-ink' : 'text-ds-ink-body'}`}>
              {r.label}
              {r.sub && <span className="block font-ds-mono text-xs font-normal text-ds-muted">{r.sub}</span>}
            </span>
            <span className="h-3 rounded-[2px] bg-ds-draft" aria-hidden>
              <span
                className="block h-full rounded-[2px]"
                style={{ width: `${Math.max(0.6, (r.value / top) * 100)}%`, backgroundColor: r.baseline ? INK.separator : ACCENTS.mintDeep, opacity: r.baseline ? 0.55 : 1 }}
              />
            </span>
            <span className={`text-right font-ds-mono text-[13px] tabular-nums ${r.active ? 'font-bold text-ds-ink' : 'text-ds-ink-body'}`}>{r.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const TICK = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;
const NAME = { fontFamily: TYPOGRAPHY.sans, fontSize: 13.5, fontWeight: 700, fill: INK.primary } as const;
const halo = { stroke: SURFACES.draft, strokeWidth: 4, paintOrder: 'stroke' } as const;

const CW = 660;
const CH = 380;
const PAD = { left: 84, right: 24, top: 20, bottom: 48 };
/** The vertical axis is a ratio to the value at the nominal supply, on a scale of decades. */
const DECADES: { value: number; label: string }[] = [
  { value: 0.01, label: '1/100' },
  { value: 0.1, label: '1/10' },
  { value: 1, label: 'the same' },
  { value: 10, label: '10 times' },
];
const Y_MIN = 0.01;
const Y_MAX = 20;

/** Each curve is named at its left end, on the side of the line that the curve moves away from. */
export const SUPPLY_LINES: { id: 'delayRatio' | 'energyRatio' | 'leakageRatio'; label: string; dash?: string; labelDy: number }[] = [
  { id: 'delayRatio', label: 'Delay', labelDy: -12 },
  { id: 'energyRatio', label: 'Energy', dash: '8 5', labelDy: 24 },
  { id: 'leakageRatio', label: 'Leakage', dash: '2 5', labelDy: 24 },
];

/** Delay, switching energy and leakage of the simulated inverter against its supply, each as a ratio to its nominal value. */
function SupplyChartImpl({ points, selected, nominal, summary }: { points: SupplyPoint[]; selected: number; nominal: number; summary: string }) {
  const x0 = points[0].supplyV;
  const x1 = points[points.length - 1].supplyV;
  const X = (v: number) => PAD.left + ((v - x0) / (x1 - x0)) * (CW - PAD.left - PAD.right);
  const span = Math.log10(Y_MAX) - Math.log10(Y_MIN);
  const Y = (ratio: number) => PAD.top + ((Math.log10(Y_MAX) - Math.log10(ratio)) / span) * (CH - PAD.top - PAD.bottom);
  const sel = points.find((p) => p.supplyV === selected) ?? points[0];
  return (
    <svg viewBox={`0 0 ${CW} ${CH}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      {DECADES.map((d) => (
        <g key={d.value}>
          <path d={`M${PAD.left} ${Y(d.value)}H${CW - PAD.right}`} stroke={d.value === 1 ? SURFACES.inkLine : SURFACES.line} strokeWidth={d.value === 1 ? 1.25 : 1} />
          <text x={PAD.left - 10} y={Y(d.value) + 4} textAnchor="end" {...TICK} fill={d.value === 1 ? INK.primary : INK.muted} fontWeight={d.value === 1 ? 700 : 400}>
            {d.label}
          </text>
        </g>
      ))}
      {points.map((p) => (
        <text key={p.supplyV} x={X(p.supplyV)} y={CH - PAD.bottom + 20} textAnchor="middle" {...TICK} fontWeight={p.supplyV === nominal ? 700 : 400} fill={p.supplyV === nominal ? INK.primary : INK.muted}>
          {p.supplyV.toFixed(2).replace(/0$/, '')}
        </text>
      ))}
      <text x={(PAD.left + CW - PAD.right) / 2} y={CH - 6} textAnchor="middle" {...TICK}>
        supply voltage, V
      </text>
      <path d={`M${X(sel.supplyV)} ${PAD.top}V${CH - PAD.bottom}`} stroke={INK.primary} strokeWidth={1} strokeDasharray="3 3" />
      {SUPPLY_LINES.map((line) => (
        <g key={line.id}>
          <path
            d={points.map((p, i) => `${i ? 'L' : 'M'}${X(p.supplyV).toFixed(1)} ${Y(p[line.id]).toFixed(1)}`).join('')}
            fill="none"
            stroke={INK.primary}
            strokeWidth={2.25}
            strokeDasharray={line.dash}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <text x={X(x0) + 12} y={Y(points[0][line.id]) + line.labelDy} {...NAME} {...halo}>
            {line.label}
          </text>
          <circle cx={X(sel.supplyV)} cy={Y(sel[line.id])} r={6} fill={ACCENTS.mint} stroke={INK.primary} strokeWidth={1.75} />
        </g>
      ))}
    </svg>
  );
}

export const SupplyChart = memo(SupplyChartImpl);
