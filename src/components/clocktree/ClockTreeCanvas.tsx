import { memo, type ReactElement } from 'react';
import type { ClockTreeDesign } from '../../types/chip';
import { ACCENTS, INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

const SIZE = 600;
const PAD_LEFT = 44;
const PAD_TOP = 14;
const PAD_BOTTOM = 40;
const PAD_RIGHT = 14;

const label = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.muted } as const;

export type ClockTreeView = 'net' | 'tree' | 'timed';

export const CLOCK_TREE_SWATCHES = {
  cell: SILICON_MATERIALS.metal.right,
  flop: INK.separator,
  buffer: ACCENTS.mint,
} as const;

function ClockTreeCanvasImpl({
  design,
  view,
  summary,
}: {
  design: ClockTreeDesign;
  view: ClockTreeView;
  /** What is drawn, in words, for readers who cannot see the drawing */
  summary: string;
}) {
  const [dx0, dy0, dx1, dy1] = design.die;
  const dieW = dx1 - dx0;
  const dieH = dy1 - dy0;
  const scale = SIZE / Math.max(dieW, dieH);
  const X = (um: number) => PAD_LEFT + (um - dx0) * scale;
  const Y = (um: number) => PAD_TOP + (dy1 - um) * scale;
  const h = design.rowHeightUm * scale;
  const { cells, nodes, sinks } = design;
  const small = sinks.flops > 200;

  const others: ReactElement[] = [];
  const flops: ReactElement[] = [];
  const loads: ReactElement[] = [];
  for (let i = 0; i < cells.kind.length; i++) {
    const kind = cells.kind[i];
    if (kind === 't' || kind === 'k') continue;
    const rect = (
      <rect key={i} x={X(cells.x[i] / 100)} y={Y(cells.y[i] / 100 + design.rowHeightUm)} width={Math.max(1, (cells.w[i] / 100) * scale)} height={h} />
    );
    if (kind === 'f') flops.push(rect);
    else if (kind === 'd') loads.push(rect);
    else others.push(rect);
  }

  const [px, py] = design.port;
  const root = nodes.find((n) => n.parent === -1) ?? nodes[0];

  /* The buffers and inputs on the way from the pin to one flip-flop. */
  const pathTo = (sink: number): string => {
    const points: [number, number][] = [[sinks.x[sink], sinks.y[sink]]];
    for (let n = sinks.parent[sink]; n !== -1; n = nodes[n].parent) points.push([nodes[n].x, nodes[n].y]);
    points.push([px, py]);
    return points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  };

  const sinkLines: ReactElement[] = [];
  for (let i = 0; i < sinks.x.length; i++) {
    const from = view === 'net' ? ([px, py] as const) : ([nodes[sinks.parent[i]].x, nodes[sinks.parent[i]].y] as const);
    if (view === 'net' && i >= sinks.flops) continue;
    sinkLines.push(<line key={i} x1={X(from[0])} y1={Y(from[1])} x2={X(sinks.x[i])} y2={Y(sinks.y[i])} />);
  }

  const mark = (sink: number, text: string) => {
    const x = X(sinks.x[sink]);
    const y = Y(sinks.y[sink]);
    const left = x > PAD_LEFT + SIZE / 2;
    return (
      <g>
        <circle cx={x} cy={y} r={5} fill={SURFACES.sheet} stroke={INK.primary} strokeWidth={2} />
        <text
          x={left ? x - 10 : x + 10}
          y={y + 4}
          textAnchor={left ? 'end' : 'start'}
          fontFamily={TYPOGRAPHY.mono}
          fontSize={12.5}
          fontWeight={700}
          fill={INK.primary}
          stroke={SURFACES.sheet}
          strokeWidth={4}
          paintOrder="stroke"
        >
          {text}
        </text>
      </g>
    );
  };

  return (
    <svg
      viewBox={`0 0 ${PAD_LEFT + SIZE + PAD_RIGHT} ${PAD_TOP + SIZE + PAD_BOTTOM}`}
      className="h-auto w-full min-w-[520px] max-w-[660px]"
      role="img"
      aria-label={summary}
    >
      <rect x={X(dx0)} y={Y(dy1)} width={dieW * scale} height={dieH * scale} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
      <g fill={CLOCK_TREE_SWATCHES.cell} fillOpacity={0.28}>
        {others}
      </g>
      <g fill={CLOCK_TREE_SWATCHES.flop} fillOpacity={view === 'timed' ? 0.5 : 0.85}>
        {flops}
      </g>
      {view !== 'net' && (
        <g fill={SURFACES.sheet} stroke={INK.separator} strokeWidth={1} strokeDasharray="2.5 2">
          {loads}
        </g>
      )}

      <g stroke={INK.primary} strokeWidth={small ? 0.5 : 0.9} strokeOpacity={view === 'timed' ? 0.25 : view === 'net' ? (small ? 0.3 : 0.55) : 0.6}>
        {sinkLines}
      </g>

      {view !== 'net' && (
        <>
          <g stroke={INK.primary} strokeWidth={small ? 1.5 : 2.25} strokeOpacity={view === 'timed' ? 0.3 : 1} strokeLinecap="round">
            <line x1={X(px)} y1={Y(py)} x2={X(root.x)} y2={Y(root.y)} />
            {nodes.map((n, i) =>
              n.parent === -1 ? null : <line key={i} x1={X(nodes[n.parent].x)} y1={Y(nodes[n.parent].y)} x2={X(n.x)} y2={Y(n.y)} />,
            )}
          </g>
          {view === 'timed' && (
            <g fill="none" stroke={INK.primary} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
              <path d={pathTo(sinks.earliest)} />
              <path d={pathTo(sinks.latest)} />
            </g>
          )}
          <g fill={CLOCK_TREE_SWATCHES.buffer} stroke={INK.primary} strokeWidth={1.5}>
            {nodes.map((n, i) => (
              <circle key={i} cx={X(n.x)} cy={Y(n.y)} r={small ? (n.depth === nodes[nodes.length - 1].depth ? 3 : 5) : 6.5} />
            ))}
          </g>
          {view === 'timed' && (
            <>
              {mark(sinks.earliest, 'first')}
              {mark(sinks.latest, 'last')}
            </>
          )}
        </>
      )}

      <rect x={X(px) - 5} y={Y(py) - 5} width={10} height={10} fill={INK.primary} />
      <text
        x={X(px)}
        y={py - dy0 < dieH / 2 ? Y(py) - 12 : Y(py) + 22}
        textAnchor="middle"
        fontFamily={TYPOGRAPHY.mono}
        fontSize={12.5}
        fontWeight={700}
        fill={INK.primary}
        stroke={SURFACES.sheet}
        strokeWidth={4}
        paintOrder="stroke"
      >
        clk
      </text>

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

export const ClockTreeCanvas = memo(ClockTreeCanvasImpl);
