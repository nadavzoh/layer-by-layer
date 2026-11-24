import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { CoreTraceRow, RtlDesignData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { Code, CodeList } from '../components/course/format';
import {
  PIPELINE_RESET,
  PipelineDiagram,
  type PipelineInputs,
  type PipelineState,
} from '../components/rtl/PipelineDiagram';
import { CoreDiagram, dec, type CoreState } from '../components/rtl/CoreDiagram';
import {
  CONSTRAINTS_PAGE,
  CORE_PAGE,
  REGISTERS_PAGE,
  RTL_TOPIC,
  hex,
  megahertz,
  signed32,
  useRtlDesign,
  type RtlPageProps,
} from '../components/rtl/shared';

/* -------------------------------------------------------------------------- */
/* 01  Registers, logic, and the clock                                         */
/* -------------------------------------------------------------------------- */

interface HistoryRow {
  tick: number;
  inputs: PipelineInputs;
  state: PipelineState;
}

function BitChoice({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-ds-mono text-[13px] font-bold text-ds-ink">{name}</span>
      <div className="ds-segmented" role="radiogroup" aria-label={name}>
        {[0, 1].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={`ds-segmented-item ${value === v ? 'is-active' : ''}`}
            onClick={() => onChange(v)}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

function NibbleSlider({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  const id = `pipe-${name}`;
  return (
    <div>
      <label htmlFor={id} className="flex items-baseline justify-between gap-3">
        <span className="font-ds-mono text-[13px] font-bold text-ds-ink">{name}</span>
        <span className="font-ds-mono text-[14px] font-bold tabular-nums text-ds-ink">{value}</span>
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={15}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="ds-slider ds-slider-amber mt-2 w-full"
      />
    </div>
  );
}

function PipelineLab({ design }: { design: RtlDesignData }) {
  const [inputs, setInputs] = useState<PipelineInputs>({ validIn: 0, op: 1, a: 5, b: 9 });
  const [state, setState] = useState<PipelineState>(PIPELINE_RESET);
  const [changed, setChanged] = useState<Set<keyof PipelineState>>(() => new Set());
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [ticks, setTicks] = useState(0);
  const [pulse, setPulse] = useState(false);
  const pulseTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pulseTimer.current), []);

  const logic = design.microPipe.logic[(state.opR << 8) | (state.aR << 4) | state.bR];
  const timing = design.microPipe.timing;

  const tick = () => {
    // Every register copies what was waiting at its input just before the edge, all at once.
    const next: PipelineState = {
      validR: inputs.validIn,
      opR: inputs.op,
      aR: inputs.a,
      bR: inputs.b,
      validOut: state.validR,
      carryOut: logic[3],
      result: logic[2],
    };
    const moved = new Set<keyof PipelineState>();
    (Object.keys(next) as (keyof PipelineState)[]).forEach((key) => {
      if (next[key] !== state[key]) moved.add(key);
    });
    setState(next);
    setChanged(moved);
    setTicks((n) => n + 1);
    setHistory((rows) => [...rows, { tick: ticks + 1, inputs, state: next }].slice(-5));
    setPulse(true);
    window.clearTimeout(pulseTimer.current);
    pulseTimer.current = window.setTimeout(() => setPulse(false), 450);
  };

  const reset = () => {
    setState(PIPELINE_RESET);
    setChanged(new Set());
    setHistory([]);
    setTicks(0);
  };

  const set = (patch: Partial<PipelineInputs>) => setInputs((prev) => ({ ...prev, ...patch }));

  return (
    <LabFrame
      title="A circuit you clock by hand"
      subtitle={`micro_pipe: ${timing.flopCount} flip-flops in two ranks, with ${timing.logicCellCount} logic cells between and around them`}
      provenance="Flow Output"
      provenanceDetail={`The values inside the logic box are read from a ${design.simulator} simulation of the unmodified micro_pipe RTL, run for all 512 combinations of the stage 1 registers. The page looks them up and does no arithmetic of its own. Copying the waiting values into the registers on a tick is done in the browser.`}
    >
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="overflow-x-auto">
            <PipelineDiagram inputs={inputs} state={state} logic={logic} changed={changed} pulse={pulse} />
          </div>

          <div className="mt-3 overflow-x-auto rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet">
            <table className="w-full min-w-[640px] border-collapse text-left font-ds-mono text-[13px] tabular-nums">
              <caption className="border-b-[1.5px] border-ds-line px-4 py-2.5 text-left font-ds-sans text-[14px] font-semibold text-ds-ink">
                What each tick did
              </caption>
              <thead>
                <tr className="border-b-[1.5px] border-ds-line text-xs text-ds-muted">
                  <th scope="col" className="px-4 py-2 font-bold">Tick</th>
                  <th scope="col" className="px-3 py-2 font-bold">Pins at the edge</th>
                  <th scope="col" className="px-3 py-2 font-bold">Stage 1 after</th>
                  <th scope="col" className="px-3 py-2 font-bold">Stage 2 after</th>
                </tr>
              </thead>
              <tbody className="divide-y-[1.5px] divide-ds-line text-ds-ink">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-3 font-ds-sans text-[14px] text-ds-muted">
                      No ticks yet. Every register holds 0, as it does after reset.
                    </td>
                  </tr>
                ) : (
                  history.map((row) => (
                    <tr key={row.tick}>
                      <th scope="row" className="px-4 py-2 font-bold">{row.tick}</th>
                      <td className="px-3 py-2">
                        a={row.inputs.a} b={row.inputs.b} op={row.inputs.op} valid_in={row.inputs.validIn}
                      </td>
                      <td className="px-3 py-2">
                        a_r={row.state.aR} b_r={row.state.bR} op_r={row.state.opR} valid_r={row.state.validR}
                      </td>
                      <td className="px-3 py-2">
                        result={row.state.result} carry_out={row.state.carryOut} valid_out={row.state.validOut}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3 p-5">
          <div className="space-y-3.5 rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-3.5">
            <p className="text-[14px] font-semibold text-ds-ink">Input pins</p>
            <NibbleSlider name="a" value={inputs.a} onChange={(a) => set({ a })} />
            <NibbleSlider name="b" value={inputs.b} onChange={(b) => set({ b })} />
            <BitChoice name="op" value={inputs.op} onChange={(op) => set({ op })} />
            <BitChoice name="valid_in" value={inputs.validIn} onChange={(validIn) => set({ validIn })} />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" className="ds-btn ds-btn-primary" onClick={tick}>
              Clock tick
            </button>
            <button type="button" className="ds-btn" onClick={reset}>
              Reset
            </button>
          </div>
          <Meter label="Clock ticks so far" value={ticks} />
          <p className="text-[13.5px] leading-relaxed text-ds-muted">
            Moving a pin changes what waits at a register's input. Nothing is stored, and the logic sees nothing new,
            until the next tick.
          </p>
        </div>
      </div>
    </LabFrame>
  );
}

function PeriodBar({ design }: { design: RtlDesignData }) {
  const t = design.microPipe.timing;
  const used = t.arrivalNs - t.launchClockNs;
  const parts = [
    { label: 'Flip-flop output and logic', ns: used, className: 'bg-ds-sky' },
    { label: 'Setup time', ns: t.setupNs, className: 'bg-ds-amber' },
    { label: 'To spare', ns: t.slackNs, className: 'bg-ds-mint-tint' },
  ];
  return (
    <figure className="ds-sheet mt-6 max-w-3xl p-5">
      <div className="flex h-11 overflow-hidden rounded-[10px] border-[1.5px] border-ds-ink-line" aria-hidden>
        {parts.map((p, i) => (
          <div
            key={p.label}
            className={`${p.className} ${i > 0 ? 'border-l-[1.5px] border-ds-ink-line' : ''}`}
            style={{ width: `${(p.ns / t.clockPeriodNs) * 100}%` }}
          />
        ))}
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-3">
        {parts.map((p) => (
          <div key={p.label} className="flex items-baseline gap-2.5">
            <span className={`h-3 w-3 shrink-0 translate-y-[1px] rounded-[3px] border-[1.5px] border-ds-ink-line ${p.className}`} aria-hidden />
            <dt className="text-[14px] text-ds-ink-body">{p.label}</dt>
            <dd className="ml-auto font-ds-mono text-[14px] font-bold tabular-nums text-ds-ink">{p.ns.toFixed(2)} ns</dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-3 border-t-[1.5px] border-ds-line pt-3 text-[13.5px] leading-relaxed text-ds-muted">
        One {t.clockPeriodNs.toFixed(2)} ns clock period on the slowest path of micro_pipe, from the flow's timing report
        for the routed design. The parts add up to {(used + t.setupNs + t.slackNs).toFixed(3)} ns because the clock
        reaches the second register 2 ps later than the first.
      </figcaption>
    </figure>
  );
}

function RegisterFindings({ design }: { design: RtlDesignData }) {
  const t = design.microPipe.timing;
  const used = t.arrivalNs - t.launchClockNs;
  const minPeriod = t.clockPeriodNs - t.slackNs;
  const example = design.microPipe.logic[(1 << 8) | (5 << 4) | 9];
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Two kinds of parts</SectionHeading>
        <p className={PROSE}>
          A register is a row of the flip-flops from the previous topic, one per bit, sharing one clock. It does a
          single thing: at each rising edge of the clock it takes a copy of whatever is on its input, and holds that
          copy until the next edge. Between edges its output does not move, whatever its input does.
        </p>
        <p className={PROSE}>
          Logic is everything else: gates with no memory, wired so that their outputs depend only on their present
          inputs. After a tick changes stage 1, the values inside the dashed box change at once, with no clock
          involved. Logic of this kind is called combinational.
        </p>
        <p className={PROSE}>
          The whole design is those two things in alternation: registers, logic, registers. Describing a design this
          way, as values transferred from register to register through logic, is called register-transfer level, or
          RTL. It is the level at which digital chips are written, reviewed, and simulated.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Every register moves at the same instant</SectionHeading>
        <p className={PROSE}>
          Press Reset, set valid_in to 1, and press Clock tick once. The register valid_r becomes 1, but valid_out
          stays 0, even though it is wired straight to valid_r with no logic between them. A second tick moves the 1
          across. On each edge, every register copies the value that was waiting at its input just before the edge,
          and all of them do so together. Stage 2 therefore receives what stage 1 held during the cycle that just
          ended, never what stage 1 is receiving now.
        </p>
        <p className={PROSE}>
          This rule is what makes large designs manageable. Within a cycle, logic may settle in any order and at any
          speed, because nothing is recorded until the edge. A design that follows it, with a clock deciding when
          everything moves, is called synchronous.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>A result takes two ticks to come out</SectionHeading>
        <p className={PROSE}>
          Set <Code>a</Code> to 5, <Code>b</Code> to 9, <Code>op</Code> to 1, and tick twice. The answer,{' '}
          {example[2]}, reaches the output after the second edge: this circuit has a latency of two cycles. You do
          not have to wait for one calculation to leave before starting the next, though. Change <Code>a</Code> and{' '}
          <Code>b</Code> before every tick and a new result comes out on every tick, each one two cycles after its
          inputs went in. That arrangement is a pipeline, and each rank of registers ends one pipeline stage.
        </p>
        <p className={PROSE}>
          What the logic computes is particular to this small test circuit: with <Code>op</Code> at 1, the low four
          bits of <Code>a + b + 1</Code>, with the fifth bit in <Code>carry_out</Code>; with <Code>op</Code> at 0,
          a scrambled mix of the two inputs. The structure around it is the general part.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>How fast the clock may tick</SectionHeading>
        <p className={PROSE}>
          Logic is not instant. Each gate adds delay, as the Gates topic measured, and a value launched from stage 1
          at one edge must pass through every gate on its way and settle at stage 2 before the next edge arrives. The
          slowest route through the logic sets the limit, and is called the critical path.
        </p>
        <p className={PROSE}>
          In the finished layout of this circuit, the critical path starts at the <Code>{t.startpoint}</Code>{' '}
          register and runs through {t.pathCells.length} cells (<CodeList items={t.pathCells} />) to the{' '}
          <Code>{t.endpoint}</Code> register. The flow&apos;s timing report puts it at {used.toFixed(2)} ns, counting
          the time the launching flip-flop takes to put its value out. The capturing flip-flop then needs the value
          steady for {t.setupNs.toFixed(2)} ns before the edge, its setup time.
        </p>
        <PeriodBar design={design} />
        <p className={PROSE}>
          This design was asked for a {t.clockPeriodNs.toFixed(0)} ns clock, so it has {t.slackNs.toFixed(2)} ns to
          spare, and would still work with a period near {minPeriod.toFixed(2)} ns, about {megahertz(minPeriod)}.
          Splitting a long stretch of logic with one more rank of registers shortens the critical path and allows a
          faster clock, at the cost of more flip-flops and one more cycle of latency. Deciding where the registers go
          is the central trade of RTL design.
        </p>
        <p className={PROSE}>
          <Link to={CORE_PAGE.path} className="inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline">
            Next: the same two parts, scaled up to a processor
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function RtlRegistersPage({ completedChapters, onChapterCompleted }: RtlPageProps) {
  const { data: design, error } = useRtlDesign();
  return (
    <TopicShell
      topic={RTL_TOPIC}
      page={REGISTERS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A chip begins as a specification: a document that says what it must do, how fast, and within what area and
          power. To build it, engineers rewrite the functional part of that document in a form exact enough for
          tools to turn into gates. Nearly all digital logic is written in one such form, made of just two kinds of
          parts: registers that hold values, and logic that computes new ones. This page lets you clock the smallest
          design in this course by hand, to see how the two work together.
        </p>
      }
    >
      {design ? (
        <>
          <PipelineLab design={design} />
          <RegisterFindings design={design} />
        </>
      ) : (
        <LoadingNote error={error} what="RTL simulation data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(RTL_TOPIC.id, REGISTERS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'waiting-value',
            prompt:
              'The registers a_r and b_r hold 3 and 4. You move the input pins to a = 9 and b = 9 and do not press Clock tick. What is the logic between the registers computing from?',
            options: [
              { id: 'a', label: '3 and 4. The logic sees only the register outputs, and those do not change until the next clock edge.' },
              { id: 'b', label: '9 and 9. Logic reacts to its inputs at once, and the pins are its inputs.' },
              { id: 'c', label: 'Nothing. Logic is switched off between clock edges.' },
            ],
            correctId: 'a',
            explanation:
              'The pins feed the registers, not the logic. The new values wait at the register inputs until an edge copies them in. The logic is always active, but its inputs are the stored values.',
          },
          {
            id: 'critical-path',
            prompt:
              'The slowest register-to-register path in a design takes 2.4 ns, counting the setup time of the flip-flop that captures it. What does that number decide?',
            options: [
              { id: 'a', label: 'The shortest clock period the design can run with: about 2.4 ns, a little over 400 MHz.' },
              { id: 'b', label: 'How many clock cycles a result takes to come out.' },
              { id: 'c', label: 'How many flip-flops the design needs.' },
            ],
            correctId: 'a',
            explanation:
              'Every path must finish within one clock period, so the slowest one, the critical path, sets the minimum period. Latency in cycles is set by how many ranks of registers a value passes through.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  A real processor core, block by block                                   */
/* -------------------------------------------------------------------------- */

const CORE_UNWRITTEN: CoreState = { x1: null, x2: null, x3: null, mem0: 0 };

/** The four things that happen in one cycle of this core, in the words of the trace. */
function describeCycle(row: CoreTraceRow): { title: string; text: string }[] {
  const asm = row.asm.replace(/\s+/g, ' ');
  const reg = (index: number, value: number | null) => (index === 0 ? 'x0, which always reads as 0' : `x${index} = ${dec(value)}`);
  const constant = dec(row.signimm);
  const offset = row.pcextimm === null ? 0 : signed32(row.pcextimm);
  const taken = row.pcsrc === 1;

  let read: string;
  let execute: string;
  switch (row.mnemonic) {
    case 'addi':
      read = `The register file reads ${reg(row.rs1, row.srca)}. The immediate generator takes the constant ${constant} out of the instruction.`;
      execute = `The ALU adds the two: ${dec(row.srca)} + ${constant} = ${dec(row.aluout)}.`;
      break;
    case 'sub':
      read = `The register file reads ${reg(row.rs1, row.srca)} and ${reg(row.rs2, row.rs2val)}. This instruction carries no constant.`;
      execute = `The ALU subtracts the second from the first: ${dec(row.srca)} - ${dec(row.rs2val)} = ${dec(row.aluout)}.`;
      break;
    case 'beq':
    case 'blt': {
      const test = row.mnemonic === 'beq' ? (row.eq === 1 ? 'they are equal' : 'they are not equal') : row.lt === 1 ? 'the first is less than the second' : 'the first is not less than the second';
      read = `The register file reads ${reg(row.rs1, row.srca)} and ${reg(row.rs2, row.rs2val)}. The immediate generator takes the branch distance, ${offset} bytes, out of the instruction.`;
      execute = `The comparator reports that ${test}, so the branch is ${taken ? 'taken' : 'not taken'}. The ALU is not consulted.`;
      break;
    }
    case 'jal':
      read = `No register is needed. The immediate generator takes the jump distance, ${offset} bytes, out of the instruction.`;
      execute = 'There is nothing to compute or compare: a jump is always taken.';
      break;
    case 'sw':
      read = `The register file reads ${reg(row.rs1, row.srca)} as the base address and ${reg(row.rs2, row.rs2val)} as the value to store. The constant in the instruction is ${constant}.`;
      execute = `The ALU adds base and constant to form the address ${hex(row.aluout ?? 0)}. The core raises memwrite, and the data memory is given ${dec(row.rs2val)} to store there.`;
      break;
    default:
      read = `The register file reads ${reg(row.rs1, row.srca)} as the base address. The constant in the instruction is ${constant}.`;
      execute = `The ALU adds base and constant to form the address ${hex(row.aluout ?? 0)}. The data memory answers with the word stored there: ${dec(row.readdata)}.`;
  }

  const writes = row.regwrite === 1 && row.rd !== 0;
  const stateChange = writes
    ? `x${row.rd} becomes ${dec(row.wdata)}`
    : row.memwrite === 1
      ? `the memory word at ${hex(row.aluout ?? 0)} becomes ${dec(row.rs2val)}`
      : 'no register or memory word changes';
  const pcChange =
    row.pcnext === row.pc
      ? `the program counter stays at ${hex(row.pc)}, so the program has stopped here`
      : `the program counter becomes ${hex(row.pcnext ?? 0)}, ${taken ? 'the target' : 'the next instruction in line'}`;
  const jalNote =
    row.mnemonic === 'jal'
      ? ' The controller does ask for a register write, of the return address, but the destination is x0, which ignores writes.'
      : '';

  return [
    {
      title: 'Fetch',
      text: `The program counter holds ${hex(row.pc)}. The instruction memory answers with ${hex(row.instr, 8)}, the encoding of "${asm}".`,
    },
    { title: 'Decode and read', text: read },
    { title: 'Execute', text: execute },
    { title: 'At the clock edge', text: `All at once: ${stateChange}, and ${pcChange}.${jalNote}` },
  ];
}

function CoreLab({ design }: { design: RtlDesignData }) {
  const { trace, program, inputs } = design.core;
  const [index, setIndex] = useState(0);
  const row = trace[index];
  const before = index === 0 ? CORE_UNWRITTEN : trace[index - 1].after;
  const steps = describeCycle(row);
  const stateCells: { key: keyof CoreState; label: string }[] = [
    { key: 'x1', label: 'Register x1' },
    { key: 'x2', label: 'Register x2' },
    { key: 'x3', label: 'Register x3' },
    { key: 'mem0', label: 'Memory word 0' },
  ];

  return (
    <LabFrame
      title="One instruction per clock cycle"
      subtitle={`The riscv32i core computing the greatest common divisor of ${inputs.a} and ${inputs.b}, one cycle at a time`}
      provenance="Flow Output"
      provenanceDetail={`Every value shown is read from a ${design.simulator} simulation of the unmodified riscv32i RTL, the same source the OpenROAD flow builds in this course, running the eleven-instruction program listed beside it. The drawing is a simplified block diagram of datapath.v: its selectors for shifts, byte-sized loads, and upper-immediate instructions are left out, and control wires are not drawn.`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <div className="flex gap-2.5">
          <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            Previous cycle
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-compact ds-btn-primary"
            disabled={index === trace.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            Next cycle
          </button>
          <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => setIndex(0)}>
            Restart
          </button>
        </div>
        <p className="font-ds-mono text-[13px] font-bold text-ds-ink" aria-live="polite">
          Cycle {index + 1} of {trace.length}
        </p>
        <ol className="flex flex-wrap gap-1.5" aria-label="Jump to a cycle">
          {trace.map((t, i) => (
            <li key={t.cycle}>
              <button
                type="button"
                aria-current={i === index ? 'step' : undefined}
                aria-label={`Cycle ${i + 1}: ${t.asm.replace(/\s+/g, ' ')}`}
                onClick={() => setIndex(i)}
                className={`rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-bold transition-colors ${
                  i === index
                    ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                    : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                }`}
              >
                {t.mnemonic}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_350px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line xl:border-b-0 xl:border-r-[1.5px]">
          <div className="overflow-x-auto p-4">
            <CoreDiagram row={row} before={before} />
          </div>
          <ol className="grid grid-cols-1 border-t-[1.5px] border-ds-line bg-ds-draft md:grid-cols-2 2xl:grid-cols-4" aria-live="polite">
            {steps.map((step, i) => (
              <li key={step.title} className="border-b-[1.5px] border-ds-line p-4 last:border-b-0 md:[&:nth-child(odd)]:border-r-[1.5px] 2xl:border-b-0 2xl:border-r-[1.5px] 2xl:last:border-r-0">
                <p className="font-ds-mono text-xs font-bold text-ds-muted">
                  {i + 1}. {step.title.toUpperCase()}
                </p>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ds-ink-body">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-4 p-4">
          <div className="overflow-hidden rounded-[12px] border-[1.5px] border-ds-line">
            <table className="w-full border-collapse text-left">
              <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-3.5 py-2.5 text-left text-[14px] font-semibold text-ds-ink">
                The program in the instruction memory
              </caption>
              <tbody className="divide-y-[1.5px] divide-ds-line">
                {program.map((line) => {
                  const current = line.addr === row.pc;
                  return (
                    <tr key={line.addr} className={current ? 'bg-ds-mint' : ''} aria-current={current ? 'step' : undefined}>
                      <th scope="row" className="w-[52px] py-2 pl-3.5 align-top font-ds-mono text-xs font-bold text-ds-muted">
                        {hex(line.addr)}
                      </th>
                      <td className="px-2 py-2 align-top">
                        {line.label && <span className="block font-ds-mono text-xs font-semibold text-ds-muted">{line.label}:</span>}
                        <span className="block whitespace-nowrap font-ds-mono text-[13px] font-bold text-ds-ink">
                          {line.asm.replace(/\s+/g, ' ')}
                        </span>
                        <span className="block text-[13px] leading-snug text-ds-muted">{line.note}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {stateCells.map((cell) => {
              const now = before[cell.key];
              const next = row.after[cell.key];
              const moves = now !== next;
              return (
                <Meter
                  key={cell.key}
                  label={cell.label}
                  value={now === null ? 'Not written' : dec(now)}
                  detail={moves ? `Becomes ${dec(next)} at the edge` : 'Unchanged this cycle'}
                  highlight={moves}
                />
              );
            })}
          </div>
        </div>
      </div>
    </LabFrame>
  );
}

const PART_NOTES: { term: string; text: string }[] = [
  {
    term: 'Program counter (PC)',
    text: 'A 32-bit register holding the address of the instruction being executed. Here, 32 flip-flops.',
  },
  {
    term: 'Instruction memory',
    text: 'Returns the 32-bit instruction stored at the address it is given. In this design it sits outside the core, as the data memory does: the core only has pins for them.',
  },
  {
    term: 'Controller',
    text: 'Logic with no memory. It reads fields of the instruction and switches on the control signals that steer every other block. Also called the decoder.',
  },
  {
    term: 'Register file',
    text: 'The processor\'s working storage: registers x1 to x31, each 32 bits, plus x0, which always reads as zero. Two can be read and one written in every cycle.',
  },
  {
    term: 'ALU',
    text: 'The arithmetic logic unit: logic that adds, subtracts, or combines two 32-bit values. In this core a separate comparator decides branches.',
  },
  {
    term: 'Immediate generator',
    text: 'Extracts the constant packed into an instruction, such as the 12 in "addi x1, x0, 12" or the distance of a branch.',
  },
];

function BlockTable({ design }: { design: RtlDesignData }) {
  const s = design.core.synthesis;
  const blocks = s.blocks.filter((b) => b.cells > 0).sort((a, b) => b.cells - a.cells);
  const max = blocks[0].cells;
  return (
    <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto">
      <table className="w-full min-w-[620px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          The core mapped to SKY130 cells: {s.totalCells.toLocaleString('en-US')} cells, of which{' '}
          {s.totalFlops.toLocaleString('en-US')} are flip-flops
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Block</th>
            <th scope="col" className="py-2.5 pr-4 font-bold">Cells</th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">Share of cells</th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">Share of area</th>
            <th scope="col" className="px-5 py-2.5 text-right font-bold">Flip-flops</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {blocks.map((b) => (
            <tr key={b.id} className="align-middle">
              <th scope="row" className="px-5 py-2.5 text-[14.5px] font-bold text-ds-ink">{b.label}</th>
              <td className="py-2.5 pr-4">
                <div className="flex items-center gap-2.5">
                  <span className="block h-2.5 rounded-full bg-ds-mint-deep" style={{ width: `${Math.max(3, (b.cells / max) * 120)}px` }} aria-hidden />
                  <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{b.cells.toLocaleString('en-US')}</span>
                </div>
              </td>
              <td className="px-3 py-2.5 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink">
                {((b.cells / s.totalCells) * 100).toFixed(1)}%
              </td>
              <td className="px-3 py-2.5 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink">
                {((b.areaUm2 / s.totalAreaUm2) * 100).toFixed(1)}%
              </td>
              <td className="px-5 py-2.5 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink">
                {b.flops.toLocaleString('en-US')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CoreFindings({ design }: { design: RtlDesignData }) {
  const s = design.core.synthesis;
  const regfile = s.blocks.find((b) => b.id === 'regfile') ?? s.blocks[0];
  const control = s.blocks.find((b) => b.id === 'control') ?? s.blocks[0];
  const constraint = design.constraints.find((c) => c.id === 'riscv32i');
  return (
    <>
      <section className="mt-12">
        <SectionHeading>The parts of a processor</SectionHeading>
        <p className={PROSE}>
          A program is a list of instructions held in memory, each one a 32-bit number. A processor repeats a single
          routine: fetch the next instruction, work out what it asks for, do it, and move on. The blocks in the
          drawing are the parts that routine needs.
        </p>
        <dl className="mt-6 grid max-w-5xl grid-cols-1 gap-3 lg:grid-cols-2">
          {PART_NOTES.map((part) => (
            <div key={part.term} className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-5 py-4">
              <dt className="text-[16px] font-bold text-ds-ink">{part.term}</dt>
              <dd className="mt-1.5 text-[14.5px] leading-relaxed text-ds-ink-body">{part.text}</dd>
            </div>
          ))}
        </dl>
        <p className={`${PROSE} !mt-5`}>
          One word means two things here. To a programmer, a register is one of x1 to x31. To an RTL designer, a
          register is any group of flip-flops that share a clock, and the program counter is one as well. The
          register file is {regfile.flops.toLocaleString('en-US')} flip-flops: 31 registers of 32 bits.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Everything in one cycle</SectionHeading>
        <p className={PROSE}>
          Step through the program and notice what never happens: no instruction is spread over two cycles. Each is
          fetched, decoded, executed, and its result written, between one clock edge and the next. A core built this
          way is called single-cycle.
        </p>
        <p className={PROSE}>
          Its critical path is therefore the longest chain any instruction can need: out of the program counter,
          through the instruction memory, the register file, the ALU, the data memory, and back to the input of the
          register file. The clock can be no faster than that whole chain.
          {constraint && (
            <>
              {' '}
              This core is asked for a clock period of {constraint.clockPeriodNs.toFixed(0)} ns, about{' '}
              {megahertz(constraint.clockPeriodNs)}, and in this course's run of the flow its slowest path misses that
              target by {Math.abs(constraint.wnsSetupNs).toFixed(2)} ns. The Timing topic looks at that path.
            </>
          )}
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Pipelining, briefly</SectionHeading>
        <p className={PROSE}>
          Processors meant to be fast do not work this way. They cut that long chain into stages, classically five:
          fetch, decode, execute, memory access, and write back, with a rank of registers after each, exactly as the
          two-stage circuit on the previous page had. The logic in each stage is a fraction as long, so the clock can
          run several times faster, and five instructions are in progress at once, one per stage.
        </p>
        <p className={PROSE}>
          The price is complexity. An instruction may need a result that the one before it has not written back yet,
          so results have to be forwarded between stages, or the pipeline stalled for a cycle. A branch is decided
          only after the instructions behind it have been fetched, and those may have to be thrown away. That
          machinery is much of what makes the RTL of a real processor large. None of it changes the picture in the
          lab: registers, and logic between them.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Where the cells are</SectionHeading>
        <p className={PROSE}>
          Translated into SKY130 cells one block at a time, the core needs about{' '}
          {(Math.round(s.totalCells / 100) * 100).toLocaleString('en-US')} cells, and the split is lopsided.
        </p>
        <BlockTable design={design} />
        <p className={`${PROSE} !mt-5`}>
          The register file alone is {((regfile.cells / s.totalCells) * 100).toFixed(0)} percent of the cells and{' '}
          {((regfile.areaUm2 / s.totalAreaUm2) * 100).toFixed(0)} percent of the area, because it holds{' '}
          {regfile.flops.toLocaleString('en-US')} of the {s.totalFlops.toLocaleString('en-US')} flip-flops along with
          the selectors needed to read any two registers at once. The controller, which decides everything, is{' '}
          {control.cells} cells. That proportion is typical: storage dominates digital chips, which is why larger
          designs replace arrays of flip-flops with purpose-built memory blocks, a subject of the Scale part of this
          course.
        </p>
        <p className={PROSE}>
          The source also declares a 32-bit register, named epc, whose output nothing reads. Synthesis deletes it, so
          it is absent from this table and from the finished chip. Hardware that has no effect on any output does not
          get built.
        </p>
        <p className="prose-measure mt-3 text-[14px] leading-relaxed text-ds-muted">
          These counts come from a separate {s.tool.replace(/\+.*$/, '')} run that keeps the boundaries between
          blocks so that each cell can be attributed. The flow run used in the rest of this course merges the blocks
          before optimizing and adds buffers during place and route, ending at{' '}
          {s.flowCellCount.toLocaleString('en-US')} cells.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>The specification behind it</SectionHeading>
        <p className={PROSE}>
          Where does the meaning of sub or beq come from? Not from this RTL. It is fixed by the RISC-V instruction
          set manual, a public document that states, for every instruction, its bit layout and its effect on the
          registers and memory. That manual is this core's functional specification, and it says nothing about
          cycles, pipelines, or gates.
        </p>
        <p className={PROSE}>
          Designers call that level the architecture: what the machine does, as a program sees it. How the machine
          is organised to do it, single-cycle or pipelined, how many stages, what is stored where, is the
          microarchitecture, usually written down as a second, internal specification. RTL is the microarchitecture
          made exact. Another team could write entirely different RTL to the same architecture, and every program
          would run on it unchanged.
        </p>
        <p className={PROSE}>
          <Link to={CONSTRAINTS_PAGE.path} className="inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline">
            Next: constraints and RTL handoff files
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function RtlCorePage({ completedChapters, onChapterCompleted }: RtlPageProps) {
  const { data: design, error } = useRtlDesign();
  return (
    <TopicShell
      topic={RTL_TOPIC}
      page={CORE_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          The same two parts, registers and logic, scale up to a processor. This page is a refresher on how a
          processor is organised, using the small RISC-V core that the rest of this course places, routes, and signs
          off. Here it runs a program of eleven instructions, simulated from its real source code, one clock cycle at
          a time.
        </p>
      }
    >
      {design ? (
        <>
          <CoreLab design={design} />
          <CoreFindings design={design} />
        </>
      ) : (
        <LoadingNote error={error} what="processor simulation data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(RTL_TOPIC.id, CORE_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'write-at-edge',
            prompt: 'In the cycle that executes "sub x2, x2, x1", when does register x2 take its new value?',
            options: [
              { id: 'a', label: 'At the clock edge that ends the cycle. Until then the new value only waits at the input of the register file.' },
              { id: 'b', label: 'As soon as the ALU has finished subtracting, partway through the cycle.' },
              { id: 'c', label: 'One full cycle later, while the next instruction executes.' },
            ],
            correctId: 'a',
            explanation:
              'The register file is made of flip-flops, so it follows the rule from the previous page: it captures what is waiting at its input on the clock edge, and not before. That is also why the same instruction can read the old x2 and write the new one.',
          },
          {
            id: 'single-cycle-limit',
            prompt: 'Why can a single-cycle core like this one not simply be given a clock twice as fast?',
            options: [
              { id: 'a', label: 'Because the slowest instruction must finish every step, from fetch to write back, between two clock edges, so the period has to cover that whole chain of logic.' },
              { id: 'b', label: 'Because the program would run out of instructions twice as soon.' },
              { id: 'c', label: 'Because the register file can only be written on every other clock edge.' },
            ],
            correctId: 'a',
            explanation:
              'The clock period is bounded by the critical path, and in a single-cycle core the critical path runs through nearly every block. Pipelining shortens it by placing registers between the steps.',
          },
        ]}
      />
    </TopicShell>
  );
}
