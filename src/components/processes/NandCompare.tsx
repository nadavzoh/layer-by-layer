import { memo } from 'react';
import type { FinCell, PlanarCell } from '../../types/chip';
import { INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

export type NandView = 'scale' | 'enlarged' | 'widths';

export const NAND_SWATCHES = {
  well: SILICON_MATERIALS.nWell.top,
  silicon: SILICON_MATERIALS.channel.top,
  gate: SILICON_MATERIALS.poly.front,
  fin: INK.primary,
} as const;

const NAME = { fontFamily: TYPOGRAPHY.sans, fontSize: 14, fontWeight: 700, fill: INK.primary } as const;
const NOTE = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;
const DIM = { stroke: INK.primary, strokeWidth: 1.5, fill: 'none' } as const;
const halo = { stroke: SURFACES.draft, strokeWidth: 4, paintOrder: 'stroke' } as const;

const W = 760;
const H = 476;
const BASE = 436; // y of the bottom edge of both cells
const PLANAR_SCALE = 130; // px per um
const ENLARGE = 10;

function points(flat: number[], X: (um: number) => number, Y: (um: number) => number): string {
  const out: string[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push(`${X(flat[i]).toFixed(1)},${Y(flat[i + 1]).toFixed(1)}`);
  return out.join(' ');
}

/** A dimension line with a tick at each end, for a vertical extent. */
function Extent({ x, y0, y1, label, side = 'right' }: { x: number; y0: number; y1: number; label: string; side?: 'left' | 'right' }) {
  const lx = side === 'right' ? x + 8 : x - 8;
  return (
    <g>
      <path d={`M${x - 4} ${y0}h8M${x - 4} ${y1}h8M${x} ${y0}V${y1}`} {...DIM} />
      <text x={lx} y={(y0 + y1) / 2 + 4} textAnchor={side === 'right' ? 'start' : 'end'} {...NOTE} fontWeight={700} fill={INK.primary} {...halo}>
        {label}
      </text>
    </g>
  );
}

/** The same logic gate from two cell libraries: to one scale, then with the smaller one enlarged. */
function NandCompareImpl({ planar, fin, view, summary }: { planar: PlanarCell; fin: FinCell; view: NandView; summary: string }) {
  // SKY130 cell, drawn with its lower left corner at (px0, BASE).
  const px0 = 52;
  const PX = (um: number) => px0 + um * PLANAR_SCALE;
  const PY = (um: number) => BASE - um * PLANAR_SCALE;
  const pw = planar.widthUm * PLANAR_SCALE;
  const ph = planar.heightUm * PLANAR_SCALE;
  const pmos = planar.devices.find((d) => d.type === 'pmos');
  const nmos = planar.devices.find((d) => d.type === 'nmos');
  // The two strips of diffusion, lower one first, as [bottom, top] in um.
  const diffs = planar.layers.diff
    .map((poly) => {
      const ys = poly.filter((_, i) => i % 2 === 1);
      return [Math.min(...ys), Math.max(...ys)] as const;
    })
    .sort((a, b) => a[0] - b[0]);
  const diffRight = Math.max(...planar.layers.diff.flatMap((poly) => poly.filter((_, i) => i % 2 === 0)));

  // ASAP7 cell: at the scale of the other one, or enlarged.
  const big = view !== 'scale';
  const fs = PLANAR_SCALE * (big ? ENLARGE : 1);
  const fx0 = big ? 372 : 400;
  const FX = (um: number) => fx0 + um * fs;
  const FY = (um: number) => BASE - um * fs;
  const fw = fin.widthUm * fs;
  const fh = fin.heightUm * fs;
  const real = (x: number) => fin.realGates.includes(x);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      {/* SKY130 */}
      <clipPath id="nand-planar-clip">
        <rect x={px0} y={BASE - ph} width={pw} height={ph} />
      </clipPath>
      <g clipPath="url(#nand-planar-clip)">
        <rect x={px0} y={BASE - ph} width={pw} height={ph} fill={SURFACES.sheet} />
        {planar.layers.nwell.map((p, i) => (
          <polygon key={`w${i}`} points={points(p, PX, PY)} fill={NAND_SWATCHES.well} fillOpacity={0.75} />
        ))}
        {planar.layers.diff.map((p, i) => (
          <polygon key={`d${i}`} points={points(p, PX, PY)} fill={NAND_SWATCHES.silicon} stroke={SURFACES.inkLine} strokeWidth={1} />
        ))}
        {planar.layers.poly.map((p, i) => (
          <polygon key={`p${i}`} points={points(p, PX, PY)} fill={NAND_SWATCHES.gate} stroke={SURFACES.inkLine} strokeWidth={1} />
        ))}
      </g>
      <rect x={px0} y={BASE - ph} width={pw} height={ph} fill="none" stroke={SURFACES.inkLine} strokeWidth={1.75} />
      <text x={px0} y={BASE - ph - 28} {...NAME}>
        SKY130 NAND
      </text>
      <text x={px0} y={BASE - ph - 10} {...NOTE}>
        {`${planar.widthUm} x ${planar.heightUm} um`}
      </text>
      {view === 'widths' && pmos && nmos && diffs.length === 2 && (
        <g>
          <Extent x={PX(diffRight) + 14} y0={PY(diffs[1][1])} y1={PY(diffs[1][0])} label={`${pmos.widthUm.toFixed(2)} um`} />
          <Extent x={PX(diffRight) + 14} y0={PY(diffs[0][1])} y1={PY(diffs[0][0])} label={`${nmos.widthUm.toFixed(2)} um`} />
        </g>
      )}

      {/* ASAP7 */}
      <rect x={fx0} y={BASE - fh} width={fw} height={fh} fill={SURFACES.sheet} />
      {fin.layers.nwell.map((b, i) => (
        <rect key={`w${i}`} x={FX(b[0])} y={FY(b[3])} width={(b[2] - b[0]) * fs} height={(b[3] - b[1]) * fs} fill={NAND_SWATCHES.well} fillOpacity={0.75} />
      ))}
      {fin.layers.active.map((b, i) => (
        <rect key={`a${i}`} x={FX(b[0])} y={FY(b[3])} width={(b[2] - b[0]) * fs} height={(b[3] - b[1]) * fs} fill={NAND_SWATCHES.silicon} stroke={SURFACES.inkLine} strokeWidth={big ? 1 : 0} />
      ))}
      {/* The fin grid covers the cell. Fins survive only where there is active silicon. */}
      {big &&
        fin.layers.fin.map((b, i) => (
          <rect key={`f${i}`} x={FX(b[0])} y={FY(b[3])} width={(b[2] - b[0]) * fs} height={(b[3] - b[1]) * fs} fill={NAND_SWATCHES.fin} fillOpacity={0.3} />
        ))}
      {big &&
        fin.strips.flatMap((s) =>
          fin.layers.fin
            .filter((b) => b[1] >= s.box[1] && b[3] <= s.box[3])
            .map((b) => (
              <rect key={`s${s.box[1]}-${b[1]}`} x={FX(s.box[0])} y={FY(b[3])} width={(s.box[2] - s.box[0]) * fs} height={(b[3] - b[1]) * fs} fill={NAND_SWATCHES.fin} />
            )),
        )}
      <g clipPath="url(#nand-fin-clip)">
        {fin.layers.gate.map((b, i) => (
          <rect
            key={`g${i}`}
            x={FX(b[0])}
            y={FY(b[3])}
            width={(b[2] - b[0]) * fs}
            height={(b[3] - b[1]) * fs}
            fill={NAND_SWATCHES.gate}
            fillOpacity={real(b[0]) ? 0.9 : 0.4}
            stroke={SURFACES.inkLine}
            strokeWidth={big ? 1 : 0}
          />
        ))}
      </g>
      <clipPath id="nand-fin-clip">
        <rect x={fx0} y={BASE - fh} width={fw} height={fh} />
      </clipPath>
      <rect x={fx0} y={BASE - fh} width={fw} height={fh} fill="none" stroke={SURFACES.inkLine} strokeWidth={1.75} />
      <text x={fx0} y={BASE - fh - 28} {...NAME}>
        {big ? `ASAP7 NAND, ${ENLARGE} times enlarged` : 'ASAP7 NAND, same scale'}
      </text>
      <text x={fx0} y={BASE - fh - 10} {...NOTE}>
        {`${fin.widthUm} x ${fin.heightUm} um`}
      </text>

      {view === 'scale' && (
        <text x={fx0 + fw + 14} y={BASE - fh / 2 + 4} {...NOTE}>
          {`${Math.round((planar.widthUm * planar.heightUm) / (fin.widthUm * fin.heightUm))} of these fit in the cell on the left`}
        </text>
      )}
      {view === 'enlarged' && (
        <g>
          <text x={fx0 + fw + 10} y={FY(fin.layers.fin[fin.layers.fin.length - 1][1]) + 2} {...NOTE}>
            fins
          </text>
          <text x={fx0 + fw + 10} y={FY(fin.layers.fin[fin.layers.fin.length - 1][1]) + 18} {...NOTE}>
            {`${fin.finPitchNm} nm`}
          </text>
          <text x={fx0 + fw + 10} y={FY(fin.layers.fin[fin.layers.fin.length - 1][1]) + 34} {...NOTE}>
            apart
          </text>
          <text x={FX(fin.realGates[0]) + ((fin.gatePitchNm / 1000) * fs) / 2 + (fin.gateLengthNm / 2000) * fs} y={BASE + 20} textAnchor="middle" {...NOTE}>
            {`gates, ${fin.gatePitchNm} nm apart`}
          </text>
        </g>
      )}
      {view === 'widths' &&
        fin.strips.map((s) => (
          <Extent key={s.box[1]} x={fx0 + fw + 14} y0={FY(s.box[3])} y1={FY(s.box[1])} label={`${s.fins} fins`} />
        ))}
    </svg>
  );
}

export const NandCompare = memo(NandCompareImpl);
