import { memo, type ReactElement } from 'react';
import type { PlacementDesign, PlacementSnapshot } from '../../types/chip';
import { INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

const SIZE = 600;
const PAD_LEFT = 44;
const PAD_TOP = 14;
const PAD_BOTTOM = 40;
const PAD_RIGHT = 14;

const label = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.muted } as const;

/* Cells are drawn translucent, so that two cells on top of each other read darker than one. */
export const PLACEMENT_SWATCHES = {
  cell: SILICON_MATERIALS.metal.right,
  added: INK.primary,
  tap: SURFACES.fiducial,
} as const;

function PlacementCanvasImpl({
  design,
  snapshot,
  summary,
}: {
  design: PlacementDesign;
  snapshot: PlacementSnapshot;
  /** What is drawn, in words, for readers who cannot see the drawing */
  summary: string;
}) {
  const [dx0, dy0, dx1, dy1] = design.die;
  const dieW = dx1 - dx0;
  const dieH = dy1 - dy0;
  const scale = SIZE / Math.max(dieW, dieH);
  const X = (um: number) => PAD_LEFT + (um - dx0) * scale;
  const Y = (um: number) => PAD_TOP + (dy1 - um) * scale;
  const [cx0, cy0, cx1, cy1] = design.core;
  const h = design.rowHeightUm * scale;
  const rows = Math.round((cy1 - cy0) / design.rowHeightUm);
  const outline = h >= 8;

  const cells: ReactElement[] = [];
  const added: ReactElement[] = [];
  const taps: ReactElement[] = [];
  for (let i = 0; i < snapshot.kind.length; i++) {
    const kind = snapshot.kind[i];
    const x = X(snapshot.x[i] / 100);
    const y = Y(snapshot.y[i] / 100 + design.rowHeightUm);
    const w = Math.max(1, (snapshot.w[i] / 100) * scale);
    if (kind === 't') {
      taps.push(<rect key={i} x={x} y={y} width={w} height={h} />);
    } else if (kind === 'b') {
      added.push(<rect key={i} x={x} y={y} width={w} height={h} />);
    } else {
      cells.push(<rect key={i} x={x} y={y} width={w} height={h} />);
    }
  }

  return (
    <svg
      viewBox={`0 0 ${PAD_LEFT + SIZE + PAD_RIGHT} ${PAD_TOP + SIZE + PAD_BOTTOM}`}
      className="h-auto w-full min-w-[520px] max-w-[660px]"
      role="img"
      aria-label={summary}
    >
      <rect x={X(dx0)} y={Y(dy1)} width={dieW * scale} height={dieH * scale} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
      {Array.from({ length: rows }, (_, i) => (
        <rect
          key={i}
          x={X(cx0)}
          y={Y(cy0 + (i + 1) * design.rowHeightUm)}
          width={(cx1 - cx0) * scale}
          height={h}
          fill={i % 2 === 0 ? SURFACES.draft : SURFACES.grid2d}
          opacity={0.7}
        />
      ))}
      <g fill={PLACEMENT_SWATCHES.tap}>{taps}</g>
      <g fill={PLACEMENT_SWATCHES.cell} fillOpacity={0.6} stroke={outline ? INK.separator : 'none'} strokeWidth={0.75}>
        {cells}
      </g>
      <g fill={PLACEMENT_SWATCHES.added} fillOpacity={0.72}>
        {added}
      </g>
      <text x={X(dx0) + (dieW * scale) / 2} y={PAD_TOP + dieH * scale + 26} textAnchor="middle" {...label}>
        {`${dieW.toFixed(1)} um`}
      </text>
      <text
        x={16}
        y={Y(dy1) + (dieH * scale) / 2}
        textAnchor="middle"
        transform={`rotate(-90 16 ${Y(dy1) + (dieH * scale) / 2})`}
        {...label}
      >
        {`${dieH.toFixed(1)} um`}
      </text>
    </svg>
  );
}

export const PlacementCanvas = memo(PlacementCanvasImpl);
