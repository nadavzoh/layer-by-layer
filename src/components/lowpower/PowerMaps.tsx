import { memo, useMemo } from 'react';
import type { GatingVariant, PowerDomainsData, VtRun } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

const NOTE = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;
const LABEL = { fontFamily: TYPOGRAPHY.sans, fontSize: 13, fontWeight: 700, fill: INK.primary } as const;
const halo = { stroke: SURFACES.draft, strokeWidth: 4, paintOrder: 'stroke' } as const;

/** One path for every box of a flat [x, y, w, h, tag] list whose tag passes the test. Coordinates in nm, y up. */
function boxPath(boxes: number[], scale: number, heightNm: number, keep: (tag: number) => boolean, grow = 0): string {
  const parts: string[] = [];
  for (let i = 0; i < boxes.length; i += 5) {
    if (!keep(boxes[i + 4])) continue;
    const w = boxes[i + 2] * scale + grow * 2;
    const h = boxes[i + 3] * scale + grow * 2;
    const x = boxes[i] * scale - grow;
    const y = (heightNm - boxes[i + 1]) * scale - h + grow;
    parts.push(`M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`);
  }
  return parts.join('');
}

/* -------------------------------------------------------------------------- */
/* Flip-flops of the processor core, with and without clock gates              */
/* -------------------------------------------------------------------------- */

export const FLOP_SWATCHES = {
  clocked: ACCENTS.mint,
  waiting: SURFACES.grid2d,
  gate: ACCENTS.amber,
} as const;

const FLOP_SIZE = 500;

function FlopMapImpl({ layout, summary }: { layout: GatingVariant; summary: string }) {
  const dieNm = layout.dieNm[0];
  const scale = FLOP_SIZE / dieNm;
  // A flip-flop behind a clock gate waits for its enable. One without sees every clock edge.
  const clocked = useMemo(() => boxPath(layout.flopBoxes, scale, dieNm, (g) => g < 0), [layout, scale, dieNm]);
  const waiting = useMemo(() => boxPath(layout.flopBoxes, scale, dieNm, (g) => g >= 0), [layout, scale, dieNm]);
  const gates = useMemo(() => boxPath(layout.gateBoxes, scale, dieNm, () => true), [layout, scale, dieNm]);
  return (
    <svg viewBox={`0 0 ${FLOP_SIZE + 24} ${FLOP_SIZE + 24}`} className="h-auto w-full min-w-[440px] max-w-[560px]" role="img" aria-label={summary}>
      <g transform="translate(12 12)">
        <rect width={FLOP_SIZE} height={FLOP_SIZE} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        <path d={waiting} fill={FLOP_SWATCHES.waiting} stroke={SURFACES.fiducial} strokeWidth={0.5} />
        <path d={clocked} fill={FLOP_SWATCHES.clocked} stroke={SURFACES.inkLine} strokeWidth={0.5} />
        <path d={gates} fill={FLOP_SWATCHES.gate} stroke={SURFACES.inkLine} strokeWidth={0.5} />
      </g>
    </svg>
  );
}

export const FlopMap = memo(FlopMapImpl);

/* -------------------------------------------------------------------------- */
/* A design with a block that can be switched off                              */
/* -------------------------------------------------------------------------- */

export type DomainView = 'domains' | 'isolation' | 'off';

export const DOMAIN_SWATCHES = {
  wrapper: ACCENTS.mint,
  block: SURFACES.grid2d,
  isolation: ACCENTS.amber,
  region: ACCENTS.sky,
} as const;

const DOMAIN_W = 640;

