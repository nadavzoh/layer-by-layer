import type { LibraryCell } from '../../types/chip';
import { INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

export interface CellLayerStyle {
  id: string;
  label: string;
  /** SKY130 layer name, as it appears in the files */
  pdkName: string;
  role: string;
  fill: string;
  opacity: number;
}

/** Drawn layers of a SKY130 standard cell, bottom to top. */
export const CELL_LAYERS: CellLayerStyle[] = [
  { id: 'nwell', label: 'N-well', pdkName: 'nwell', role: 'The tub of n-type silicon that PMOS transistors are built in.', fill: SILICON_MATERIALS.nWell.top, opacity: 0.75 },
  { id: 'diff', label: 'Diffusion', pdkName: 'diff', role: 'Doped silicon: the sources and drains of the transistors.', fill: SILICON_MATERIALS.channel.top, opacity: 0.95 },
  { id: 'poly', label: 'Polysilicon', pdkName: 'poly', role: 'The gates. Wherever poly crosses diffusion there is a transistor.', fill: SILICON_MATERIALS.poly.front, opacity: 0.95 },
  { id: 'licon', label: 'Contacts', pdkName: 'licon1', role: 'Plugs joining diffusion and poly up to the first wiring layer.', fill: SILICON_MATERIALS.via.right, opacity: 1 },
  { id: 'li1', label: 'Local interconnect', pdkName: 'li1', role: 'Short wires inside the cell. The signal pins are shapes on this layer.', fill: SILICON_MATERIALS.metal.front, opacity: 0.85 },
  { id: 'mcon', label: 'Metal contacts', pdkName: 'mcon', role: 'Plugs joining local interconnect up to metal 1.', fill: SILICON_MATERIALS.via.front, opacity: 1 },
  { id: 'met1', label: 'Metal 1', pdkName: 'met1', role: 'The power and ground rails that run along the top and bottom edge.', fill: SILICON_MATERIALS.metal2.front, opacity: 0.6 },
];

const text = {
  fontFamily: TYPOGRAPHY.mono,
  fontSize: 12,
  fontWeight: 700,
  fill: INK.primary,
} as const;

/**
 * The drawn layout of one standard cell, from the GDS polygons baked by
 * eda/scripts/bake_cell_library.py. Rendered at one screen pixel per SVG unit
 * so labels stay legible whatever the width of the cell.
 */
export function CellLayout({
  cell,
  visible,
  siteWidthUm,
  maxWidthPx = 800,
}: {
  cell: LibraryCell;
  visible: ReadonlySet<string>;
  siteWidthUm: number;
  maxWidthPx?: number;
}) {
  const layout = cell.layout;
  if (!layout) return null;
  const [bx0, by0, bx1, by1] = layout.bbox;
  const cellW = cell.lef.widthUm;
  const cellH = cell.lef.heightUm;
  const ml = 104;
  const mr = 96;
  const mt = 18;
  const mb = 58;
  const s = Math.min(150, (maxWidthPx - ml - mr) / (bx1 - bx0));
  const w = ml + (bx1 - bx0) * s + mr;
  const h = mt + (by1 - by0) * s + mb;
  const X = (um: number) => ml + (um - bx0) * s;
  const Y = (um: number) => mt + (by1 - um) * s;

  const diffs = layout.layers.diff ?? [];
  const centerY = (poly: number[]) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 1; i < poly.length; i += 2) {
      lo = Math.min(lo, poly[i]);
      hi = Math.max(hi, poly[i]);
    }
    return (lo + hi) / 2;
  };
  const pmosY = diffs.filter((p) => centerY(p) > cellH / 2).map(centerY);
  const nmosY = diffs.filter((p) => centerY(p) <= cellH / 2).map(centerY);
  const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const pmosRow = avg(pmosY);
  const nmosRow = avg(nmosY);
  const sites = Array.from({ length: cell.siteCount + 1 }, (_, i) => i * siteWidthUm);
  const signalPins = layout.labels.filter((l) => l.layer === 'li1');

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w.toFixed(1)} ${h.toFixed(1)}`}
      role="img"
      aria-label={`Drawn layout of ${cell.name}: ${cellW.toFixed(2)} by ${cellH.toFixed(2)} micrometers, ${
        cell.siteCount
      } placement sites wide, with pins ${signalPins.map((p) => p.text).join(', ')}`}
      className="mx-auto block h-auto max-w-full"
    >
      {CELL_LAYERS.filter((l) => visible.has(l.id)).map((layer) => (
        <g key={layer.id} fill={layer.fill} fillOpacity={layer.opacity} stroke={SURFACES.inkLine} strokeWidth={layer.id === 'nwell' ? 1 : 1.2} strokeOpacity={layer.id === 'nwell' ? 0.5 : 0.9}>
          {(layout.layers[layer.id] ?? []).map((poly, i) => {
            const pts: string[] = [];
            for (let k = 0; k < poly.length; k += 2) pts.push(`${X(poly[k]).toFixed(1)},${Y(poly[k + 1]).toFixed(1)}`);
            return <polygon key={i} points={pts.join(' ')} />;
          })}
        </g>
      ))}

      {/* Cell boundary: the box the placer snaps into a row */}
      <rect x={X(0)} y={Y(cellH)} width={cellW * s} height={cellH * s} fill="none" stroke={INK.primary} strokeWidth={2} strokeDasharray="7 5" />

      {/* Signal pins */}
      {visible.has('li1') &&
        signalPins.map((p) => (
          <g key={p.text}>
            <rect x={X(p.x) - 18} y={Y(p.y) - 11} width={36} height={22} rx={6} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
            <text x={X(p.x)} y={Y(p.y) + 4.5} textAnchor="middle" {...text}>
              {p.text}
            </text>
          </g>
        ))}

      {/* Rails and transistor rows, labelled on the right */}
      <text x={X(bx1) + 10} y={Y(cellH) + 4} {...text}>
        VPWR rail
      </text>
      <text x={X(bx1) + 10} y={Y(0) + 4} {...text}>
        VGND rail
      </text>
      {pmosRow !== null && (
        <text x={X(bx1) + 10} y={Y(pmosRow) + 4} {...text} fontWeight={600} fill={INK.muted}>
          PMOS row
        </text>
      )}
      {nmosRow !== null && (
        <text x={X(bx1) + 10} y={Y(nmosRow) + 4} {...text} fontWeight={600} fill={INK.muted}>
          NMOS row
        </text>
      )}

      {/* Height dimension */}
      <g stroke={INK.muted} strokeWidth={1.4}>
        <line x1={X(bx0) - 16} y1={Y(cellH)} x2={X(bx0) - 16} y2={Y(0)} />
        <line x1={X(bx0) - 22} y1={Y(cellH)} x2={X(bx0) - 10} y2={Y(cellH)} />
        <line x1={X(bx0) - 22} y1={Y(0)} x2={X(bx0) - 10} y2={Y(0)} />
      </g>
      <text x={X(bx0) - 24} y={Y(cellH / 2) - 4} textAnchor="end" {...text}>
        {`${cellH.toFixed(2)} um`}
      </text>
      <text x={X(bx0) - 24} y={Y(cellH / 2) + 12} textAnchor="end" {...text} fontWeight={600} fill={INK.muted}>
        row height
      </text>

      {/* Placement sites */}
      <g stroke={INK.muted} strokeWidth={1.4}>
        <line x1={X(0)} y1={Y(by0) + 16} x2={X(cellW)} y2={Y(by0) + 16} />
        {sites.map((sx) => (
          <line key={sx} x1={X(sx)} y1={Y(by0) + 10} x2={X(sx)} y2={Y(by0) + 22} />
        ))}
      </g>
      <text x={X(cellW / 2)} y={Y(by0) + 42} textAnchor="middle" {...text}>
        {`${cell.siteCount} sites x ${siteWidthUm.toFixed(2)} um = ${cellW.toFixed(2)} um`}
      </text>
    </svg>
  );
}
