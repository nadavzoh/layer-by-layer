import { memo, useMemo } from 'react';
import type { ProcessGcd } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export const LAYOUT_SWATCHES = {
  cell: SURFACES.grid2d,
  wire: INK.separator,
  wrong: ACCENTS.amberDeep,
} as const;

const NAME = { fontFamily: TYPOGRAPHY.sans, fontSize: 14, fontWeight: 700, fill: INK.primary } as const;
const NOTE = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;

/** Every cell of a layout as one path. Boxes are left, bottom, width, height in nm. */
function cellPath(boxes: number[], pxPerNm: number, dieNm: number): string {
  const parts: string[] = [];
  for (let i = 0; i < boxes.length; i += 4) {
    const x = boxes[i] * pxPerNm;
    const h = boxes[i + 3] * pxPerNm;
    const y = (dieNm - boxes[i + 1]) * pxPerNm - h;
    const w = boxes[i + 2] * pxPerNm;
    parts.push(`M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`);
  }
  return parts.join('');
}

/** Wire segments as one path. Ends are x0, y0, x1, y1 in nm. */
function wirePath(ends: number[], pxPerNm: number, dieNm: number): string {
  const parts: string[] = [];
  for (let i = 0; i < ends.length; i += 4) {
    parts.push(
      `M${(ends[i] * pxPerNm).toFixed(1)} ${((dieNm - ends[i + 1]) * pxPerNm).toFixed(1)}L${(ends[i + 2] * pxPerNm).toFixed(1)} ${((dieNm - ends[i + 3]) * pxPerNm).toFixed(1)}`,
    );
  }
  return parts.join('');
}

const SLOT = 350;
const GAP = 36;
const TOP = 44;

/** Two layouts of the same design: at one scale, or each filling its own square. */
function DiePairImpl({ left, right, sameScale, names, summary }: { left: ProcessGcd; right: ProcessGcd; sameScale: boolean; names: [string, string]; summary: string }) {
  const leftNm = left.dieUm[0] * 1000;
  const rightNm = right.dieUm[0] * 1000;
  const leftScale = SLOT / leftNm;
  const rightScale = sameScale ? leftScale : SLOT / rightNm;
  const rightPx = rightNm * rightScale;
  const leftCells = useMemo(() => cellPath(left.cellBoxes, leftScale, leftNm), [left, leftScale, leftNm]);
  const rightCells = useMemo(() => cellPath(right.cellBoxes, rightScale, rightNm), [right, rightScale, rightNm]);
  const rx = 12 + SLOT + GAP;
  const ry = TOP + SLOT - rightPx;
  return (
    <svg viewBox={`0 0 ${24 + SLOT * 2 + GAP} ${TOP + SLOT + 12}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      <text x={12} y={18} {...NAME}>
        {names[0]}
      </text>
      <text x={12} y={35} {...NOTE}>
        {`${left.dieUm[0].toFixed(1)} um across`}
      </text>
      <g transform={`translate(12 ${TOP})`}>
        <rect width={SLOT} height={SLOT} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        <path d={leftCells} fill={LAYOUT_SWATCHES.cell} stroke={SURFACES.fiducial} strokeWidth={0.5} />
      </g>
      <text x={rx} y={18} {...NAME}>
        {sameScale ? `${names[1]}, same scale` : `${names[1]}, ${(rightScale / leftScale).toFixed(0)} times enlarged`}
      </text>
      <text x={rx} y={35} {...NOTE}>
        {`${right.dieUm[0].toFixed(1)} um across`}
      </text>
      <g transform={`translate(${rx} ${ry})`}>
        <rect width={rightPx} height={rightPx} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        <path d={rightCells} fill={LAYOUT_SWATCHES.cell} stroke={SURFACES.fiducial} strokeWidth={sameScale ? 0 : 0.5} />
      </g>
    </svg>
  );
}

export const DiePair = memo(DiePairImpl);

const SIZE = 540;

/** The routed wires of one layout, with those that run against the preferred direction of their layer marked. */
function WireMapImpl({ layout, mark, summary }: { layout: ProcessGcd; mark: boolean; summary: string }) {
  const dieNm = layout.dieUm[0] * 1000;
  const scale = SIZE / dieNm;
  const right = useMemo(() => wirePath(layout.wires.right, scale, dieNm), [layout, scale, dieNm]);
  const wrong = useMemo(() => wirePath(layout.wires.wrong, scale, dieNm), [layout, scale, dieNm]);
  return (
    <svg viewBox={`0 0 ${SIZE + 24} ${SIZE + 24}`} className="h-auto w-full min-w-[480px] max-w-[620px]" role="img" aria-label={summary}>
      <g transform="translate(12 12)">
        <rect width={SIZE} height={SIZE} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        <path d={right} fill="none" stroke={LAYOUT_SWATCHES.wire} strokeWidth={1} strokeOpacity={mark ? 0.3 : 0.75} />
        <path d={wrong} fill="none" stroke={mark ? LAYOUT_SWATCHES.wrong : LAYOUT_SWATCHES.wire} strokeWidth={mark ? 2.5 : 1} strokeOpacity={mark ? 1 : 0.75} strokeLinecap="round" />
      </g>
    </svg>
  );
}

export const WireMap = memo(WireMapImpl);
