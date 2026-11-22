import { ACCENTS, INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

const WIRE = SURFACES.inkLine;
const LIVE = ACCENTS.mintDeep;

const label = {
  fontFamily: TYPOGRAPHY.mono,
  fontSize: 12,
  fontWeight: 700,
  fill: INK.primary,
} as const;

export type GateKind = 'nand2' | 'nor2';

export function gateOutput(kind: GateKind, a: number, b: number): number {
  return kind === 'nand2' ? (a && b ? 0 : 1) : a || b ? 0 : 1;
}

function wire(live: boolean) {
  return { stroke: live ? LIVE : WIRE, strokeWidth: live ? 3.2 : 2 } as const;
}

/** One transistor: a channel bar, a gate plate, and a tag naming the input that drives it. */
function Fet({
  x,
  y,
  type,
  input,
  value,
}: {
  x: number;
  y: number;
  type: 'nmos' | 'pmos';
  input: string;
  value: number;
}) {
  const on = type === 'nmos' ? value === 1 : value === 0;
  const plateX = x - 22;
  const tagRight = x - 52;
  return (
    <g>
      <rect
        x={x - 9}
        y={y}
        width={18}
        height={60}
        rx={4}
        fill={on ? SILICON_MATERIALS.channel.front : SURFACES.sheet}
        stroke={WIRE}
        strokeWidth={2}
        strokeDasharray={on ? undefined : '5 4'}
      />
      <line x1={plateX} y1={y + 6} x2={plateX} y2={y + 54} stroke={WIRE} strokeWidth={4} strokeLinecap="round" />
      {type === 'pmos' ? (
        <>
          <circle cx={plateX - 9} cy={y + 30} r={5.5} fill={SURFACES.sheet} stroke={WIRE} strokeWidth={2} />
          <line x1={tagRight} y1={y + 30} x2={plateX - 14.5} y2={y + 30} stroke={WIRE} strokeWidth={2} />
        </>
      ) : (
        <line x1={tagRight} y1={y + 30} x2={plateX} y2={y + 30} stroke={WIRE} strokeWidth={2} />
      )}
      <rect
        x={tagRight - 58}
        y={y + 16}
        width={58}
        height={28}
        rx={8}
        fill={value ? ACCENTS.amber : SURFACES.draft}
        stroke={WIRE}
        strokeWidth={1.5}
      />
      <text x={tagRight - 29} y={y + 34.5} textAnchor="middle" {...label}>
        {`${input} = ${value}`}
      </text>
      <text x={x + 20} y={y + 26} {...label}>
        {type === 'pmos' ? 'PMOS' : 'NMOS'}
      </text>
      <text x={x + 20} y={y + 43} {...label} fontWeight={600} fill={on ? LIVE : INK.muted}>
        {on ? 'ON' : 'OFF'}
      </text>
    </g>
  );
}

function Ground({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={WIRE} strokeWidth={2} strokeLinecap="round">
      <line x1={x - 16} y1={y} x2={x + 16} y2={y} />
      <line x1={x - 10} y1={y + 6} x2={x + 10} y2={y + 6} />
      <line x1={x - 4} y1={y + 12} x2={x + 4} y2={y + 12} />
    </g>
  );
}

function OutputPill({ x, y, value, voltage }: { x: number; y: number; value: number; voltage: number }) {
  return (
    <g>
      <rect x={x - 62} y={y - 14} width={124} height={28} rx={8} fill={value ? ACCENTS.mint : SURFACES.draft} stroke={WIRE} strokeWidth={1.5} />
      <text x={x} y={y + 4.5} textAnchor="middle" {...label}>
        {`Y = ${value}  ${voltage.toFixed(2)} V`}
      </text>
    </g>
  );
}

/**
 * Transistor-level schematic of a two-input CMOS gate. Which transistors conduct
 * follows from the inputs; the output voltage shown is the simulated one.
 */
export function GateSchematic({
  kind,
  a,
  b,
  outV,
  vddV,
}: {
  kind: GateKind;
  a: number;
  b: number;
  outV: number;
  vddV: number;
}) {
  const y = gateOutput(kind, a, b);
  const name = kind === 'nand2' ? 'NAND' : 'NOR';
  const aria = `${name} gate schematic: A is ${a}, B is ${b}, output Y is ${y} at ${outV.toFixed(2)} volts`;

  if (kind === 'nand2') {
    const upA = a === 0;
    const upB = b === 0;
    const up = upA || upB;
    const down = a === 1 && b === 1;
    return (
      <svg viewBox="0 0 560 420" role="img" aria-label={aria} className="block h-auto w-full">
        <line x1={110} y1={44} x2={410} y2={44} stroke={WIRE} strokeWidth={2.6} strokeLinecap="round" />
        <text x={260} y={28} textAnchor="middle" {...label}>
          {`SUPPLY ${vddV.toFixed(1)} V`}
        </text>

        {/* Pull-up: two PMOS in parallel */}
        <line x1={150} y1={44} x2={150} y2={80} {...wire(upA)} />
        <line x1={150} y1={140} x2={150} y2={176} {...wire(upA)} />
        <line x1={370} y1={44} x2={370} y2={80} {...wire(upB)} />
        <line x1={370} y1={140} x2={370} y2={176} {...wire(upB)} />
        <line x1={150} y1={176} x2={260} y2={176} {...wire(upA)} />
        <line x1={260} y1={176} x2={370} y2={176} {...wire(upA || down)} />
        <Fet x={150} y={80} type="pmos" input="A" value={a} />
        <Fet x={370} y={80} type="pmos" input="B" value={b} />

        {/* Pull-down: two NMOS in series */}
        <line x1={260} y1={176} x2={260} y2={214} {...wire(down)} />
        <line x1={260} y1={274} x2={260} y2={296} {...wire(down)} />
        <line x1={260} y1={356} x2={260} y2={388} {...wire(down)} />
        <Fet x={260} y={214} type="nmos" input="A" value={a} />
        <Fet x={260} y={296} type="nmos" input="B" value={b} />
        <Ground x={260} y={388} />

        {/* Output */}
        <line x1={370} y1={176} x2={424} y2={176} {...wire(up || down)} />
        <circle cx={260} cy={176} r={5} fill={WIRE} />
        <circle cx={370} cy={176} r={5} fill={WIRE} />
        <OutputPill x={486} y={176} value={y} voltage={outV} />
        <text x={486} y={212} textAnchor="middle" {...label} fontWeight={600} fill={INK.muted}>
          {y ? 'pulled up' : 'pulled down'}
        </text>
      </svg>
    );
  }

  const downA = a === 1;
  const downB = b === 1;
  const down = downA || downB;
  const up = a === 0 && b === 0;
  return (
    <svg viewBox="0 0 560 420" role="img" aria-label={aria} className="block h-auto w-full">
      <line x1={200} y1={36} x2={320} y2={36} stroke={WIRE} strokeWidth={2.6} strokeLinecap="round" />
      <text x={260} y={22} textAnchor="middle" {...label}>
        {`SUPPLY ${vddV.toFixed(1)} V`}
      </text>

      {/* Pull-up: two PMOS in series */}
      <line x1={260} y1={36} x2={260} y2={56} {...wire(up)} />
      <line x1={260} y1={116} x2={260} y2={138} {...wire(up)} />
      <line x1={260} y1={198} x2={260} y2={232} {...wire(up)} />
      <Fet x={260} y={56} type="pmos" input="A" value={a} />
      <Fet x={260} y={138} type="pmos" input="B" value={b} />

      {/* Pull-down: two NMOS in parallel */}
      <line x1={150} y1={232} x2={260} y2={232} {...wire(downA)} />
      <line x1={260} y1={232} x2={370} y2={232} {...wire(up || downA)} />
      <line x1={150} y1={232} x2={150} y2={262} {...wire(downA)} />
      <line x1={150} y1={322} x2={150} y2={356} {...wire(downA)} />
      <line x1={370} y1={232} x2={370} y2={262} {...wire(downB)} />
      <line x1={370} y1={322} x2={370} y2={356} {...wire(downB)} />
      <line x1={150} y1={356} x2={370} y2={356} {...wire(down)} />
      <line x1={260} y1={356} x2={260} y2={384} {...wire(down)} />
      <Fet x={150} y={262} type="nmos" input="A" value={a} />
      <Fet x={370} y={262} type="nmos" input="B" value={b} />
      <Ground x={260} y={384} />

      {/* Output */}
      <line x1={370} y1={232} x2={424} y2={232} {...wire(up || down)} />
      <circle cx={260} cy={232} r={5} fill={WIRE} />
      <circle cx={370} cy={232} r={5} fill={WIRE} />
      <OutputPill x={486} y={232} value={y} voltage={outV} />
      <text x={486} y={268} textAnchor="middle" {...label} fontWeight={600} fill={INK.muted}>
        {y ? 'pulled up' : 'pulled down'}
      </text>
    </svg>
  );
}
