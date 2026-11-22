import { memo, useMemo } from 'react';
import type { BlockView } from '../../types/chip';
import { INK, SURFACES, TYPOGRAPHY } from '../../design-system';

export type BlockViewId = 'inside' | 'abstract' | 'timing';

export const BLOCK_SWATCHES = {
  cell: SURFACES.grid2d,
  input: INK.primary,
  output: SURFACES.fiducial,
  power: SURFACES.line,
} as const;

const SIZE = 560;
const PAD = 44;
const halo = { stroke: SURFACES.sheet, strokeWidth: 4, paintOrder: 'stroke' } as const;
const LABEL = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.muted } as const;
const NOTE = { fontFamily: TYPOGRAPHY.sans, fontSize: 13, fontWeight: 600, fill: INK.primary } as const;

function sideCounts(block: BlockView, side: string): string {
  const pins = block.pins.filter((p) => p.side === side);
  const inputs = pins.filter((p) => p.dir === 'in').length;
  const outputs = pins.length - inputs;
  const parts = [inputs > 0 ? `${inputs} in` : '', outputs > 0 ? `${outputs} out` : ''].filter(Boolean);
  return pins.length === 1 ? pins[0].name : `${parts.join(', ')} on ${pins[0]?.layer ?? ''}`;
}

/** One finished block: every cell, or only what the level above is given. */
function BlockCanvasImpl({ block, view, summary }: { block: BlockView; view: BlockViewId; summary: string }) {
  const [w, h] = block.sizeUm;
  const scale = SIZE / Math.max(w, h);
  const X = (um: number) => PAD + um * scale;
  const Y = (um: number) => PAD + (h - um) * scale;

  const cells = useMemo(() => {
    const parts: string[] = [];
    const rowPx = block.rowHeightUm * scale;
    for (let i = 0; i < block.cells.length; i += 3) {
      const x = PAD + (block.cells[i] / 100) * scale;
      const y = PAD + (h - block.cells[i + 1] / 100) * scale - rowPx;
      const width = (block.cells[i + 2] / 100) * scale;
      parts.push(`M${x.toFixed(1)} ${y.toFixed(1)}h${width.toFixed(1)}v${rowPx.toFixed(1)}h${(-width).toFixed(1)}z`);
    }
    return parts.join('');
  }, [block, scale, h]);

  const sides = ['left', 'right', 'top', 'bottom'].filter((s) => block.pins.some((p) => p.side === s));
  const right = PAD + SIZE;
  const bottom = PAD + SIZE;
  const mid = PAD + SIZE / 2;
  // The flip-flop symbol of the timing view.
  const ff = { x: mid - 44, y: mid + 30, w: 88, h: 96 };

  return (
    <svg viewBox={`0 0 ${SIZE + PAD * 2} ${SIZE + PAD * 2}`} className="h-auto w-full min-w-[520px] max-w-[660px]" role="img" aria-label={summary}>
      <defs>
        <marker id="block-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill={INK.primary} />
        </marker>
      </defs>
      <rect x={PAD} y={PAD} width={SIZE} height={SIZE} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={view === 'inside' ? 1.5 : 2.5} />

      {view === 'inside' && <path d={cells} fill={BLOCK_SWATCHES.cell} stroke={SURFACES.fiducial} strokeWidth={0.4} />}

      {view === 'abstract' && (
        <g>
          {block.power.flatMap((net) =>
            net.straps.map((s, i) => (
              <rect key={`${net.name}-${i}`} x={X(s[0])} y={Y(s[3])} width={(s[2] - s[0]) * scale} height={Math.max(2, (s[3] - s[1]) * scale)} fill={BLOCK_SWATCHES.power} />
            )),
          )}
          <text x={mid} y={mid - 8} textAnchor="middle" {...NOTE} fontSize={15} {...halo}>
            Nothing may be routed here
          </text>
          <text x={mid} y={mid + 14} textAnchor="middle" {...LABEL} {...halo}>
            {`${block.blockedLayers.length} layers blocked, ${block.blockedLayers[0]} to ${block.blockedLayers[block.blockedLayers.length - 1]}`}
          </text>
        </g>
      )}

      {view === 'timing' && (
        <g fill="none" stroke={INK.primary} strokeWidth={1.75}>
          <rect x={ff.x} y={ff.y} width={ff.w} height={ff.h} fill={SURFACES.draft} />
          <path d={`M${ff.x} ${ff.y + ff.h - 30}l14 9l-14 9`} />
          {/* input pin to flip-flop */}
          <path d={`M${mid - 110} ${PAD + 6}V${ff.y + 24}H${ff.x - 3}`} markerEnd="url(#block-arrow)" />
          {/* flip-flop to output pin */}
          <path d={`M${ff.x + ff.w} ${ff.y + 24}H${right - 9}`} markerEnd="url(#block-arrow)" />
          {/* input pin straight to output pin */}
          <path d={`M${mid + 60} ${PAD + 6}V${PAD + 120}H${right - 9}`} markerEnd="url(#block-arrow)" />
          {/* clock pin to flip-flop */}
          <path d={`M${PAD + 6} ${Y(block.pins.find((p) => p.side === 'left')?.box[1] ?? h)}H${PAD + 60}V${ff.y + ff.h - 21}H${ff.x - 3}`} strokeDasharray="6 4" markerEnd="url(#block-arrow)" />
          <g stroke="none">
            <text x={ff.x + ff.w / 2} y={ff.y + 50} textAnchor="middle" {...LABEL} fill={INK.primary}>
              flip-flops
            </text>
            <text x={mid - 100} y={PAD + 200} {...NOTE} {...halo}>
              {`${block.model.arcs.setup} inputs: needed`}
            </text>
            <text x={mid - 100} y={PAD + 218} {...NOTE} {...halo}>
              before the clock edge
            </text>
            <text x={right - 16} y={ff.y + 46} textAnchor="end" {...NOTE} {...halo}>
              {`${block.model.arcs.clockToOut} outputs: ready`}
            </text>
            <text x={right - 16} y={ff.y + 64} textAnchor="end" {...NOTE} {...halo}>
              after the clock edge
            </text>
            <text x={right - 16} y={PAD + 110} textAnchor="end" {...NOTE} {...halo}>
              {`${block.model.arcs.through.toLocaleString('en-US')} paths straight through`}
            </text>
            <text x={PAD + 70} y={ff.y + ff.h + 4} {...NOTE} {...halo}>
              clock pin to
            </text>
            <text x={PAD + 70} y={ff.y + ff.h + 22} {...NOTE} {...halo}>
              {`flip-flops: ${block.model.insertionNs.toFixed(2)} ns`}
            </text>
          </g>
        </g>
      )}

      <g>
        {block.pins.map((p) => {
          const cx = X((p.box[0] + p.box[2]) / 2);
          const cy = Y((p.box[1] + p.box[3]) / 2);
          const across = p.side === 'left' || p.side === 'right';
          const fill = p.dir === 'in' ? BLOCK_SWATCHES.input : BLOCK_SWATCHES.output;
          const edgeX = p.side === 'left' ? PAD : right;
          const edgeY = p.side === 'top' ? PAD : bottom;
          return across ? (
            <rect key={p.name} x={edgeX - 6} y={cy - 1} width={12} height={2} fill={fill} />
          ) : (
            <rect key={p.name} x={cx - 1} y={edgeY - 6} width={2} height={12} fill={fill} />
          );
        })}
      </g>

      {view !== 'inside' &&
        sides.map((side) => {
          const text = sideCounts(block, side);
          if (side === 'top') return <text key={side} x={mid} y={PAD - 16} textAnchor="middle" {...LABEL}>{text}</text>;
          if (side === 'bottom') return <text key={side} x={mid} y={bottom + 26} textAnchor="middle" {...LABEL}>{text}</text>;
          const x = side === 'left' ? PAD - 16 : right + 22;
          const pins = block.pins.filter((p) => p.side === side);
          const y = pins.length === 1 ? Y(pins[0].box[1]) : mid;
          return (
            <text key={side} x={x} y={y} textAnchor="middle" transform={`rotate(-90 ${x} ${y})`} {...LABEL}>
              {text}
            </text>
          );
        })}

      {view === 'inside' && (
        <text x={PAD + 10} y={bottom + 22} {...LABEL}>
          {`${w.toFixed(0)} um across`}
        </text>
      )}
    </svg>
  );
}

export const BlockCanvas = memo(BlockCanvasImpl);
