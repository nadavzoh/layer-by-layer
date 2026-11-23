import { memo } from 'react';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';

/*
 * A circuit small enough to test by hand: three AND gates and an OR gate that
 * answer 1 when at least two of three inputs are 1. One wire can be held at 0
 * or at 1, the way a manufacturing defect would hold it.
 */

export type FaultSite = 'pin' | 'gate' | 'out';

export const FAULT_SITES: { id: FaultSite; label: string; name: string }[] = [
  { id: 'pin', label: 'Input A of the top gate', name: 'the wire that brings A to the top AND gate' },
  { id: 'gate', label: 'Output of the top gate', name: 'the output of the top AND gate' },
  { id: 'out', label: 'Output Y', name: 'the output of the circuit' },
];

export interface Fault {
  site: FaultSite;
  stuck: 0 | 1;
}

export interface CircuitValues {
  a: number;
  b: number;
  c: number;
  /** A as the top AND gate sees it */
  pin: number;
  /** Outputs of the three AND gates, top to bottom */
  gate: number;
  mid: number;
  low: number;
  y: number;
}

export function simulate(a: number, b: number, c: number, fault?: Fault): CircuitValues {
  const pin = fault?.site === 'pin' ? fault.stuck : a;
  const gate = fault?.site === 'gate' ? fault.stuck : pin & b;
  const mid = b & c;
  const low = a & c;
  const y = fault?.site === 'out' ? fault.stuck : gate | mid | low;
  return { a, b, c, pin, gate, mid, low, y };
}

/** The eight input patterns, as A, B, C. */
export const PATTERNS: [number, number, number][] = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [(n >> 2) & 1, (n >> 1) & 1, n & 1]);

export const CIRCUIT_SWATCHES = { one: ACCENTS.mint, wrong: ACCENTS.rose } as const;

const MONO = { fontFamily: TYPOGRAPHY.mono, fontSize: 13.5, fontWeight: 700, fill: INK.primary } as const;
const GATE_NAME = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fontWeight: 700, fill: INK.muted, textAnchor: 'middle' } as const;
const halo = { stroke: SURFACES.draft, strokeWidth: 4, paintOrder: 'stroke' } as const;

const MARK: Record<FaultSite, [number, number]> = { pin: [200, 64], gate: [352, 80], out: [574, 200] };

function Wire({ d, value, good }: { d: string; value: number; good: number }) {
  const wrong = value !== good;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {(wrong || value === 1) && <path d={d} stroke={wrong ? CIRCUIT_SWATCHES.wrong : CIRCUIT_SWATCHES.one} strokeWidth={11} />}
      <path d={d} stroke={INK.primary} strokeWidth={value ? 2.5 : 1.5} />
    </g>
  );
}

function FaultCircuitImpl({ a, b, c, fault, summary }: { a: number; b: number; c: number; fault: Fault; summary: string }) {
  const good = simulate(a, b, c);
  const bad = simulate(a, b, c, fault);
  const [mx, my] = MARK[fault.site];
  return (
    <svg viewBox="0 0 680 400" className="h-auto w-full min-w-[600px] max-w-[760px]" role="img" aria-label={summary}>
      <Wire d="M70 64H120V304H250" value={bad.a} good={good.a} />
      <Wire d="M120 64H250" value={bad.pin} good={good.pin} />
      <Wire d="M70 184H250M150 184V96H250" value={bad.b} good={good.b} />
      <Wire d="M70 336H250M180 336V216H250" value={bad.c} good={good.c} />
      <Wire d="M304 80H400V182H478" value={bad.gate} good={good.gate} />
      <Wire d="M304 200H481" value={bad.mid} good={good.mid} />
      <Wire d="M304 320H400V218H478" value={bad.low} good={good.low} />
      <Wire d="M536 200H608" value={bad.y} good={good.y} />
      {[
        [120, 64],
        [150, 184],
        [180, 336],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={4.5} fill={INK.primary} />
      ))}

      {[80, 200, 320].map((cy) => (
        <g key={cy}>
          <path d={`M250 ${cy - 30}h24a30 30 0 0 1 0 60h-24z`} fill={SURFACES.sheet} stroke={INK.primary} strokeWidth={2} strokeLinejoin="round" />
          <text x={274} y={cy + 4} {...GATE_NAME}>
            AND
          </text>
        </g>
      ))}
      <path d="M470 168q20 32 0 64q44 0 66 -32q-22 -32 -66 -32z" fill={SURFACES.sheet} stroke={INK.primary} strokeWidth={2} strokeLinejoin="round" />
      <text x={500} y={204} {...GATE_NAME}>
        OR
      </text>

      <text x={14} y={69} {...MONO}>
        A = {a}
      </text>
      <text x={14} y={189} {...MONO}>
        B = {b}
      </text>
      <text x={14} y={341} {...MONO}>
        C = {c}
      </text>
      <text x={412} y={134} {...MONO} {...halo}>
        {bad.gate}
      </text>
      <text x={384} y={192} {...MONO} {...halo}>
        {bad.mid}
      </text>
      <text x={412} y={276} {...MONO} {...halo}>
        {bad.low}
      </text>
      <text x={618} y={205} {...MONO}>
        Y = {bad.y}
      </text>

      <g transform={`translate(${mx} ${my})`}>
        <circle r={11} fill={CIRCUIT_SWATCHES.wrong} stroke={INK.primary} strokeWidth={1.75} />
        <path d="M-5 -5L5 5M-5 5L5 -5" stroke={INK.primary} strokeWidth={2.25} strokeLinecap="round" />
        <text y={-19} textAnchor="middle" {...MONO} {...halo}>
          held at {fault.stuck}
        </text>
      </g>
    </svg>
  );
}

export const FaultCircuit = memo(FaultCircuitImpl);
