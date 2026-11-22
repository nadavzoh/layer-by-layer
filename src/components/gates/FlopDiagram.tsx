import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

const WIRE = SURFACES.inkLine;

const label = {
  fontFamily: TYPOGRAPHY.mono,
  fontSize: 12,
  fontWeight: 700,
  fill: INK.primary,
} as const;

function ValuePill({ x, y, name, value, tone }: { x: number; y: number; name: string; value: number; tone: 'in' | 'out' | 'node' }) {
  const on = tone === 'in' ? ACCENTS.amber : tone === 'out' ? ACCENTS.mint : ACCENTS.sky;
  return (
    <g>
      <rect x={x - 38} y={y - 14} width={76} height={28} rx={8} fill={value ? on : SURFACES.draft} stroke={WIRE} strokeWidth={1.5} />
      <text x={x} y={y + 4.5} textAnchor="middle" {...label}>
        {`${name} = ${value}`}
      </text>
    </g>
  );
}

function Latch({ x, y, name, open, stored, follows }: { x: number; y: number; name: string; open: boolean; stored: number; follows: string }) {
  const w = 150;
  const h = 92;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={open ? ACCENTS.mintTint : SURFACES.sheet} stroke={WIRE} strokeWidth={open ? 1.8 : 2.6} />
      <text x={x + w / 2} y={y + 24} textAnchor="middle" {...label}>
        {name}
      </text>
      <text x={x + w / 2} y={y + 50} textAnchor="middle" {...label} fontSize={14} fill={open ? ACCENTS.mintDeep : INK.primary}>
        {open ? 'OPEN' : 'CLOSED'}
      </text>
      <text x={x + w / 2} y={y + 70} textAnchor="middle" {...label} fontWeight={600} fill={INK.muted}>
        {open ? `follows ${follows}` : `holds ${stored}`}
      </text>
    </g>
  );
}

/**
 * A flip-flop as two latches in a row. Which latch is open follows the clock level;
 * the node values are read from the simulated waveform at the cursor.
 */
export function FlopDiagram({ clk, d, master, q }: { clk: number; d: number; master: number; q: number }) {
  const masterOpen = clk === 0;
  const live = (on: boolean) => ({ stroke: on ? ACCENTS.mintDeep : WIRE, strokeWidth: on ? 3.2 : 2 }) as const;
  return (
    <svg
      viewBox="0 0 640 262"
      role="img"
      aria-label={`Flip-flop as two latches. The clock is ${clk ? 'high' : 'low'}, so the master latch is ${
        masterOpen ? 'open and follows D' : 'closed and holding'
      }, and the slave latch is ${masterOpen ? 'closed and holding' : 'open and follows the master'}. D is ${d}, the master holds ${master}, Q is ${q}.`}
      className="block h-auto w-full"
    >
      {/* Data path */}
      <line x1={86} y1={76} x2={118} y2={76} {...live(masterOpen)} />
      <line x1={268} y1={76} x2={284} y2={76} {...live(masterOpen)} />
      <line x1={360} y1={76} x2={376} y2={76} {...live(!masterOpen)} />
      <line x1={526} y1={76} x2={554} y2={76} {...live(!masterOpen)} />
      <ValuePill x={48} y={76} name="D" value={d} tone="in" />
      <Latch x={118} y={30} name="MASTER LATCH" open={masterOpen} stored={master} follows="D" />
      <ValuePill x={322} y={76} name="M" value={master} tone="node" />
      <Latch x={376} y={30} name="SLAVE LATCH" open={!masterOpen} stored={q} follows="M" />
      <ValuePill x={592} y={76} name="Q" value={q} tone="out" />

      {/* Clock */}
      <line x1={86} y1={206} x2={451} y2={206} stroke={WIRE} strokeWidth={2} />
      <line x1={193} y1={206} x2={193} y2={122} stroke={WIRE} strokeWidth={2} />
      <line x1={451} y1={206} x2={451} y2={122} stroke={WIRE} strokeWidth={2} />
      <circle cx={193} cy={206} r={4.5} fill={WIRE} />
      {/* The master is clocked through an inversion: it opens on the opposite phase */}
      <circle cx={193} cy={128} r={5.5} fill={SURFACES.sheet} stroke={WIRE} strokeWidth={2} />
      <ValuePill x={48} y={206} name="CLK" value={clk} tone="in" />
      <text x={205} y={166} {...label} fontWeight={600} fill={INK.muted}>
        open while the
      </text>
      <text x={205} y={182} {...label} fontWeight={600} fill={INK.muted}>
        clock is low
      </text>
      <text x={463} y={166} {...label} fontWeight={600} fill={INK.muted}>
        open while the
      </text>
      <text x={463} y={182} {...label} fontWeight={600} fill={INK.muted}>
        clock is high
      </text>
      <text x={320} y={246} textAnchor="middle" {...label} fontWeight={600} fill={INK.muted}>
        {masterOpen
          ? 'Clock low: the master lets D in, the slave keeps Q steady.'
          : 'Clock high: the master is shut, the slave passes its value to Q.'}
      </text>
    </svg>
  );
}
