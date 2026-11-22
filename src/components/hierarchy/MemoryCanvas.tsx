import { memo } from 'react';
import type { MemoryData } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export const MEMORY_SWATCHES = {
  macro: SURFACES.fiducial,
  cells: SURFACES.grid2d,
  reference: SURFACES.sheet,
  bar: ACCENTS.mintDeep,
} as const;

const LABEL = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;
const NAME = { fontFamily: TYPOGRAPHY.sans, fontSize: 13.5, fontWeight: 700, fill: INK.primary } as const;
const halo = { stroke: SURFACES.draft, strokeWidth: 4, paintOrder: 'stroke' } as const;

function mm2(um2: number): string {
  return `${(um2 / 1e6).toFixed(2)} mm2`;
}

/** The macro, the flip-flop version and a processor core, drawn to one scale. */
function MemoryScaleImpl({ memory, showFlops, summary }: { memory: MemoryData; showFlops: boolean; summary: string }) {
  const macro = memory.macros.find((m) => m.name === memory.compare.macro) ?? memory.macros[0];
  const cellSide = Math.sqrt(memory.compare.flops.areaUm2);
  const placedSide = Math.sqrt(memory.compare.flopFootprintUm2);
  const [refW, refH] = memory.reference.sizeUm;
  const W = 760;
  const PAD = 18;
  const GAP = 90;
  const scale = (W - PAD * 2) / (macro.widthUm + GAP + placedSide);
  const s = (um: number) => um * scale;
  const H = PAD * 2 + s(placedSide) + 46;
  const leftX = PAD;
  const rightX = PAD + s(macro.widthUm + GAP);
  const top = PAD + 22;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      {/* the macro */}
      <text x={leftX} y={top - 8} {...NAME}>
        {`Memory macro, ${macro.words} words of ${macro.wordBits} bits`}
      </text>
      <rect x={leftX} y={top} width={s(macro.widthUm)} height={s(macro.heightUm)} fill={MEMORY_SWATCHES.macro} stroke={SURFACES.inkLine} strokeWidth={1.75} />
      <text x={leftX + s(macro.widthUm) / 2} y={top + s(macro.heightUm) / 2 + 4} textAnchor="middle" {...LABEL} fontWeight={700} fill={INK.primary} {...halo} stroke={MEMORY_SWATCHES.macro}>
        {`${macro.widthUm.toFixed(0)} x ${macro.heightUm.toFixed(0)} um, ${mm2(macro.areaUm2)}`}
      </text>

      {/* the processor core, for scale */}
      <g transform={`translate(${leftX} ${top + s(macro.heightUm) + 54})`}>
        <text x={0} y={-8} {...NAME}>
          {`For scale: ${memory.reference.name}`}
        </text>
        <rect width={s(refW)} height={s(refH)} fill={MEMORY_SWATCHES.reference} stroke={SURFACES.inkLine} strokeWidth={1.75} />
        <text x={s(refW) + 10} y={s(refH) / 2 + 4} {...LABEL}>
          {`${refW.toFixed(0)} x ${refH.toFixed(0)} um, ${mm2(refW * refH)}`}
        </text>
      </g>

      {/* the same memory from flip-flops */}
      {showFlops && (
        <g transform={`translate(${rightX} ${top})`}>
          <text x={0} y={-8} {...NAME}>
            The same memory from flip-flops
          </text>
          <rect width={s(placedSide)} height={s(placedSide)} fill="none" stroke={SURFACES.inkLine} strokeWidth={1.5} strokeDasharray="6 4" />
          <rect x={0} y={s(placedSide - cellSide)} width={s(cellSide)} height={s(cellSide)} fill={MEMORY_SWATCHES.cells} stroke={SURFACES.inkLine} strokeWidth={1.75} />
          <text x={s(cellSide) / 2} y={s(placedSide - cellSide / 2)} textAnchor="middle" {...LABEL} fontWeight={700} fill={INK.primary}>
            {`cells alone, ${mm2(memory.compare.flops.areaUm2)}`}
          </text>
          <text x={s(placedSide) - 10} y={20} textAnchor="end" {...LABEL} fontWeight={700} fill={INK.primary}>
            {`in rows ${memory.compare.utilizationPct}% full, ${mm2(memory.compare.flopFootprintUm2)}`}
          </text>
        </g>
      )}
    </svg>
  );
}

export const MemoryScale = memo(MemoryScaleImpl);

export interface PerBitRow {
  label: string;
  detail: string;
  um2PerBit: number;
  /** Starts a second group of rows */
  gapBefore?: boolean;
}

/** Area per stored bit, one bar per way of building the memory. */
function PerBitBarsImpl({ rows, summary }: { rows: PerBitRow[]; summary: string }) {
  const W = 760;
  const LEFT = 300;
  const RIGHT = 70;
  const TOP = 12;
  const ROW = 40;
  const BAR = 18;
  const max = Math.max(...rows.map((r) => r.um2PerBit));
  const step = max > 60 ? 20 : 10;
  const top = Math.ceil(max / step) * step;
  const x = (v: number) => LEFT + (v / top) * (W - LEFT - RIGHT);
  let y = TOP;
  const placed = rows.map((r) => {
    if (r.gapBefore) y += 14;
    const at = y;
    y += ROW;
    return { ...r, y: at };
  });
  const bottom = y;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);

  return (
    <svg viewBox={`0 0 ${W} ${bottom + 44}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={TOP - 4} y2={bottom} stroke={SURFACES.line} strokeWidth={1} />
          <text x={x(t)} y={bottom + 17} textAnchor="middle" {...LABEL}>
            {t}
          </text>
        </g>
      ))}
      <text x={LEFT + (W - LEFT - RIGHT) / 2} y={bottom + 37} textAnchor="middle" {...LABEL} fontFamily={TYPOGRAPHY.sans} fontSize={12.5}>
        Area for each stored bit, um2
      </text>
      {placed.map((r) => (
        <g key={r.label}>
          <text x={12} y={r.y + 14} {...NAME} fontSize={13}>
            {r.label}
          </text>
          <text x={12} y={r.y + 30} {...LABEL}>
            {r.detail}
          </text>
          <rect x={x(0)} y={r.y + (ROW - BAR) / 2 - 2} width={x(r.um2PerBit) - x(0)} height={BAR} fill={MEMORY_SWATCHES.bar} />
          <text x={x(r.um2PerBit) + 8} y={r.y + (ROW - BAR) / 2 + 11} {...LABEL} fontWeight={700} fill={INK.primary}>
            {r.um2PerBit.toFixed(1)}
          </text>
        </g>
      ))}
      <line x1={x(0)} x2={x(0)} y1={TOP - 4} y2={bottom} stroke={SURFACES.inkLine} strokeWidth={1.5} />
    </svg>
  );
}

export const PerBitBars = memo(PerBitBarsImpl);
