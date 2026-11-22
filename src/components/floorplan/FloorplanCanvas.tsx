import type { FloorplanDesign, FloorplanStripe } from '../../types/chip';
import { INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

export interface FloorplanLayers {
  rows: boolean;
  taps: boolean;
  pins: boolean;
  rails: boolean;
  vertical: boolean;
  horizontal: boolean;
  vias: boolean;
}

export type NetFilter = 'both' | 'VDD' | 'VSS';

const SIZE = 600;
const PAD_LEFT = 44;
const PAD_TOP = 14;
const PAD_BOTTOM = 40;
const PAD_RIGHT = 14;

/* Metal is coloured by the direction it runs in: horizontal layers slate, vertical layers violet.
 * Within a layer, VDD takes the dark tone of the ramp and VSS the light one. */
const HORIZONTAL = SILICON_MATERIALS.metal;
const VERTICAL = SILICON_MATERIALS.metal2;

const label = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.muted } as const;

export function FloorplanCanvas({
  design,
  siteWidthUm,
  show,
  net = 'both',
  summary,
}: {
  design: FloorplanDesign;
  siteWidthUm: number;
  show: FloorplanLayers;
  net?: NetFilter;
  /** What is drawn, in words, for readers who cannot see the drawing */
  summary: string;
}) {
  const [dx0, dy0, dx1, dy1] = design.die;
  const dieW = dx1 - dx0;
  const dieH = dy1 - dy0;
  const scale = SIZE / Math.max(dieW, dieH);
  const X = (x: number) => PAD_LEFT + (x - dx0) * scale;
  const Y = (y: number) => PAD_TOP + (dy1 - y) * scale;
  const [cx0, cy0, cx1, cy1] = design.core;
  const rowH = design.rowHeightUm * scale;
  const power = show.rails || show.vertical || show.horizontal;

  const visible = (s: FloorplanStripe) => {
    if (net !== 'both' && s.net !== net) return false;
    if (s.followPin) return show.rails;
    return s.x1 === s.x2 ? show.vertical : show.horizontal;
  };

  const stripe = (s: FloorplanStripe, i: number) => {
    const isVertical = s.x1 === s.x2;
    const ramp = isVertical ? VERTICAL : HORIZONTAL;
    const thick = Math.max(1, s.widthUm * scale);
    const x = isVertical ? X(s.x1) - thick / 2 : X(Math.min(s.x1, s.x2));
    const y = isVertical ? Y(Math.max(s.y1, s.y2)) : Y(s.y1) - thick / 2;
    const w = isVertical ? thick : Math.abs(s.x2 - s.x1) * scale;
    const h = isVertical ? Math.abs(s.y2 - s.y1) * scale : thick;
    const wide = thick >= 3;
    const fill = s.net === 'VDD' ? ramp.right : wide ? ramp.top : ramp.front;
    return (
      <rect
        key={i}
        x={x}
        y={y}
        width={w}
        height={h}
        fill={fill ?? undefined}
        stroke={wide ? (ramp.right ?? undefined) : 'none'}
        strokeWidth={wide ? 1 : 0}
      />
    );
  };

  // Via stacks at their real footprint: a strap-wide square between two straps, a rail-high bar down to a rail
  const strapVia = Math.max(3, 1.6 * scale);
  const railVia = Math.max(1.5, 0.48 * scale);
  // Pins are drawn larger than they are, and a little smaller on a die with many of them
  const pinSize = design.pins.length > 100 ? 4 : 6;

  return (
    <svg
      viewBox={`0 0 ${PAD_LEFT + SIZE + PAD_RIGHT} ${PAD_TOP + SIZE + PAD_BOTTOM}`}
      className="h-auto w-full min-w-[520px] max-w-[660px]"
      role="img"
      aria-label={summary}
    >
      {/* Die */}
      <rect x={X(dx0)} y={Y(dy1)} width={dieW * scale} height={dieH * scale} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />

      {/* Core, as one box or as rows */}
      {show.rows ? (
        <g opacity={power ? 0.55 : 1}>
          {Array.from({ length: design.rowCount }, (_, i) => (
            <rect
              key={i}
              x={X(cx0)}
              y={Y(cy0 + (i + 1) * design.rowHeightUm)}
              width={(cx1 - cx0) * scale}
              height={rowH}
              fill={i % 2 === 0 ? SURFACES.draft : SURFACES.grid2d}
              stroke={rowH >= 8 ? SURFACES.line : 'none'}
              strokeWidth={0.75}
            />
          ))}
        </g>
      ) : (
        <rect
          x={X(cx0)}
          y={Y(cy1)}
          width={(cx1 - cx0) * scale}
          height={(cy1 - cy0) * scale}
          fill={SURFACES.draft}
          stroke={SURFACES.fiducial}
          strokeWidth={1.25}
          strokeDasharray="6 4"
        />
      )}

      {show.taps &&
        design.taps.map(([x, y], i) => (
          <rect
            key={i}
            x={X(x)}
            y={Y(y + design.rowHeightUm)}
            width={Math.max(1.4, siteWidthUm * scale)}
            height={rowH}
            fill={INK.separator}
          />
        ))}

      {/* Power grid, lowest layer first */}
      {design.stripes.filter((s) => s.followPin && visible(s)).map(stripe)}
      {design.stripes.filter((s) => !s.followPin && s.x1 === s.x2 && visible(s)).map(stripe)}
      {design.stripes.filter((s) => !s.followPin && s.x1 !== s.x2 && visible(s)).map(stripe)}
      {show.vias &&
        design.vias
          .filter((v) => net === 'both' || v.net === net)
          .map((v, i) => {
            const h = v.to === 'met5' ? strapVia : railVia;
            return <rect key={i} x={X(v.x) - strapVia / 2} y={Y(v.y) - h / 2} width={strapVia} height={h} fill={INK.primary} />;
          })}

      {show.pins &&
        design.pins.map((p) => (
          <rect
            key={p.name}
            x={Math.min(Math.max(X(p.x) - pinSize / 2, X(dx0) - pinSize / 2), X(dx1) - pinSize / 2)}
            y={Math.min(Math.max(Y(p.y) - pinSize / 2, Y(dy1) - pinSize / 2), Y(dy0) - pinSize / 2)}
            width={pinSize}
            height={pinSize}
            fill={p.direction === 'input' ? INK.primary : SURFACES.sheet}
            stroke={INK.primary}
            strokeWidth={pinSize < 6 ? 1 : 1.5}
          >
            <title>{`${p.name}, ${p.direction}, on ${p.layer}`}</title>
          </rect>
        ))}

      {/* Dimensions */}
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

/** The swatches that explain the drawing, as HTML next to it. */
export const GRID_SWATCHES = {
  horizontalVdd: HORIZONTAL.right,
  horizontalVss: HORIZONTAL.top,
  verticalVdd: VERTICAL.right,
  verticalVss: VERTICAL.top,
  tap: INK.separator,
  via: INK.primary,
} as const;
