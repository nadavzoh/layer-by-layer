import { memo, useMemo } from 'react';
import type { ScanDesign, ScanPort } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

const NOTE = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.primary } as const;
const halo = { stroke: SURFACES.draft, strokeWidth: 4, paintOrder: 'stroke' } as const;

export const CHAIN_SWATCHES = {
  one: ACCENTS.mint,
  zero: SURFACES.sheet,
  idle: SURFACES.grid2d,
  pin: ACCENTS.amber,
} as const;

/** Six numbers for each flip-flop in the flat list: x, y, width, height, chain, position on the chain. */
const STRIDE = 6;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function boxes(design: ScanDesign, scale: number): Box[] {
  const heightNm = design.builds[1].dieNm[1];
  const out: Box[] = [];
  for (let i = 0; i < design.flopBoxes.length; i += STRIDE) {
    const w = design.flopBoxes[i + 2] * scale;
    const h = design.flopBoxes[i + 3] * scale;
    const x = design.flopBoxes[i] * scale;
    const y = (heightNm - design.flopBoxes[i + 1]) * scale - h;
    out.push({ x, y, w, h, cx: x + w / 2, cy: y + h / 2 });
  }
  return out;
}

function pinPoint(port: ScanPort, scale: number, heightNm: number): [number, number] {
  return [port.x * scale, (heightNm - port.y) * scale];
}

function chainPath(points: [number, number][]): string {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
}

/** A pin on the edge of the die: a square on the edge and its name just outside or inside it. */
function Pin({ at, size, name, inside = false }: { at: [number, number]; size: number; name: string; inside?: boolean }) {
  const [x, y] = at;
  const left = x < 4;
  const right = x > size - 4;
  const top = y < 4;
  let tx = x;
  let ty = y;
  let anchor: 'start' | 'middle' | 'end' = 'middle';
  if (left) {
    tx = inside ? x + 10 : x - 10;
    ty = y + 4;
    anchor = inside ? 'start' : 'end';
  } else if (right) {
    tx = x - 10;
    ty = y + 4;
    anchor = 'end';
  } else if (top) {
    ty = y + 22;
  } else {
    ty = inside ? y - 11 : y + 22;
  }
  if (!left && !right) {
    // Keep a name on a top or bottom pin from running past the corner of the die.
    if (x < 46) anchor = 'start';
    else if (x > size - 46) anchor = 'end';
  }
  return (
    <g>
      <rect x={x - 5} y={y - 5} width={10} height={10} fill={CHAIN_SWATCHES.pin} stroke={INK.primary} strokeWidth={1.5} />
      <text x={tx} y={ty} textAnchor={anchor} {...NOTE} {...halo}>
        {name}
      </text>
    </g>
  );
}

/* -------------------------------------------------------------------------- */
/* The one chain of gcd, with a bit in every flip-flop                         */
/* -------------------------------------------------------------------------- */

const GCD_SIZE = 520;
const GCD_LEFT = 104;

/**
 * `marks` gives the text written in each flip-flop, by position on the chain. With `bits` set the marks are
 * the bits the flip-flops hold, and each is filled to match. `changed` lists chain positions to outline, and
 * `order` draws the chain in another order than the one built.
 */
