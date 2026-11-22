import { memo } from 'react';
import type { LateFixesData } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export type ChangeView = 'finished' | 'requirement' | 'change' | 'wires' | 'disturbed';

export const CHANGE_SWATCHES = {
  cell: SURFACES.grid2d,
  late: ACCENTS.rose,
  swapped: ACCENTS.mint,
  moved: ACCENTS.amber,
  wire: SURFACES.fiducial,
  recapped: ACCENTS.amberDeep,
  newWire: INK.primary,
} as const;

const SIZE = 620;
const PAD = 14;
const halo = { stroke: SURFACES.sheet, strokeWidth: 4, paintOrder: 'stroke' } as const;

/** The whole block, drawn from the layout before the change and the layout after it. */
function ChangeCanvasImpl({
  layout,
  view,
  late,
  summary,
}: {
  layout: LateFixesData['layout'];
  view: ChangeView;
  /** Instances on the path that is late, drawn in rose once the requirement has changed */
  late: string[];
  summary: string;
}) {
  const [dx0, dy0, dx1, dy1] = layout.die;
  const scale = SIZE / Math.max(dx1 - dx0, dy1 - dy0);
  const X = (um: number) => PAD + (um - dx0) * scale;
  const Y = (um: number) => PAD + (dy1 - um) * scale;
  const rect = (b: readonly number[]) => ({ x: X(b[0]), y: Y(b[3]), width: (b[2] - b[0]) * scale, height: (b[3] - b[1]) * scale });

  const changed = view === 'change' || view === 'wires' || view === 'disturbed';
  const rewired = view === 'wires' || view === 'disturbed';
  const lateSet = new Set(view === 'requirement' ? late : []);

  const quiet: number[][] = [];
  const touched: number[][] = [];
  const fresh: number[][] = [];
  for (const net of layout.nets) {
    if (rewired && net.before) fresh.push(...net.wires);
    else if (view === 'disturbed' && net.recapped) touched.push(...net.wires);
    else quiet.push(...(rewired ? net.wires : (net.before ?? net.wires)));
  }
  const line = (w: number[], i: number) => <line key={i} x1={X(w[1])} y1={Y(w[2])} x2={X(w[3])} y2={Y(w[4])} />;

  return (
    <svg viewBox={`0 0 ${SIZE + PAD * 2} ${SIZE + PAD * 2}`} className="h-auto w-full min-w-[520px] max-w-[680px]" role="img" aria-label={summary}>
      <rect x={PAD} y={PAD} width={SIZE} height={SIZE} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
      <g stroke={SURFACES.line} strokeWidth={0.75}>
        {layout.rows.map(([y0], i) => (
          <line key={i} x1={X(layout.core[0])} x2={X(layout.core[2])} y1={Y(y0)} y2={Y(y0)} />
        ))}
        <line x1={X(layout.core[0])} x2={X(layout.core[2])} y1={Y(layout.core[3])} y2={Y(layout.core[3])} />
      </g>

      <g stroke={SURFACES.fiducial} strokeWidth={0.75}>
        {layout.cells.map((c) => {
          const isSwapped = changed && c.to !== undefined;
          const isMoved = changed && !isSwapped && c.after !== undefined;
          const box = changed && c.after ? c.after : c.box;
          const fill = isSwapped
            ? CHANGE_SWATCHES.swapped
            : isMoved
              ? CHANGE_SWATCHES.moved
              : lateSet.has(c.name)
                ? CHANGE_SWATCHES.late
                : c.kind === 'tap'
                  ? SURFACES.sheet
                  : CHANGE_SWATCHES.cell;
          const strong = isSwapped || isMoved || lateSet.has(c.name);
          return <rect key={c.name} {...rect(box)} fill={fill} stroke={strong ? SURFACES.inkLine : undefined} strokeWidth={strong ? 1.75 : undefined} />;
        })}
      </g>

      <g stroke={CHANGE_SWATCHES.wire} strokeWidth={1.25} strokeOpacity={view === 'disturbed' ? 0.3 : rewired ? 0.45 : 0.7} strokeLinecap="square">
        {quiet.map(line)}
      </g>
      {touched.length > 0 && (
        <g stroke={CHANGE_SWATCHES.recapped} strokeWidth={2} strokeLinecap="square">
          {touched.map(line)}
        </g>
      )}
      {fresh.length > 0 && (
        <g stroke={CHANGE_SWATCHES.newWire} strokeWidth={2.75} strokeLinecap="square">
          {fresh.map(line)}
        </g>
      )}

      {changed &&
        layout.cells
          .filter((c) => c.after)
          .map((c) => <rect key={c.name} {...rect(c.box)} fill="none" stroke={SURFACES.inkLine} strokeWidth={1.5} strokeDasharray="4 3" />)}

      {changed &&
        layout.cells
          .filter((c) => c.to)
          .map((c) => {
            const box = c.after ?? c.box;
            return (
              <text
                key={c.name}
                x={X((box[0] + box[2]) / 2)}
                y={Y(box[3]) - 7}
                textAnchor="middle"
                fontFamily={TYPOGRAPHY.mono}
                fontSize={12.5}
                fontWeight={700}
                fill={INK.primary}
                {...halo}
              >
                {`${c.name} ${c.to}`}
              </text>
            );
          })}

      <text x={PAD + 10} y={PAD + SIZE - 10} fontFamily={TYPOGRAPHY.mono} fontSize={12} fontWeight={700} fill={INK.muted} {...halo}>
        {`${(dx1 - dx0).toFixed(0)} um across`}
      </text>
    </svg>
  );
}

export const ChangeCanvas = memo(ChangeCanvasImpl);
