import { ACCENTS, INK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../../design-system';

const WIRE = SURFACES.inkLine;
const LIVE = ACCENTS.mintDeep;

const label = {
  fontFamily: TYPOGRAPHY.mono,
  fontSize: 12,
  fontWeight: 700,
  fill: INK.primary,
} as const;

function Pill({ x, y, w, text, fill }: { x: number; y: number; w: number; text: string; fill: string }) {
  return (
    <g>
      <rect x={x - w / 2} y={y - 14} width={w} height={28} rx={8} fill={fill} stroke={WIRE} strokeWidth={1.5} />
      <text x={x} y={y + 4.5} textAnchor="middle" {...label}>
        {text}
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

/** A voltage-controlled switch pulling an output low through a load: the idea behind every gate. */
export function SwitchCircuit({ inputHigh, vddV }: { inputHigh: boolean; vddV: number }) {
  const outHigh = !inputHigh;
  const pathColor = inputHigh ? LIVE : WIRE;
  const pathWidth = inputHigh ? 3.4 : 2;
  return (
    <svg
      viewBox="0 0 560 330"
      role="img"
      aria-label={`Switch circuit: input is ${inputHigh ? 'high' : 'low'}, so the switch is ${
        inputHigh ? 'closed' : 'open'
      } and the output is ${outHigh ? 'high' : 'low'}`}
      className="block h-auto w-full"
    >
      {/* Supply rail */}
      <line x1={190} y1={40} x2={370} y2={40} stroke={WIRE} strokeWidth={2.6} strokeLinecap="round" />
      <text x={280} y={26} textAnchor="middle" {...label}>
        {`SUPPLY ${vddV.toFixed(1)} V`}
      </text>

      {/* Load resistor */}
      <line x1={280} y1={40} x2={280} y2={66} stroke={pathColor} strokeWidth={pathWidth} />
      <rect x={267} y={66} width={26} height={56} rx={4} fill={SURFACES.sheet} stroke={WIRE} strokeWidth={2} />
      <text x={304} y={98} {...label} fontWeight={600} fill={INK.muted}>
        load
      </text>
      <line x1={280} y1={122} x2={280} y2={190} stroke={pathColor} strokeWidth={pathWidth} />

      {/* Output node */}
      <line x1={280} y1={150} x2={398} y2={150} stroke={WIRE} strokeWidth={2} />
      <circle cx={280} cy={150} r={5} fill={WIRE} />
      <Pill x={452} y={150} w={132} text={`OUTPUT ${outHigh ? vddV.toFixed(1) : '0.0'} V`} fill={outHigh ? ACCENTS.mint : SURFACES.draft} />
      <text x={452} y={186} textAnchor="middle" {...label} fontWeight={600} fill={INK.muted}>
        {outHigh ? 'logic 1' : 'logic 0'}
      </text>

      {/* The switch */}
      <circle cx={280} cy={194} r={4.5} fill={SURFACES.sheet} stroke={WIRE} strokeWidth={2} />
      <circle cx={280} cy={250} r={4.5} fill={SURFACES.sheet} stroke={WIRE} strokeWidth={2} />
      <line
        x1={280}
        y1={250}
        x2={inputHigh ? 280 : 250}
        y2={inputHigh ? 194 : 202}
        stroke={inputHigh ? LIVE : WIRE}
        strokeWidth={inputHigh ? 4 : 3}
        strokeLinecap="round"
        style={{ transition: 'all 0.18s ease-out' }}
      />
      <line x1={280} y1={254} x2={280} y2={288} stroke={pathColor} strokeWidth={pathWidth} />
      <Ground x={280} y={288} />
      <text x={304} y={300} {...label} fontWeight={600} fill={INK.muted}>
        ground 0 V
      </text>

      {/* Control input */}
      <Pill x={92} y={222} w={124} text={`INPUT ${inputHigh ? vddV.toFixed(1) : '0.0'} V`} fill={inputHigh ? ACCENTS.amber : SURFACES.draft} />
      <text x={92} y={258} textAnchor="middle" {...label} fontWeight={600} fill={INK.muted}>
        {inputHigh ? 'logic 1' : 'logic 0'}
      </text>
      <line x1={154} y1={222} x2={226} y2={222} stroke={WIRE} strokeWidth={2} />
      <line x1={226} y1={198} x2={226} y2={246} stroke={inputHigh ? ACCENTS.amberDeep : WIRE} strokeWidth={4} strokeLinecap="round" />
      <line x1={232} y1={222} x2={262} y2={222} stroke={INK.muted} strokeWidth={1.4} strokeDasharray="3 4" />

      {inputHigh && (
        <text x={258} y={176} textAnchor="end" {...label} fill={LIVE}>
          current flows
        </text>
      )}
    </svg>
  );
}

type Conduction = 'on' | 'partial' | 'off';

function ChannelBar({ x, y, state }: { x: number; y: number; state: Conduction }) {
  const fill =
    state === 'on' ? SILICON_MATERIALS.channel.front : state === 'partial' ? ACCENTS.amber : SURFACES.sheet;
  return (
    <rect
      x={x - 9}
      y={y}
      width={18}
      height={60}
      rx={4}
      fill={fill}
      stroke={WIRE}
      strokeWidth={2}
      strokeDasharray={state === 'off' ? '5 4' : undefined}
    />
  );
}

const STATE_TEXT: Record<Conduction, string> = { on: 'ON', partial: 'PARTLY ON', off: 'OFF' };

/** CMOS inverter schematic whose transistor states follow the simulated transfer curve. */
export function InverterSchematic({
  vin,
  vout,
  vddV,
  pmos,
  nmos,
}: {
  vin: number;
  vout: number;
  vddV: number;
  pmos: Conduction;
  nmos: Conduction;
}) {
  const outHigh = vout > vddV / 2;
  return (
    <svg
      viewBox="0 0 440 350"
      role="img"
      aria-label={`CMOS inverter: input ${vin.toFixed(2)} volts, output ${vout.toFixed(2)} volts, PMOS ${STATE_TEXT[pmos]}, NMOS ${STATE_TEXT[nmos]}`}
      className="block h-auto w-full"
    >
      {/* Supply */}
      <line x1={150} y1={36} x2={270} y2={36} stroke={WIRE} strokeWidth={2.6} strokeLinecap="round" />
      <text x={210} y={22} textAnchor="middle" {...label}>
        {`SUPPLY ${vddV.toFixed(1)} V`}
      </text>

      {/* PMOS (top) */}
      <line x1={210} y1={36} x2={210} y2={72} stroke={pmos === 'off' ? WIRE : LIVE} strokeWidth={pmos === 'off' ? 2 : 3.2} />
      <ChannelBar x={210} y={72} state={pmos} />
      <line x1={210} y1={132} x2={210} y2={176} stroke={pmos === 'off' ? WIRE : LIVE} strokeWidth={pmos === 'off' ? 2 : 3.2} />
      <line x1={188} y1={78} x2={188} y2={126} stroke={WIRE} strokeWidth={4} strokeLinecap="round" />
      <circle cx={179} cy={102} r={5.5} fill={SURFACES.sheet} stroke={WIRE} strokeWidth={2} />
      <line x1={126} y1={102} x2={173.5} y2={102} stroke={WIRE} strokeWidth={2} />
      <text x={232} y={98} {...label}>
        PMOS
      </text>
      <text x={232} y={115} {...label} fontWeight={600} fill={INK.muted}>
        {STATE_TEXT[pmos]}
      </text>

      {/* NMOS (bottom) */}
      <line x1={210} y1={176} x2={210} y2={218} stroke={nmos === 'off' ? WIRE : LIVE} strokeWidth={nmos === 'off' ? 2 : 3.2} />
      <ChannelBar x={210} y={218} state={nmos} />
      <line x1={210} y1={278} x2={210} y2={310} stroke={nmos === 'off' ? WIRE : LIVE} strokeWidth={nmos === 'off' ? 2 : 3.2} />
      <line x1={188} y1={224} x2={188} y2={272} stroke={WIRE} strokeWidth={4} strokeLinecap="round" />
      <line x1={126} y1={248} x2={188} y2={248} stroke={WIRE} strokeWidth={2} />
      <text x={232} y={244} {...label}>
        NMOS
      </text>
      <text x={232} y={261} {...label} fontWeight={600} fill={INK.muted}>
        {STATE_TEXT[nmos]}
      </text>
      <Ground x={210} y={310} />

      {/* Input */}
      <line x1={126} y1={102} x2={126} y2={248} stroke={WIRE} strokeWidth={2} />
      <line x1={110} y1={176} x2={126} y2={176} stroke={WIRE} strokeWidth={2} />
      <circle cx={126} cy={176} r={4.5} fill={WIRE} />
      <Pill x={58} y={176} w={104} text={`IN ${vin.toFixed(2)} V`} fill={vin > vddV / 2 ? ACCENTS.amber : SURFACES.draft} />

      {/* Output */}
      <line x1={210} y1={176} x2={312} y2={176} stroke={WIRE} strokeWidth={2} />
      <circle cx={210} cy={176} r={5} fill={WIRE} />
      <Pill x={368} y={176} w={112} text={`OUT ${vout.toFixed(2)} V`} fill={outHigh ? ACCENTS.mint : SURFACES.draft} />
    </svg>
  );
}

export type { Conduction };
