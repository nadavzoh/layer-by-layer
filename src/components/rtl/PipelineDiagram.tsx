import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

const WIRE = SURFACES.inkLine;

const mono = {
  fontFamily: TYPOGRAPHY.mono,
  fontSize: 12,
  fontWeight: 700,
  fill: INK.primary,
} as const;

export interface PipelineState {
  validR: number;
  opR: number;
  aR: number;
  bR: number;
  validOut: number;
  carryOut: number;
  result: number;
}

export interface PipelineInputs {
  validIn: number;
  op: number;
  a: number;
  b: number;
}

export const PIPELINE_RESET: PipelineState = { validR: 0, opR: 0, aR: 0, bR: 0, validOut: 0, carryOut: 0, result: 0 };

/** An input or output pin of the block, with the value on it. */
function Pin({ x, y, name, value, tone }: { x: number; y: number; name: string; value: number; tone: 'in' | 'out' }) {
  const lit = tone === 'in' ? ACCENTS.amber : ACCENTS.mint;
  return (
    <g>
      <rect x={x} y={y - 15} width={108} height={30} rx={8} fill={value ? lit : SURFACES.draft} stroke={WIRE} strokeWidth={1.5} />
      <text x={x + 54} y={y + 4.5} textAnchor="middle" {...mono}>
        {`${name} = ${value}`}
      </text>
    </g>
  );
}

/** A register: the stored value, and a clock triangle on the edge where the clock enters. */
function Register({ x, y, name, value, bits, changed, pulse }: { x: number; y: number; name: string; value: number; bits: number; changed: boolean; pulse: boolean }) {
  const w = 118;
  const h = 56;
  return (
    <g>
      <rect
        x={x}
        y={y - h / 2}
        width={w}
        height={h}
        rx={8}
        fill={changed ? ACCENTS.mint : SURFACES.sheet}
        stroke={pulse ? ACCENTS.mintDeep : WIRE}
        strokeWidth={pulse ? 3.2 : 2}
      />
      <text x={x + 10} y={y - 9} {...mono} fontSize={11.5} fontWeight={600} fill={INK.muted}>
        {bits > 1 ? `${name} [${bits} bits]` : name}
      </text>
      <text x={x + 10} y={y + 15} {...mono} fontSize={17}>
        {value}
      </text>
      <path
        d={`M ${x + w / 2 - 8} ${y + h / 2} l 8 -10 l 8 10`}
        fill="none"
        stroke={pulse ? ACCENTS.mintDeep : WIRE}
        strokeWidth={pulse ? 2.6 : 1.8}
        strokeLinejoin="round"
      />
    </g>
  );
}

function LogicRow({ y, name, value }: { y: number; name: string; value: string }) {
  return (
    <g>
      <text x={416} y={y} {...mono} fontWeight={600} fill={INK.muted}>
        {name}
      </text>
      <text x={646} y={y} textAnchor="end" {...mono} fontSize={14}>
        {value}
      </text>
    </g>
  );
}

/**
 * micro_pipe drawn the way its RTL is written: input pins, a first rank of
 * registers, the logic between, a second rank of registers, output pins, and
 * one clock wire reaching every register.
 */
