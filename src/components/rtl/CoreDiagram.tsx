import type { ReactNode } from 'react';
import type { CoreTraceRow } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';
import { hex, signed32 } from './shared';

const WIRE = SURFACES.inkLine;
const DIM = 0.28;

const mono = {
  fontFamily: TYPOGRAPHY.mono,
  fontSize: 12,
  fontWeight: 700,
  fill: INK.primary,
} as const;

const sans = {
  fontFamily: TYPOGRAPHY.sans,
  fontSize: 12,
  fontWeight: 500,
  fill: INK.muted,
} as const;

export type CoreState = CoreTraceRow['after'];

/** Which parts of the core an instruction puts to work. Everything else is present but ignored that cycle. */
export interface CoreUse {
  rs1: boolean;
  rs2: boolean;
  imm: boolean;
  alu: boolean;
  compare: boolean;
}

const USE: Record<string, CoreUse> = {
  addi: { rs1: true, rs2: false, imm: true, alu: true, compare: false },
  sub: { rs1: true, rs2: true, imm: false, alu: true, compare: false },
  beq: { rs1: true, rs2: true, imm: true, alu: false, compare: true },
  blt: { rs1: true, rs2: true, imm: true, alu: false, compare: true },
  jal: { rs1: false, rs2: false, imm: true, alu: false, compare: false },
  sw: { rs1: true, rs2: true, imm: true, alu: true, compare: false },
  lw: { rs1: true, rs2: false, imm: true, alu: true, compare: false },
};

export function coreUse(row: CoreTraceRow): CoreUse {
  return USE[row.mnemonic] ?? USE.addi;
}

/** A simulated value as a signed decimal; a value the simulator could not know prints as "unknown". */
export function dec(value: number | null): string {
  return value === null ? 'unknown' : String(signed32(value));
}

function Wire({ d, on, arrow = true }: { d: string; on: boolean; arrow?: boolean }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={on ? ACCENTS.mintDeep : WIRE}
      strokeWidth={on ? 3 : 1.8}
      opacity={on ? 1 : DIM}
      markerEnd={arrow ? `url(#${on ? 'core-arrow-on' : 'core-arrow'})` : undefined}
      strokeLinejoin="round"
    />
  );
}

/** A value riding on a wire, with a halo so it stays readable where it sits on a line. */
function Value({ x, y, children, anchor = 'middle' }: { x: number; y: number; children: ReactNode; anchor?: 'start' | 'middle' | 'end' }) {
  return (
    <text x={x} y={y} textAnchor={anchor} {...mono} stroke={SURFACES.sheet} strokeWidth={5} paintOrder="stroke" strokeLinejoin="round">
      {children}
    </text>
  );
}

function Block({
  x,
  y,
  w,
  h,
  title,
  note,
  on,
  outside = false,
  clocked = false,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  note?: string;
  on: boolean;
  outside?: boolean;
  clocked?: boolean;
  children?: ReactNode;
}) {
  return (
    <g opacity={on ? 1 : DIM + 0.17}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
        fill={outside ? SURFACES.draft : on ? ACCENTS.mintTint : SURFACES.sheet}
        stroke={WIRE}
        strokeWidth={2}
        strokeDasharray={outside ? '7 5' : undefined}
      />
      <text x={x + 12} y={y + 22} {...mono} fontSize={13}>
        {title}
      </text>
      {note && (
        <text x={x + 12} y={y + 39} {...sans}>
          {note}
        </text>
      )}
      {clocked && <path d={`M ${x + w - 30} ${y + h} l 8 -10 l 8 10`} fill="none" stroke={WIRE} strokeWidth={1.8} strokeLinejoin="round" />}
      {children}
    </g>
  );
}

function Selector({ x, y, on }: { x: number; y: number; on: boolean }) {
  return (
    <path
      d={`M ${x} ${y} L ${x + 20} ${y + 12} V ${y + 48} L ${x} ${y + 60} Z`}
      fill={on ? ACCENTS.mintTint : SURFACES.sheet}
      stroke={WIRE}
      strokeWidth={2}
      strokeLinejoin="round"
      opacity={on ? 1 : DIM + 0.17}
    />
  );
}

const CONTROL_CHIPS: { key: 'regwrite' | 'alusrc' | 'memwrite' | 'memtoreg' | 'branch' | 'pcsrc'; label: string }[] = [
  { key: 'regwrite', label: 'regwrite' },
  { key: 'alusrc', label: 'alusrc' },
  { key: 'memwrite', label: 'memwrite' },
  { key: 'memtoreg', label: 'memtoreg' },
  { key: 'branch', label: 'branch' },
  { key: 'pcsrc', label: 'pcsrc' },
];

/**
 * A simplified drawing of datapath.v with one cycle of the simulated trace on it.
 * Blocks and wires the current instruction uses are lit; the rest stay faint.
 * Control wires are not drawn: the controller row lists the signals it drives.
 */
