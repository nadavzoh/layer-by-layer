import {
  INK,
  LAYOUT,
  SILICON_MATERIALS,
  SURFACES,
  TYPOGRAPHY,
  buildIsoBoxFaces,
  projectIso,
  type BoxBounds3D,
  type IsoFacePalette,
  type IsoProjectionConfig,
} from '../design-system';

/* Origin chosen so the stack (34..432 wide, 43..357 tall, shadow included) sits centred in the viewBox */
const VIEW: IsoProjectionConfig = { originX: 142, originY: 202, ux: 29, uy: 6, vx: -18, vy: 14.5, zy: -26 };
const STROKE = SURFACES.inkLine;

interface Slab {
  bounds: BoxBounds3D;
  palette: IsoFacePalette;
}

interface StackLayer {
  id: string;
  name: string;
  role: string;
  slabs: Slab[];
  /** World point the label leader attaches to */
  anchor: [number, number, number];
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): BoxBounds3D => ({
  x0,
  x1,
  y0,
  y1,
  z0,
  z1,
});

const M = SILICON_MATERIALS;

/* Routing direction alternates layer to layer, and wires grow wider and thicker toward the top */
const LAYERS: StackLayer[] = [
  {
    id: 'substrate',
    name: 'SILICON',
    role: 'transistors live here',
    slabs: [{ bounds: box(0, 10, 0, 6, 0, 1.3), palette: M.substrate }],
    anchor: [10, 3, 0.65],
  },
  {
    id: 'poly',
    name: 'POLY',
    role: 'transistor gates',
    slabs: [1.6, 4.6, 7.6].map((x) => ({ bounds: box(x, x + 0.5, 0.6, 5.4, 1.3, 1.75), palette: M.poly })),
    anchor: [8.1, 3, 1.5],
  },
  {
    id: 'met1',
    name: 'METAL 1',
    role: 'wiring inside cells',
    slabs: [0.9, 2.9, 4.9].map((y) => ({ bounds: box(0.5, 9.5, y, y + 0.45, 2.3, 2.6), palette: M.nWell })),
    anchor: [9.5, 3.1, 2.45],
  },
  {
    id: 'met2',
    name: 'METAL 2',
    role: 'short routes',
    slabs: [1.4, 4.7, 8.0].map((x) => ({ bounds: box(x, x + 0.55, 0.3, 5.7, 3.2, 3.55), palette: M.pWell })),
    anchor: [8.55, 3, 3.38],
  },
  {
    id: 'met3',
    name: 'METAL 3',
    role: 'longer routes',
    slabs: [1.3, 3.9].map((y) => ({ bounds: box(0.4, 9.6, y, y + 0.85, 4.2, 4.6), palette: M.channel })),
    anchor: [9.6, 4.3, 4.4],
  },
  {
    id: 'met4',
    name: 'METAL 4',
    role: 'clock and power straps',
    slabs: [2.4, 6.4].map((x) => ({ bounds: box(x, x + 1.1, 0.2, 5.8, 5.3, 5.8), palette: M.metal2 })),
    anchor: [7.5, 3, 5.55],
  },
  {
    id: 'met5',
    name: 'METAL 5',
    role: 'power grid',
    slabs: [{ bounds: box(0.3, 9.7, 2.0, 4.0, 6.6, 7.3), palette: M.poly }],
    anchor: [9.7, 3, 6.95],
  },
];

const VIAS: BoxBounds3D[] = [
  box(1.72, 1.98, 2.98, 3.24, 1.75, 2.3),
  box(4.72, 4.98, 4.98, 5.24, 1.75, 2.3),
  box(4.84, 5.1, 2.98, 3.24, 2.6, 3.2),
  box(8.14, 8.4, 0.98, 1.24, 2.6, 3.2),
  box(4.8, 5.14, 4.16, 4.5, 3.55, 4.2),
  box(2.75, 3.15, 1.52, 1.92, 4.6, 5.3),
  box(6.75, 7.15, 4.12, 4.52, 4.6, 5.3),
  box(6.7, 7.2, 2.75, 3.25, 5.8, 6.6),
];

/** Vias that must be drawn after a given layer (they stand on top of it). */
const VIAS_AFTER: Record<string, number[]> = {
  poly: [0, 1],
  met1: [2, 3],
  met2: [4],
  met3: [5, 6],
  met4: [7],
};

function SlabShape({ bounds, palette }: Slab) {
  const f = buildIsoBoxFaces(bounds, VIEW);
  const common = { stroke: STROKE, strokeWidth: LAYOUT.isoStrokeWidthPx - 0.3, strokeLinejoin: 'round' as const };
  return (
    <g>
      <polygon points={f.right} fill={palette.right ?? 'none'} {...common} />
      <polygon points={f.front} fill={palette.front ?? 'none'} {...common} />
      <polygon points={f.top} fill={palette.top ?? 'none'} {...common} />
    </g>
  );
}

/**
 * Simplified, not-to-scale cutaway of a chip's layer stack: silicon and
 * polysilicon gates at the bottom, five metal layers above.
 */
export function LayerStackIllustration() {
  const labelX = 468;
  const labels = LAYERS.map((layer) => {
    const a = projectIso(layer.anchor[0], layer.anchor[1], layer.anchor[2], VIEW);
    return { layer, a };
  });
  /* Spread label rows evenly so they never collide, top layer first */
  const rowTop = 67;
  const rowGap = 43;

  return (
    <svg
      viewBox="12 21 612 358"
      role="img"
      aria-label="Cutaway of a chip layer stack: silicon at the bottom, polysilicon gates, and five metal wiring layers above, each wider than the last"
      className="block h-auto w-full"
    >
      <polygon
        points={[
          projectIso(0, 6, 0, VIEW),
          projectIso(10, 6, 0, VIEW),
          projectIso(10, 0, 0, VIEW),
        ]
          .map((p) => `${p.x},${p.y}`)
          .concat(
            [projectIso(10, 0, 0, VIEW), projectIso(10, 6, 0, VIEW), projectIso(0, 6, 0, VIEW)].map(
              (p) => `${p.x},${p.y + 8}`,
            ),
          )
          .join(' ')}
        fill={SURFACES.sheetShadow}
      />

      {LAYERS.map((layer) => (
        <g key={layer.id}>
          {layer.slabs.map((slab, i) => (
            <SlabShape key={i} {...slab} />
          ))}
          {(VIAS_AFTER[layer.id] ?? []).map((vi) => (
            <SlabShape key={`via-${vi}`} bounds={VIAS[vi]} palette={M.via} />
          ))}
        </g>
      ))}

      {labels.map(({ layer, a }, i) => {
        const row = LAYERS.length - 1 - i;
        const y = rowTop + row * rowGap;
        return (
          <g key={`label-${layer.id}`}>
            <polyline
              points={`${a.x.toFixed(1)},${a.y.toFixed(1)} ${labelX - 26},${y - 4} ${labelX - 8},${y - 4}`}
              fill="none"
              stroke={INK.separator}
              strokeWidth={1.2}
            />
            <circle cx={a.x} cy={a.y} r={2.6} fill={SURFACES.sheet} stroke={STROKE} strokeWidth={1.3} />
            <text x={labelX} y={y} fontFamily={TYPOGRAPHY.mono} fontSize={12.5} fontWeight={700} fill={INK.primary}>
              {layer.name}
            </text>
            <text x={labelX} y={y + 16} fontFamily={TYPOGRAPHY.sans} fontSize={12.5} fill={INK.muted}>
              {layer.role}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
