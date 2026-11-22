import { memo, type ReactElement } from 'react';
import type { RoutingDesign } from '../../types/chip';
import { ACCENTS, INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

const SIZE = 600;
const PAD = 16;
const PAD_BOTTOM = 40;

export type NetView = 'corridor' | 'wires' | 'vias';

export const NET_SWATCHES = {
  pin: SILICON_MATERIALS.metal.right,
  met1: SILICON_MATERIALS.metal2.right,
  met2: INK.primary,
  corridor: ACCENTS.mintTint,
} as const;

const halo = { stroke: SURFACES.sheet, strokeWidth: 4, paintOrder: 'stroke' } as const;

function NetCanvasImpl({
  design,
  view,
  summary,
}: {
  design: RoutingDesign;
  view: NetView;
  /** What is drawn, in words, for readers who cannot see the drawing */
  summary: string;
}) {
  const { net, grid, tracks } = design;
  const [bx0, by0, bx1, by1] = net.box;
  const boxW = bx1 - bx0;
  const boxH = by1 - by0;
  const scale = SIZE / Math.max(boxW, boxH);
  const width = boxW * scale;
  const height = boxH * scale;
  const X = (um: number) => PAD + (um - bx0) * scale;
  const Y = (um: number) => PAD + (by1 - um) * scale;
  const clip = (b: readonly number[]) => {
    const x0 = Math.max(b[0], bx0);
    const y0 = Math.max(b[1], by0);
    const x1 = Math.min(b[2], bx1);
    const y1 = Math.min(b[3], by1);
    return { x: X(x0), y: Y(y1), width: Math.max(0, (x1 - x0) * scale), height: Math.max(0, (y1 - y0) * scale) };
  };

  /* Tiles of the die that fall inside this view, with the layers the net may use in each. */
  const tiles: { box: [number, number, number, number]; layers: string[] }[] = [];
  const edgesX = [...grid.xs, design.die[2]];
  const edgesY = [...grid.ys, design.die[3]];
  for (let j = 0; j + 1 < edgesY.length; j++) {
    for (let i = 0; i + 1 < edgesX.length; i++) {
      const box: [number, number, number, number] = [edgesX[i], edgesY[j], edgesX[i + 1], edgesY[j + 1]];
      if (box[0] < bx0 - 0.01 || box[2] > bx1 + 0.01 || box[1] < by0 - 0.01 || box[3] > by1 + 0.01) continue;
      const layers = new Set<string>();
      for (const g of net.guides) {
        if (box[0] >= g.box[0] - 0.01 && box[2] <= g.box[2] + 0.01 && box[1] >= g.box[1] - 0.01 && box[3] <= g.box[3] + 0.01) layers.add(g.layer);
      }
      tiles.push({ box, layers: [...layers].sort() });
    }
  }

  /* The tracks of met1 and met2, drawn only in the tiles where the corridor allows that layer. */
  const trackLines: ReactElement[] = [];
  if (view !== 'corridor') {
    for (const [n, tile] of tiles.entries()) {
      const [x0, y0, x1, y1] = tile.box;
      if (tile.layers.includes('met1')) {
        const t = tracks.met1.Y;
        for (let k = Math.ceil((y0 - t.startUm) / t.stepUm); t.startUm + k * t.stepUm < y1; k++) {
          const y = Y(t.startUm + k * t.stepUm);
          trackLines.push(<line key={`h${n}-${k}`} x1={X(x0)} y1={y} x2={X(x1)} y2={y} />);
        }
      }
      if (tile.layers.includes('met2')) {
        const t = tracks.met2.X;
        for (let k = Math.ceil((x0 - t.startUm) / t.stepUm); t.startUm + k * t.stepUm < x1; k++) {
          const x = X(t.startUm + k * t.stepUm);
          trackLines.push(<line key={`v${n}-${k}`} x1={x} y1={Y(y0)} x2={x} y2={Y(y1)} />);
        }
      }
    }
  }

  const wireWidth = Math.max(3.5, 0.14 * scale);
  const driver = net.pins.find((p) => p.driver) ?? net.pins[0];

  return (
    <svg
      viewBox={`0 0 ${PAD * 2 + width} ${PAD + height + PAD_BOTTOM}`}
      className="h-auto w-full min-w-[520px]"
      style={{ maxWidth: `${Math.round(((PAD * 2 + width) / (PAD * 2 + SIZE)) * 660)}px` }}
      role="img"
      aria-label={summary}
    >
      <rect x={PAD} y={PAD} width={width} height={height} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />

      <g fill={view === 'corridor' ? NET_SWATCHES.corridor : SURFACES.sheet}>
        {tiles
          .filter((t) => t.layers.length > 0)
          .map((t, i) => (
            <rect key={i} {...clip(t.box)} />
          ))}
      </g>
      <g fill={SURFACES.draft} stroke={SURFACES.line} strokeWidth={1}>
        {net.cells.map((c, i) => (
          <rect key={i} {...clip(c)} fillOpacity={view === 'corridor' ? 0.55 : 1} />
        ))}
      </g>
      <g stroke={INK.separator} strokeWidth={1} strokeOpacity={0.2}>
        {trackLines}
      </g>
      <g fill="none" stroke={INK.separator} strokeWidth={1.25} strokeDasharray="5 4">
        {tiles.map((t, i) => (
          <rect key={i} {...clip(t.box)} />
        ))}
      </g>
      {view === 'corridor' &&
        tiles
          .filter((t) => t.layers.length > 0)
          .map((t, i) => (
            <text
              key={i}
              x={X(t.box[0]) + 8}
              y={Y(t.box[3]) + 18}
              fontFamily={TYPOGRAPHY.mono}
              fontSize={12}
              fontWeight={700}
              fill={INK.mintDoneLabel}
              {...halo}
              stroke={NET_SWATCHES.corridor}
            >
              {t.layers.join(' ')}
            </text>
          ))}

      <g fill={NET_SWATCHES.pin} stroke={INK.separator} strokeWidth={1}>
        {net.pins.map((p) => (
          <rect key={p.instance} {...clip(p.box)} />
        ))}
      </g>

      {view !== 'corridor' && (
        <g strokeLinecap="square" strokeWidth={wireWidth} strokeOpacity={view === 'vias' ? 0.7 : 1}>
          {net.wires
            .filter((w) => w.layer === 'met1')
            .map((w, i) => (
              <line key={`a${i}`} x1={X(w.from[0])} y1={Y(w.from[1])} x2={X(w.to[0])} y2={Y(w.to[1])} stroke={NET_SWATCHES.met1} />
            ))}
          {net.wires
            .filter((w) => w.layer !== 'met1')
            .map((w, i) => (
              <line key={`b${i}`} x1={X(w.from[0])} y1={Y(w.from[1])} x2={X(w.to[0])} y2={Y(w.to[1])} stroke={NET_SWATCHES.met2} />
            ))}
        </g>
      )}

      {view === 'vias' && (
        <g fill={SURFACES.sheet} stroke={INK.primary} strokeWidth={2}>
          {net.vias.map((v, i) =>
            v.from === 'li1' ? (
              <circle key={i} cx={X(v.x)} cy={Y(v.y)} r={5.5} />
            ) : (
              <g key={i}>
                <rect x={X(v.x) - 7} y={Y(v.y) - 7} width={14} height={14} />
                <path d={`M${X(v.x) - 7},${Y(v.y) - 7} l14,14 M${X(v.x) + 7},${Y(v.y) - 7} l-14,14`} strokeWidth={1.25} />
              </g>
            ),
          )}
        </g>
      )}

      <text
        x={X((driver.box[0] + driver.box[2]) / 2)}
        y={Y(driver.box[3]) - 9 < PAD + 16 ? Y(driver.box[1]) + 19 : Y(driver.box[3]) - 9}
        textAnchor={X(driver.box[2]) > PAD + width - 60 ? 'end' : X(driver.box[0]) < PAD + 60 ? 'start' : 'middle'}
        fontFamily={TYPOGRAPHY.mono}
        fontSize={12.5}
        fontWeight={700}
        fill={INK.primary}
        {...halo}
      >
        driver
      </text>

      <text x={PAD + width / 2} y={PAD + height + 26} textAnchor="middle" fontFamily={TYPOGRAPHY.mono} fontSize={12} fontWeight={700} fill={INK.muted}>
        {`${boxW.toFixed(1)} um across, tiles of ${grid.stepUm} um`}
      </text>
    </svg>
  );
}

export const NetCanvas = memo(NetCanvasImpl);