export function PipelineDiagram({
  inputs,
  state,
  logic,
  changed,
  pulse,
}: {
  inputs: PipelineInputs;
  state: PipelineState;
  /** [sum_ext, mix_val, next_res, next_cry] for the present stage-1 values */
  logic: readonly [number, number, number, number];
  changed: ReadonlySet<keyof PipelineState>;
  pulse: boolean;
}) {
  const [sumExt, mixVal, nextRes, nextCry] = logic;
  const clock = { stroke: pulse ? ACCENTS.mintDeep : WIRE, strokeWidth: pulse ? 3.2 : 2 } as const;
  const rowY = { valid: 62, op: 148, a: 226, b: 304 };
  const outY = { valid: 62, carry: 196, result: 280 };
  const s1x = 208;
  const s2x = 742;

  return (
    <svg
      viewBox="0 0 1000 430"
      className="h-auto w-full min-w-[760px]"
      role="img"
      aria-label={`Two ranks of registers with logic between them. Stage one holds a ${state.aR}, b ${state.bR}, op ${state.opR}. The logic is offering result ${nextRes} and carry ${nextCry} to stage two, which holds result ${state.result} and carry ${state.carryOut}.`}
    >
      {/* Clock: one wire to every register */}
      <path d={`M 70 398 H ${s2x + 59}`} fill="none" {...clock} />
      <path d={`M ${s1x + 59} 398 V ${rowY.valid + 28}`} fill="none" {...clock} />
      <path d={`M ${s2x + 59} 398 V ${outY.valid + 28}`} fill="none" {...clock} />
      <rect x={20} y={383} width={62} height={30} rx={8} fill={pulse ? ACCENTS.mint : SURFACES.draft} stroke={WIRE} strokeWidth={1.5} />
      <text x={51} y={402.5} textAnchor="middle" {...mono}>
        clk
      </text>

      {/* Input pins into stage 1 */}
      {(
        [
          ['valid_in', inputs.validIn, rowY.valid],
          ['op', inputs.op, rowY.op],
          ['a', inputs.a, rowY.a],
          ['b', inputs.b, rowY.b],
        ] as const
      ).map(([name, value, y]) => (
        <g key={name}>
          <line x1={128} y1={y} x2={s1x} y2={y} stroke={WIRE} strokeWidth={2} />
          <Pin x={20} y={y} name={name} value={value} tone="in" />
        </g>
      ))}

      {/* Stage 1 outputs: valid skips the logic, the rest feed it */}
      <path d={`M ${s1x + 118} ${rowY.valid} H ${s2x}`} fill="none" stroke={WIRE} strokeWidth={2} />
      {[rowY.op, rowY.a, rowY.b].map((y) => (
        <line key={y} x1={s1x + 118} y1={y} x2={400} y2={y} stroke={WIRE} strokeWidth={2} />
      ))}

      {/* The logic between the two ranks */}
      <rect x={400} y={112} width={262} height={232} rx={14} fill={SURFACES.draft} stroke={WIRE} strokeWidth={2} strokeDasharray="7 5" />
      <text x={416} y={138} {...mono} fontSize={13}>
        Logic between the registers
      </text>
      <LogicRow y={176} name="sum_ext = a_r + b_r + op_r" value={String(sumExt)} />
      <LogicRow y={212} name="mix_val" value={String(mixVal)} />
      <line x1={416} y1={232} x2={646} y2={232} stroke={SURFACES.line} strokeWidth={1.5} />
      <LogicRow y={262} name="next_cry, waiting" value={String(nextCry)} />
      <LogicRow y={298} name="next_res, waiting" value={String(nextRes)} />
      <text x={416} y={328} {...mono} fontSize={11.5} fontWeight={600} fill={INK.muted}>
        recomputed whenever stage 1 changes
      </text>

      {/* Logic into stage 2 */}
      <path d={`M 662 258 H 700 V ${outY.carry} H ${s2x}`} fill="none" stroke={WIRE} strokeWidth={2} />
      <path d={`M 662 294 H 700 V ${outY.result} H ${s2x}`} fill="none" stroke={WIRE} strokeWidth={2} />

      {/* Stage 2 to output pins */}
      {[outY.valid, outY.carry, outY.result].map((y) => (
        <line key={y} x1={s2x + 118} y1={y} x2={880} y2={y} stroke={WIRE} strokeWidth={2} />
      ))}

      {/* Registers, drawn last so the clock wire passes behind them */}
      <Register x={s1x} y={rowY.valid} name="valid_r" bits={1} value={state.validR} changed={changed.has('validR')} pulse={pulse} />
      <Register x={s1x} y={rowY.op} name="op_r" bits={1} value={state.opR} changed={changed.has('opR')} pulse={pulse} />
      <Register x={s1x} y={rowY.a} name="a_r" bits={4} value={state.aR} changed={changed.has('aR')} pulse={pulse} />
      <Register x={s1x} y={rowY.b} name="b_r" bits={4} value={state.bR} changed={changed.has('bR')} pulse={pulse} />
      <Register x={s2x} y={outY.valid} name="valid_out" bits={1} value={state.validOut} changed={changed.has('validOut')} pulse={pulse} />
      <Register x={s2x} y={outY.carry} name="carry_out" bits={1} value={state.carryOut} changed={changed.has('carryOut')} pulse={pulse} />
      <Register x={s2x} y={outY.result} name="result" bits={4} value={state.result} changed={changed.has('result')} pulse={pulse} />

      <Pin x={880} y={outY.valid} name="valid_out" value={state.validOut} tone="out" />
      <Pin x={880} y={outY.carry} name="carry_out" value={state.carryOut} tone="out" />
      <Pin x={880} y={outY.result} name="result" value={state.result} tone="out" />

      <text x={s1x + 59} y={20} textAnchor="middle" {...mono} fill={INK.muted}>
        STAGE 1 REGISTERS
      </text>
      <text x={s2x + 59} y={20} textAnchor="middle" {...mono} fill={INK.muted}>
        STAGE 2 REGISTERS
      </text>
    </svg>
  );
}
