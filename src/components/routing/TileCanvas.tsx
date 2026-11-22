import { memo, type ReactElement } from 'react';
import type { RoutingDesign } from '../../types/chip';
import { ACCENTS, INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

const SIZE = 600;
const PAD_LEFT = 44;
const PAD_TOP = 14;
const PAD_BOTTOM = 40;
const PAD_RIGHT = 14;

const label = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.muted } as const;

export type TileView = 'grid' | 'net' | 'load';

export const TILE_SWATCHES = {
  cell: SILICON_MATERIALS.metal.right,
  taken: INK.separator,
  full: ACCENTS.amber,
  corridor: ACCENTS.mint,
} as const;

/** How dark a tile is drawn for a given share of its tracks taken. */
export function loadOpacity(share: number): number {
  return 0.05 + 0.87 * Math.min(1, share) ** 1.7;
}

function TileCanvasImpl({
  design,
  layerName,
  view,
  summary,
}: {
  design: RoutingDesign;
  layerName: string;
  view: TileView;
  /** What is drawn, in words, for readers who cannot see the drawing */
  summary: string;
}) {
  const [dx0, dy0, dx1, dy1] = design.die;
  const dieW = dx1 - dx0;
  const dieH = dy1 - dy0;
  const scale = SIZE / Math.max(dieW, dieH);
  const X = (um: number) => PAD_LEFT + (um - dx0) * scale;
  const Y = (um: number) => PAD_TOP + (dy1 - um) * scale;
  const { cells, grid, net } = design;
  const cols = grid.xs.length;
  const rows = grid.ys.length;
  const right = (i: number) => (i + 1 < cols ? grid.xs[i + 1] : dx1);
  const top = (j: number) => (j + 1 < rows ? grid.ys[j + 1] : dy1);
  const layer = grid.layers.find((l) => l.name === layerName) ?? grid.layers[0];
  const roomy = grid.stepUm * scale >= 40;
  const rowH = design.rowHeightUm * scale;

  const backdrop: ReactElement[] = [];
  for (let i = 0; i < cells.x.length; i++) {
    backdrop.push(
      <rect key={i} x={X(cells.x[i] / 100)} y={Y(cells.y[i] / 100 + design.rowHeightUm)} width={Math.max(1, (cells.w[i] / 100) * scale)} height={rowH} />,
    );
  }

  const tiles: ReactElement[] = [];
  const numbers: ReactElement[] = [];
  if (view !== 'net') {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (layer.direction === 'horizontal' ? i === cols - 1 : j === rows - 1) continue;
        const index = j * cols + i;
        const capacity = layer.capacity[index];
        const usage = layer.usage[index];
        const x = X(grid.xs[i]);
        const y = Y(top(j));
        const w = (right(i) - grid.xs[i]) * scale;
        const h = (top(j) - grid.ys[j]) * scale;
        const share = capacity ? usage / capacity : 0;
        const full = view === 'load' && capacity > 0 && usage >= capacity;
        if (view === 'load') {
          tiles.push(
            <rect
              key={index}
              x={x}
              y={y}
              width={w}
              height={h}
              fill={full ? TILE_SWATCHES.full : TILE_SWATCHES.taken}
              fillOpacity={full ? 1 : loadOpacity(share)}
              stroke={full && roomy ? INK.primary : 'none'}
              strokeWidth={1.5}
            />,
          );
        }
        if (roomy) {
          numbers.push(
            <text
              key={index}
              x={x + w / 2}
              y={y + h / 2 + 4}
              textAnchor="middle"
              fontFamily={TYPOGRAPHY.mono}
              fontSize={view === 'load' ? 11.5 : 13}
              fontWeight={700}
              fill={view === 'load' && !full && loadOpacity(share) > 0.48 ? SURFACES.sheet : INK.primary}
            >
              {view === 'load' ? `${usage}/${capacity}` : capacity}
            </text>,
          );
        }
      }
    }
  }

  /* The tiles the global router gave the net of the next page, whatever the layer. */
  const corridor = new Set<number>();
  for (const g of net.guides) {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (grid.xs[i] >= g.box[0] - 0.01 && right(i) <= g.box[2] + 0.01 && grid.ys[j] >= g.box[1] - 0.01 && top(j) <= g.box[3] + 0.01) {
          corridor.add(j * cols + i);
        }
      }
    }
  }

  const gridLines: ReactElement[] = [];
  for (let i = 1; i < cols; i++) gridLines.push(<line key={`x${i}`} x1={X(grid.xs[i])} y1={Y(dy0)} x2={X(grid.xs[i])} y2={Y(dy1)} />);
  for (let j = 1; j < rows; j++) gridLines.push(<line key={`y${j}`} x1={X(dx0)} y1={Y(grid.ys[j])} x2={X(dx1)} y2={Y(grid.ys[j])} />);

  const labelLeft = (net.box[0] + net.box[2]) / 2 > (dx0 + dx1) / 2;

  return (
    <svg
      viewBox={`0 0 ${PAD_LEFT + SIZE + PAD_RIGHT} ${PAD_TOP + SIZE + PAD_BOTTOM}`}
      className="h-auto w-full min-w-[520px] max-w-[660px]"
      role="img"
      aria-label={summary}
    >
      <rect x={X(dx0)} y={Y(dy1)} width={dieW * scale} height={dieH * scale} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
      <g fill={TILE_SWATCHES.cell} fillOpacity={view === 'load' ? 0 : 0.3}>
        {backdrop}
      </g>
      {tiles}
      <g stroke={INK.separator} strokeWidth={roomy ? 1 : 0.5} strokeOpacity={view === 'load' ? 0.35 : 0.6}>
        {gridLines}
      </g>
      {numbers}

      {view === 'net' && (
        <>
          <g fill={TILE_SWATCHES.corridor} fillOpacity={0.75} stroke={INK.primary} strokeWidth={roomy ? 1.5 : 1}>
            {[...corridor].map((index) => {
              const i = index % cols;
              const j = Math.floor(index / cols);
              return (
                <rect key={index} x={X(grid.xs[i])} y={Y(top(j))} width={(right(i) - grid.xs[i]) * scale} height={(top(j) - grid.ys[j]) * scale} />
              );
            })}
          </g>
          <g fill={INK.primary}>
            {net.pins.map((p) => (
              <circle key={p.instance} cx={X((p.box[0] + p.box[2]) / 2)} cy={Y((p.box[1] + p.box[3]) / 2)} r={roomy ? 4 : 2} />
            ))}
          </g>
          <text
            x={labelLeft ? X(net.box[0]) - 8 : X(net.box[2]) + 8}
            y={Y((net.box[1] + net.box[3]) / 2) + 4}
            textAnchor={labelLeft ? 'end' : 'start'}
            fontFamily={TYPOGRAPHY.mono}
            fontSize={12.5}
            fontWeight={700}
            fill={INK.primary}
            stroke={SURFACES.sheet}
            strokeWidth={4}
            paintOrder="stroke"
          >
            {`net ${net.name}`}
          </text>
        </>
      )}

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

export const TileCanvas = memo(TileCanvasImpl);
