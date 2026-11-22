import { memo, type ReactElement } from 'react';
import { INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

export type GateShape = 'planar' | 'fin' | 'sheet';

export const SECTION_SWATCHES = {
  silicon: SILICON_MATERIALS.substrate.right,
  channel: SILICON_MATERIALS.channel.top,
  gate: SILICON_MATERIALS.poly.front,
  oxide: SILICON_MATERIALS.oxide.top,
  contact: INK.primary,
} as const;

const NAME = { fontFamily: TYPOGRAPHY.sans, fontSize: 15, fontWeight: 700, fill: INK.primary } as const;
const NOTE = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;

const W = 236;
const H = 216;
const GROUND = 150; // top of the silicon the transistor is built on
const OUTLINE = { stroke: SURFACES.inkLine, strokeWidth: 1.25 } as const;
const HELD = { fill: 'none', stroke: SECTION_SWATCHES.contact, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

function Planar() {
  const x0 = 60;
  const x1 = W - 60;
  return (
    <g>
      <rect x={0} y={GROUND} width={W} height={H - GROUND} fill={SECTION_SWATCHES.silicon} {...OUTLINE} />
      <rect x={0} y={GROUND} width={x0} height={34} fill={SECTION_SWATCHES.oxide} {...OUTLINE} />
      <rect x={x1} y={GROUND} width={W - x1} height={34} fill={SECTION_SWATCHES.oxide} {...OUTLINE} />
      <rect x={x0} y={GROUND} width={x1 - x0} height={12} fill={SECTION_SWATCHES.channel} {...OUTLINE} />
      <rect x={x0 - 18} y={GROUND - 46} width={x1 - x0 + 36} height={46} fill={SECTION_SWATCHES.gate} {...OUTLINE} />
      <path d={`M${x0} ${GROUND}H${x1}`} {...HELD} />
    </g>
  );
}

function Fin() {
  const fw = 26;
  const x0 = (W - fw) / 2;
  const top = GROUND - 84;
  return (
    <g>
      <rect x={0} y={GROUND} width={W} height={H - GROUND} fill={SECTION_SWATCHES.silicon} {...OUTLINE} />
      <rect x={0} y={GROUND - 26} width={W} height={26} fill={SECTION_SWATCHES.oxide} {...OUTLINE} />
      <rect x={x0 - 30} y={top - 24} width={fw + 60} height={GROUND - 26 - (top - 24)} fill={SECTION_SWATCHES.gate} {...OUTLINE} />
      <rect x={x0} y={GROUND - 26} width={fw} height={26} fill={SECTION_SWATCHES.silicon} {...OUTLINE} />
      <rect x={x0} y={top} width={fw} height={GROUND - 26 - top} fill={SECTION_SWATCHES.channel} {...OUTLINE} />
      <path d={`M${x0} ${GROUND - 26}V${top}H${x0 + fw}V${GROUND - 26}`} {...HELD} />
    </g>
  );
}

function Sheets() {
  const sw = 84;
  const sh = 12;
  const x0 = (W - sw) / 2;
  const tops = [GROUND - 46, GROUND - 76, GROUND - 106];
  return (
    <g>
      <rect x={0} y={GROUND} width={W} height={H - GROUND} fill={SECTION_SWATCHES.silicon} {...OUTLINE} />
      <rect x={0} y={GROUND - 26} width={W} height={26} fill={SECTION_SWATCHES.oxide} {...OUTLINE} />
      <rect x={x0 - 22} y={GROUND - 128} width={sw + 44} height={128 - 26} fill={SECTION_SWATCHES.gate} {...OUTLINE} />
      {tops.map((y) => (
        <g key={y}>
          <rect x={x0} y={y} width={sw} height={sh} fill={SECTION_SWATCHES.channel} />
          <rect x={x0} y={y} width={sw} height={sh} {...HELD} strokeWidth={3} />
        </g>
      ))}
    </g>
  );
}

const PANELS: { id: GateShape; name: string; held: string; draw: () => ReactElement }[] = [
  { id: 'planar', name: 'Planar', held: 'gate on 1 side', draw: Planar },
  { id: 'fin', name: 'Fin', held: 'gate on 3 sides', draw: Fin },
  { id: 'sheet', name: 'Nanosheets', held: 'gate all around', draw: Sheets },
];

/**
 * Three ways to build the same transistor, each cut across the channel so that
 * the current would flow into the page. A diagram, not to scale.
 */
function GateSectionsImpl({ selected, summary }: { selected: GateShape; summary: string }) {
  const gap = 20;
  const pad = 12;
  return (
    <svg viewBox={`0 0 ${pad * 2 + W * 3 + gap * 2} ${H + 74}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      {PANELS.map((p, i) => {
        const on = p.id === selected;
        return (
          <g key={p.id} transform={`translate(${pad + i * (W + gap)} 8)`}>
            <rect x={-6} y={-6} width={W + 12} height={H + 66} rx={10} fill={on ? SURFACES.sheet : 'none'} stroke={on ? SURFACES.inkLine : 'none'} strokeWidth={1.75} />
            <g fillOpacity={on ? 1 : 0.55} strokeOpacity={on ? 1 : 0.55}>
              <p.draw />
            </g>
            <text x={W / 2} y={H + 26} textAnchor="middle" {...NAME} fill={on ? INK.primary : INK.muted}>
              {p.name}
            </text>
            <text x={W / 2} y={H + 46} textAnchor="middle" {...NOTE}>
              {p.held}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export const GateSections = memo(GateSectionsImpl);
