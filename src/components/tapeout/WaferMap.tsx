import { memo, useMemo } from 'react';
import { ACCENTS, INK, SURFACES } from '../../design-system';

const SIZE = 460;

export const WAFER_SWATCHES = { good: ACCENTS.mint, bad: ACCENTS.rose, wafer: SURFACES.grid2d } as const;

/** Width of the ring at the edge of a wafer on which no die is counted, in millimeters. */
export const EDGE_MM = 3;

/** Lower left corners, in millimeters from the centre, of the square dies that fit whole on a wafer. */
export function diesOnWafer(dieMm: number, waferMm: number): [number, number][] {
  const r = waferMm / 2 - EDGE_MM;
  const n = Math.ceil(r / dieMm);
  const out: [number, number][] = [];
  for (let j = -n; j < n; j += 1) {
    for (let i = -n; i < n; i += 1) {
      const x = i * dieMm;
      const y = j * dieMm;
      const far = Math.max(Math.abs(x), Math.abs(x + dieMm)) ** 2 + Math.max(Math.abs(y), Math.abs(y + dieMm)) ** 2;
      if (far <= r * r) out.push([x, y]);
    }
  }
  return out;
}

/** A fixed number between 0 and 1 for each die, so that the same dies fail first whenever the yield drops. */
export function dieLuck(x: number, y: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** The share of dies with no defect when defects fall at random: e to the power of minus area times density. */
export function dieYield(dieMm: number, defectsPerCm2: number): number {
  return Math.exp(-((dieMm * dieMm) / 100) * defectsPerCm2);
}

function WaferMapImpl({ dieMm, waferMm, yieldShare, summary }: { dieMm: number; waferMm: number; yieldShare: number; summary: string }) {
  const dies = useMemo(() => diesOnWafer(dieMm, waferMm), [dieMm, waferMm]);
  const scale = (SIZE - 20) / waferMm;
  const c = SIZE / 2;
  const side = dieMm * scale;
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={summary} className="block h-auto w-full min-w-[320px] max-w-[460px]">
      <circle cx={c} cy={c} r={(waferMm / 2) * scale} fill={WAFER_SWATCHES.wafer} stroke={INK.primary} strokeWidth={2} />
      <g stroke={INK.primary} strokeWidth={side > 14 ? 1.2 : 0.6}>
        {dies.map(([x, y]) => {
          const good = dieLuck(x / dieMm, y / dieMm) < yieldShare;
          const left = c + x * scale;
          const top = c - (y + dieMm) * scale;
          return (
            <g key={`${x} ${y}`}>
              <rect x={left} y={top} width={side} height={side} fill={good ? WAFER_SWATCHES.good : WAFER_SWATCHES.bad} />
              {/* A stroke through each defective die, so that the map does not rest on colour alone */}
              {!good && <path d={`M${left} ${top + side}L${left + side} ${top}`} />}
            </g>
          );
        })}
      </g>
      {/* The notch that tells a machine which way round the wafer is */}
      <path d={`M${c - 6} ${SIZE - 10}L${c} ${SIZE - 17}L${c + 6} ${SIZE - 10}`} fill={SURFACES.draft} stroke={INK.primary} strokeWidth={2} />
    </svg>
  );
}

export const WaferMap = memo(WaferMapImpl);
