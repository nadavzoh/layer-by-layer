import { memo, useId, useMemo } from 'react';
import type { StreamWindow } from '../../types/chip';
import { INK, SURFACES } from '../../design-system';
import { STREAM_LAYERS } from './shared';
import { shapesPath } from './StreamWindowMap';

const WIDTH = 760;

/** The part of the window that the model shows, in nanometers. It keeps clear of the edges, where shapes are cut. */
export const PRINT_VIEW = { x: 3000, y: 3500, w: 6900, h: 4080 } as const;

/** The narrowest rectangle on a layer of the window, in nanometers. */
export function narrowest(win: StreamWindow, layer: string): number {
  const found = win.layers.find((l) => l.name === layer);
  let least = Infinity;
  for (const s of found ? [...found.library, ...found.router] : []) {
    if (s.length !== 8) continue;
    const xs = [s[0], s[2], s[4], s[6]];
    const ys = [s[1], s[3], s[5], s[7]];
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    // Shapes cut by the edge of the window are narrower than anything that was drawn.
    const inside = Math.min(...xs) > 0 && Math.max(...xs) < win.sizeNm[0] && Math.min(...ys) > 0 && Math.max(...ys) < win.sizeNm[1];
    if (inside) least = Math.min(least, w, h);
  }
  return least;
}

/**
 * A layer as drawn (outlines) and as a simple model of the optics prints it (filled): the drawing is
 * blurred by `blurNm` and whatever is left above half strength counts as printed.
 */
function PrintModelImpl({ window: win, layer, blurNm, summary }: { window: StreamWindow; layer: string; blurNm: number; summary: string }) {
  const id = useId();
  const scale = WIDTH / PRINT_VIEW.w;
  const height = PRINT_VIEW.h * scale;
  const style = STREAM_LAYERS.find((l) => l.name === layer) ?? STREAM_LAYERS[0];
  const d = useMemo(() => {
    const found = win.layers.find((l) => l.name === layer);
    return found ? shapesPath([...found.library, ...found.router], scale, PRINT_VIEW.h, PRINT_VIEW.x, PRINT_VIEW.y) : '';
  }, [win, layer, scale]);
  const sigma = blurNm * scale;
  const margin = 60;
  return (
    <svg viewBox={`-2 -2 ${WIDTH + 4} ${(height + 4).toFixed(1)}`} role="img" aria-label={summary} className="block h-auto w-full min-w-[640px] max-w-[860px]">
      <defs>
        <clipPath id={`${id}-clip`}>
          <rect x={0} y={0} width={WIDTH} height={height} />
        </clipPath>
        <filter id={`${id}-print`} filterUnits="userSpaceOnUse" x={-margin} y={-margin} width={WIDTH + 2 * margin} height={height + 2 * margin}>
          <feGaussianBlur stdDeviation={Math.max(sigma, 0.01)} />
          <feComponentTransfer>
            <feFuncA type="discrete" tableValues="0 1" />
          </feComponentTransfer>
        </filter>
      </defs>
      <rect x={0} y={0} width={WIDTH} height={height} fill={SURFACES.sheet} />
      <g clipPath={`url(#${id}-clip)`}>
        <g filter={`url(#${id}-print)`}>
          <path d={d} fill={style.fill} />
        </g>
        <path d={d} fill="none" stroke={INK.primary} strokeWidth={1.3} strokeDasharray="5 3" />
      </g>
      <rect x={0} y={0} width={WIDTH} height={height} fill="none" stroke={INK.primary} strokeWidth={2} />
    </svg>
  );
}

export const PrintModel = memo(PrintModelImpl);