export function CoreDiagram({ row, before }: { row: CoreTraceRow; before: CoreState }) {
  const use = coreUse(row);
  const memory = row.memread === 1 || row.memwrite === 1;
  const writes = row.regwrite === 1 && row.rd !== 0;
  const taken = row.pcsrc === 1;
  const immToAlu = use.alu && row.alusrc === 1;
  const rs2ToAlu = use.alu && row.alusrc === 0;
  const fromMemory = writes && row.memtoreg === 1;
  const fromAlu = writes && row.memtoreg !== 1;
  const storing = row.memwrite === 1;
  const offset = row.mnemonic === 'beq' || row.mnemonic === 'blt' || row.mnemonic === 'jal';
  const immValue = offset ? row.pcextimm : row.signimm;
  const aluOp = row.alucontrol === '0110' ? 'subtract' : 'add';
  const registers: { name: 'x1' | 'x2' | 'x3'; index: number }[] = [
    { name: 'x1', index: 1 },
    { name: 'x2', index: 2 },
    { name: 'x3', index: 3 },
  ];
  const compareText =
    row.mnemonic === 'beq'
      ? row.eq === 1
        ? 'equal'
        : 'not equal'
      : row.lt === 1
        ? 'first is less'
        : 'first is not less';

  return (
    <svg
      viewBox="0 0 1100 500"
      className="h-auto w-full min-w-[860px]"
      role="img"
      aria-label={`Block diagram of the processor core during cycle ${row.cycle + 1}, executing ${row.asm.replace(/\s+/g, ' ')}.`}
    >
      <defs>
        <marker id="core-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M 0 1 L 9 5 L 0 9 z" fill={WIRE} />
        </marker>
        <marker id="core-arrow-on" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
          <path d="M 0 1 L 9 5 L 0 9 z" fill={ACCENTS.mintDeep} />
        </marker>
      </defs>

      {[
        ['FETCH', 155],
        ['DECODE', 425],
        ['EXECUTE', 690],
        ['MEMORY', 875],
      ].map(([label, x]) => (
        <text key={label} x={x} y={22} textAnchor="middle" {...mono} fill={INK.muted}>
          {label}
        </text>
      ))}

      {/* Wires first, so blocks sit on top of their ends */}
      <Wire d="M 72 216 V 268" on />
      <Wire d="M 114 302 H 148" on />
      <Wire d="M 280 302 H 338" on />
      <Wire d="M 306 302 V 58 H 338" on />
      <Wire d="M 306 302 V 448 H 338" on={use.imm} />

      <Wire d="M 510 210 H 628" on={use.rs1 && use.alu} />
      <Wire d="M 510 270 H 564" on={rs2ToAlu} />
      <Wire d="M 510 448 H 548 V 296 H 564" on={immToAlu} />
      <Wire d="M 586 282 H 628" on={use.alu} />
      <Wire d="M 510 360 H 628" on={use.compare} />

      <Wire d="M 750 240 H 798" on={memory} />
      <Wire d="M 775 240 V 150 H 968 V 225 H 983" on={fromAlu} />
      <Wire d="M 950 265 H 983" on={fromMemory} />
      <Wire d="M 510 270 H 530 V 322 H 875 V 312" on={storing} />
      {/* Write back runs over the top, clear of every block */}
      <Wire d="M 1005 245 H 1060 V 112 H 475 V 178" on={writes} />

      {/* Fetch */}
      <Block x={30} y={120} w={250} h={96} title="Next address" on>
        <rect x={40} y={taken ? 181 : 153} width={230} height={25} rx={6} fill={ACCENTS.mint} stroke={WIRE} strokeWidth={1.5} />
        <text x={50} y={170} {...mono} fontWeight={600}>
          PC + 4
        </text>
        <text x={260} y={170} textAnchor="end" {...mono}>
          {row.pcsum === null ? '' : hex(row.pcsum)}
        </text>
        <text x={50} y={198} {...mono} fontWeight={600} opacity={use.imm && offset ? 1 : 0.45}>
          PC + offset
        </text>
        <text x={260} y={198} textAnchor="end" {...mono} opacity={use.imm && offset ? 1 : 0.45}>
          {offset && row.pcimmsum !== null ? hex(row.pcimmsum) : 'not used'}
        </text>
      </Block>
      <Block x={30} y={270} w={84} h={64} title="PC" on clocked>
        <text x={42} y={318} {...mono} fontSize={15}>
          {hex(row.pc)}
        </text>
      </Block>
      <Block x={150} y={250} w={130} h={104} title="Instruction" note="" on outside>
        <text x={162} y={288} {...mono} fontSize={13}>
          memory
        </text>
        <text x={162} y={308} {...sans}>
          outside the core
        </text>
        <text x={162} y={340} {...mono}>
          {hex(row.instr, 8)}
        </text>
      </Block>
      <text x={155} y={376} textAnchor="middle" {...mono} fontSize={13}>
        {row.asm.replace(/\s+/g, ' ')}
      </text>

      {/* Decode */}
      <Block x={340} y={36} w={620} h={44} title="Controller" on>
        {CONTROL_CHIPS.map((chip, i) => {
          const value = row[chip.key];
          const cx = 452 + i * 84;
          return (
            <g key={chip.key}>
              <rect x={cx} y={46} width={80} height={24} rx={6} fill={value === 1 ? ACCENTS.mint : SURFACES.draft} stroke={WIRE} strokeWidth={1.5} />
              <text x={cx + 40} y={62.5} textAnchor="middle" {...mono} fontSize={11.5}>
                {`${chip.label} ${value ?? '?'}`}
              </text>
            </g>
          );
        })}
      </Block>
      <Block x={340} y={180} w={170} h={204} title="Register file" note="31 registers of 32 bits" on clocked>
        {registers.map((reg, i) => {
          const y = 244 + i * 30;
          const read = (use.rs1 && row.rs1 === reg.index) || (use.rs2 && row.rs2 === reg.index);
          const written = writes && row.rd === reg.index;
          const value = before[reg.name];
          return (
            <g key={reg.name}>
              <rect
                x={350}
                y={y - 17}
                width={150}
                height={25}
                rx={6}
                fill={read ? ACCENTS.mint : SURFACES.sheet}
                stroke={written ? ACCENTS.mintDeep : WIRE}
                strokeWidth={written ? 2.6 : 1.2}
                strokeDasharray={written && !read ? '5 3' : undefined}
              />
              <text x={360} y={y} {...mono}>
                {reg.name}
              </text>
              <text x={490} y={y} textAnchor="end" {...mono} fontWeight={value === null ? 500 : 700} fill={value === null ? INK.muted : INK.primary}>
                {value === null ? 'not written' : dec(value)}
              </text>
            </g>
          );
        })}
        <text x={352} y={340} {...sans}>
          x0 always reads as 0
        </text>
        <text x={352} y={358} {...sans}>
          x4 to x31: not used here
        </text>
      </Block>
      <Block x={340} y={420} w={170} h={56} title="Immediate generator" on={use.imm}>
        <text x={352} y={464} {...sans}>
          {use.imm ? (offset ? 'offset in bytes' : "instruction's constant") : 'not used'}
        </text>
      </Block>

      {/* Execute */}
      <Selector x={566} y={252} on={use.alu} />
      <Block x={630} y={180} w={120} h={120} title="ALU" on={use.alu}>
        <text x={642} y={222} {...sans}>
          {use.alu ? aluOp : 'output ignored'}
        </text>
      </Block>
      <Block x={630} y={340} w={120} h={64} title="Comparator" on={use.compare}>
        <text x={642} y={384} {...sans}>
          {use.compare ? compareText : 'output ignored'}
        </text>
      </Block>

      {/* Memory and write back */}
      <Block x={800} y={180} w={150} h={130} title="Data memory" note="outside the core" on={memory} outside>
        <text x={812} y={252} {...mono} fontWeight={600}>
          {row.memwrite === 1 ? 'writing' : row.memread === 1 ? 'reading' : 'idle'}
        </text>
        <text x={812} y={282} {...mono} fontWeight={600} fill={INK.muted}>
          word 0
        </text>
        <text x={938} y={282} textAnchor="end" {...mono}>
          {dec(before.mem0)}
        </text>
      </Block>
      <Selector x={985} y={215} on={writes} />

      {/* Values on the wires in use */}
      {use.rs1 && use.alu && <Value x={570} y={203}>{dec(row.srca)}</Value>}
      {rs2ToAlu && <Value x={537} y={263}>{dec(row.rs2val)}</Value>}
      {use.imm && <Value x={518} y={441} anchor="start">{dec(immValue)}</Value>}
      {use.compare && <Value x={588} y={353}>{`${dec(row.srca)}, ${dec(row.rs2val)}`}</Value>}
      {use.alu && (
        <Value x={757} y={232} anchor="start">
          {dec(row.aluout)}
        </Value>
      )}
      {fromMemory && <Value x={966} y={258}>{dec(row.readdata)}</Value>}
      {storing && <Value x={775} y={315}>{dec(row.rs2val)}</Value>}
      <text x={767} y={103} textAnchor="middle" {...mono} opacity={writes ? 1 : 0.6}>
        {writes ? `WRITE BACK: x${row.rd} becomes ${dec(row.wdata)} at the clock edge` : 'WRITE BACK: no register changes this cycle'}
      </text>
      <text x={84} y={247} {...mono}>
        {row.pcnext === null ? '' : hex(row.pcnext)}
      </text>
    </svg>
  );
}