function GcdChainMapImpl({
  design,
  marks,
  bits = false,
  changed,
  order,
  summary,
}: {
  design: ScanDesign;
  marks: (string | null)[];
  bits?: boolean;
  changed?: Set<number>;
  order?: number[];
  summary: string;
}) {
  const heightNm = design.builds[1].dieNm[1];
  const scale = GCD_SIZE / design.builds[1].dieNm[0];
  const all = useMemo(() => boxes(design, scale), [design, scale]);
  const chain = design.chains[0];
  const sequence = order ?? chain.order;
  const start = pinPoint(chain.in, scale, heightNm);
  const end = pinPoint(chain.out, scale, heightNm);
  const line = chainPath([start, ...sequence.map((i): [number, number] => [all[i].cx, all[i].cy]), end]);
  return (
    <svg viewBox={`0 0 ${GCD_SIZE + GCD_LEFT + 14} ${GCD_SIZE + 44}`} className="h-auto w-full min-w-[600px] max-w-[700px]" role="img" aria-label={summary}>
      <g transform={`translate(${GCD_LEFT} 12)`}>
        <rect width={GCD_SIZE} height={GCD_SIZE} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        <path d={line} fill="none" stroke={INK.primary} strokeWidth={1.5} strokeLinejoin="round" />
        {chain.order.map((flop, position) => {
          const b = all[flop];
          const mark = marks[position];
          const fill = bits && mark === '1' ? CHAIN_SWATCHES.one : bits && mark === '0' ? CHAIN_SWATCHES.zero : CHAIN_SWATCHES.idle;
          return (
            <g key={flop}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={fill} stroke={INK.primary} strokeWidth={changed?.has(position) ? 2.75 : 1} />
              {mark !== null && (
                <text x={b.cx} y={b.cy + 4.5} textAnchor="middle" fontFamily={TYPOGRAPHY.mono} fontSize={13} fontWeight={700} fill={INK.primary}>
                  {mark}
                </text>
              )}
            </g>
          );
        })}
        <Pin at={start} size={GCD_SIZE} name="scan in" />
        <Pin at={end} size={GCD_SIZE} name="scan out" />
        <Pin at={pinPoint(design.enable, scale, heightNm)} size={GCD_SIZE} name="scan enable" />
      </g>
    </svg>
  );
}

export const GcdChainMap = memo(GcdChainMapImpl);

/* -------------------------------------------------------------------------- */
/* The chains of the processor core, one picked out                            */
/* -------------------------------------------------------------------------- */

const CORE_SIZE = 520;

function CoreChainMapImpl({ design, selected, summary }: { design: ScanDesign; selected: number; summary: string }) {
  const heightNm = design.builds[1].dieNm[1];
  const scale = CORE_SIZE / design.builds[1].dieNm[0];
  const all = useMemo(() => boxes(design, scale), [design, scale]);
  const rect = (b: Box) => `M${b.x.toFixed(1)} ${b.y.toFixed(1)}h${b.w.toFixed(1)}v${b.h.toFixed(1)}h${(-b.w).toFixed(1)}z`;
  const others = useMemo(
    () =>
      design.chains
        .flatMap((c, n) => (n === selected ? [] : c.order))
        .map((i) => rect(all[i]))
        .join(''),
    [design, all, selected],
  );
  const chain = design.chains[selected];
  const mine = useMemo(() => chain.order.map((i) => rect(all[i])).join(''), [chain, all]);
  const start = pinPoint(chain.in, scale, heightNm);
  const end = pinPoint(chain.out, scale, heightNm);
  const line = chainPath([start, ...chain.order.map((i): [number, number] => [all[i].cx, all[i].cy]), end]);
  return (
    <svg viewBox={`0 0 ${CORE_SIZE + 24} ${CORE_SIZE + 24}`} className="h-auto w-full min-w-[460px] max-w-[580px]" role="img" aria-label={summary}>
      <g transform="translate(12 12)">
        <rect width={CORE_SIZE} height={CORE_SIZE} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
        <path d={others} fill={CHAIN_SWATCHES.idle} stroke={SURFACES.fiducial} strokeWidth={0.5} />
        <path d={line} fill="none" stroke={INK.primary} strokeWidth={1.25} strokeLinejoin="round" />
        <path d={mine} fill={CHAIN_SWATCHES.one} stroke={INK.primary} strokeWidth={0.75} />
        <Pin at={start} size={CORE_SIZE} name={chain.in.name} inside />
        <Pin at={end} size={CORE_SIZE} name={chain.out.name} inside />
      </g>
    </svg>
  );
}

export const CoreChainMap = memo(CoreChainMapImpl);