function DomainMapImpl({ domains, view, summary }: { domains: PowerDomainsData; view: DomainView; summary: string }) {
  const [wNm, hNm] = domains.dieNm;
  const scale = DOMAIN_W / wNm;
  const H = hNm * scale;
  const [rx0, ry0, rx1, ry1] = domains.regionNm;
  const region = { x: rx0 * scale, y: (hNm - ry1) * scale, w: (rx1 - rx0) * scale, h: (ry1 - ry0) * scale };
  const wrapper = useMemo(() => boxPath(domains.cellBoxes, scale, hNm, (k) => k === 0), [domains, scale, hNm]);
  const block = useMemo(() => boxPath(domains.cellBoxes, scale, hNm, (k) => k === 1), [domains, scale, hNm]);
  const isolation = useMemo(() => boxPath(domains.cellBoxes, scale, hNm, (k) => k === 2, view === 'domains' ? 0 : 1.5), [domains, scale, hNm, view]);
  const off = view === 'off';
  const added = domains.pins.filter((p) => p.added);
  return (
    <svg viewBox={`0 0 ${DOMAIN_W + 24} ${H + 52}`} className="h-auto w-full min-w-[640px]" role="img" aria-label={summary}>
      <g transform="translate(12 12)">
        <rect width={DOMAIN_W} height={H} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        <rect x={region.x} y={region.y} width={region.w} height={region.h} fill={DOMAIN_SWATCHES.region} fillOpacity={off ? 0.08 : 0.3} stroke={SURFACES.inkLine} strokeWidth={1.25} strokeDasharray="6 4" />
        <path d={block} fill={DOMAIN_SWATCHES.block} stroke={SURFACES.fiducial} strokeWidth={0.5} opacity={off ? 0.3 : 1} />
        <path d={wrapper} fill={DOMAIN_SWATCHES.wrapper} stroke={SURFACES.inkLine} strokeWidth={0.5} />
        <path d={isolation} fill={view === 'domains' ? DOMAIN_SWATCHES.block : DOMAIN_SWATCHES.isolation} stroke={view === 'domains' ? SURFACES.fiducial : SURFACES.inkLine} strokeWidth={view === 'domains' ? 0.5 : 1} />
        <text x={region.x + 8} y={region.y - 7} {...LABEL} {...halo}>
          {off ? `${domains.block}, switched off` : `${domains.block}, can be switched off`}
        </text>
        <text x={8} y={20} {...LABEL} {...halo}>
          Always on
        </text>
        {view !== 'domains' &&
          added.map((p) => {
            const x = p.x * scale;
            return (
              <g key={p.name}>
                <path d={`M${x} ${H}v14`} stroke={INK.primary} strokeWidth={2} />
                <rect x={x - 4} y={H - 4} width={8} height={8} fill={DOMAIN_SWATCHES.isolation} stroke={SURFACES.inkLine} strokeWidth={1} />
                <text x={x} y={H + 30} textAnchor={x < 40 ? 'start' : 'middle'} {...NOTE} fontWeight={700} fill={INK.primary}>
                  {p.name}
                </text>
              </g>
            );
          })}
      </g>
    </svg>
  );
}

export const DomainMap = memo(DomainMapImpl);

/* -------------------------------------------------------------------------- */
/* One design built from cells of three threshold flavours                     */
/* -------------------------------------------------------------------------- */

/** Fill for each flavour, in the order of the data: the leakier the cell, the darker. */
export const VT_FILLS = [SURFACES.grid2d, ACCENTS.amber, ACCENTS.amberDeep] as const;

const VT_SIZE = 440;

function VtMapImpl({ run, summary }: { run: VtRun; summary: string }) {
  const dieNm = run.dieNm[0];
  const scale = VT_SIZE / dieNm;
  const paths = useMemo(() => VT_FILLS.map((_, i) => boxPath(run.cellBoxes, scale, dieNm, (k) => k === i)), [run, scale, dieNm]);
  return (
    <svg viewBox={`0 0 ${VT_SIZE + 24} ${VT_SIZE + 24}`} className="h-auto w-full min-w-[380px] max-w-[480px]" role="img" aria-label={summary}>
      <g transform="translate(12 12)">
        <rect width={VT_SIZE} height={VT_SIZE} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        {paths.map((d, i) => (
          <path key={i} d={d} fill={VT_FILLS[i]} stroke={i === 0 ? SURFACES.fiducial : SURFACES.inkLine} strokeWidth={0.5} />
        ))}
      </g>
    </svg>
  );
}

export const VtMap = memo(VtMapImpl);
