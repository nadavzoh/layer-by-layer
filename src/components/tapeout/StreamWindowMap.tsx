import { memo, useMemo } from 'react';
import type { StreamWindow } from '../../types/chip';
import { INK, SURFACES, TYPOGRAPHY } from '../../design-system';
import { STREAM_LAYERS, type LayerGroup } from './shared';

const WIDTH = 760;
const NOTE = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.primary } as const;

export type StreamView = 'placed' | 'routed' | 'merged';

/** Every shape of a list as one SVG path. Shapes are flat lists of x, y pairs in nanometers, y pointing up. */
export function shapesPath(shapes: number[][], scale: number, heightNm: number, x0 = 0, y0 = 0): string {
  let d = '';
  for (const s of shapes) {
    for (let i = 0; i < s.length; i += 2) {
      d += `${i ? 'L' : 'M'}${((s[i] - x0) * scale).toFixed(1)} ${((heightNm - (s[i + 1] - y0)) * scale).toFixed(1)}`;
    }
    d += 'Z';
  }
  return d;
}

/**
 * One window of a layout at three moments: the placed cells as place and route knows them, the shapes the
 * router wrote, and the stream with the drawing of every cell merged in. `groups` picks the layers of the
 * last view.
 */
function StreamWindowMapImpl({ window: win, view, groups, summary }: { window: StreamWindow; view: StreamView; groups: ReadonlySet<LayerGroup>; summary: string }) {
  const [widthNm, heightNm] = win.sizeNm;
  const scale = WIDTH / widthNm;
  const height = heightNm * scale;
  const paths = useMemo(
    () => new Map(win.layers.map((l) => [l.name, { library: shapesPath(l.library, scale, heightNm), router: shapesPath(l.router, scale, heightNm) }])),
    [win, scale, heightNm]
  );
  return (
    <svg viewBox={`-2 -2 ${WIDTH + 4} ${(height + 4).toFixed(1)}`} role="img" aria-label={summary} className="block h-auto w-full min-w-[640px] max-w-[860px]">
      <rect x={0} y={0} width={WIDTH} height={height} fill={SURFACES.sheet} />
      {view !== 'merged' &&
        win.cells.map((c, i) => {
          const [x0, y0, x1, y1] = c.box;
          const w = (x1 - x0) * scale;
          const h = (y1 - y0) * scale;
          const x = x0 * scale;
          const y = (heightNm - y1) * scale;
          const name = c.kind.replace('tapvpwrvgnd_1', 'tap');
          return (
            <g key={i}>
              <rect x={x} y={y} width={w} height={h} fill={c.filler ? SURFACES.grid2d : SURFACES.draft} stroke={INK.primary} strokeWidth={1.5} />
              {view === 'placed' && !c.cut && w > name.length * 7.6 + 10 && (
                <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" {...NOTE}>
                  {name}
                </text>
              )}
            </g>
          );
        })}
      {view !== 'placed' &&
        STREAM_LAYERS.map((style) => {
          const p = paths.get(style.name);
          if (!p) return null;
          const library = view === 'merged' && groups.has(style.group) && p.library;
          const router = (view === 'routed' || groups.has(style.group)) && p.router;
          if (!library && !router) return null;
          return (
            <g key={style.name} fill={style.fill} fillOpacity={style.opacity} stroke={SURFACES.inkLine} strokeWidth={0.8} strokeOpacity={style.name === 'nwell' ? 0.4 : 0.8}>
              {library && <path d={library} />}
              {router && <path d={router} />}
            </g>
          );
        })}
      {view === 'merged' &&
        win.cells.map((c, i) => {
          const [x0, y0, x1, y1] = c.box;
          return <rect key={i} x={x0 * scale} y={(heightNm - y1) * scale} width={(x1 - x0) * scale} height={(y1 - y0) * scale} fill="none" stroke={INK.primary} strokeWidth={1} strokeDasharray="5 4" strokeOpacity={0.55} />;
        })}
      <rect x={0} y={0} width={WIDTH} height={height} fill="none" stroke={INK.primary} strokeWidth={2} />
    </svg>
  );
}

export const StreamWindowMap = memo(StreamWindowMapImpl);
