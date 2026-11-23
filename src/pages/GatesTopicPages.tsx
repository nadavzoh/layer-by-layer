import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Pause, Play } from 'lucide-react';
import type { CellLibraryData, FlopWindowSweep, GateSweepsData } from '../types/chip';
import { ACCENTS, INK } from '../design-system';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { RunItYourself } from '../components/course/TopicElements';
import { GateSchematic, gateOutput, type GateKind } from '../components/gates/GateSchematic';
import { ClkToQChart, StripChart, TransitionChart } from '../components/gates/GateCharts';
import { FlopDiagram } from '../components/gates/FlopDiagram';
import {
  FLOP_PAGE,
  GATES_TOPIC,
  PAIRS_PAGE,
  WINDOW_PAGE,
  formatPa,
  simulatorName,
  useCellLibrary,
  useGateSweeps,
  type GatesPageProps,
} from '../components/gates/shared';

/* -------------------------------------------------------------------------- */
/* 01  Gates from transistor pairs                                             */
/* -------------------------------------------------------------------------- */

function BitToggle({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[14px] font-semibold text-ds-ink">Input {name}</span>
      <div className="ds-segmented" role="radiogroup" aria-label={`Input ${name}`}>
        {[0, 1].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            className={`ds-segmented-item ${value === v ? 'is-active' : ''}`}
            onClick={() => onChange(v)}
          >
            {v === 0 ? '0 (0.0 V)' : '1 (1.8 V)'}
          </button>
        ))}
      </div>
    </div>
  );
}

function slowest(sweeps: GateSweepsData, kind: GateKind, direction: 0 | 1): number {
  return Math.max(
    ...sweeps.gates[kind].transitions
      .filter((t) => t.outputSwitches && gateOutput(kind, t.to.A, t.to.B) === direction)
      .map((t) => t.delayPs ?? 0),
  );
}

function GateLab({ sweeps }: { sweeps: GateSweepsData }) {
  const [kind, setKind] = useState<GateKind>('nand2');
  const [a, setA] = useState(1);
  const [b, setB] = useState(1);
  const [lastPin, setLastPin] = useState<'A' | 'B'>('A');
  const gate = sweeps.gates[kind];
  const vdd = sweeps.vddV;

  const state = gate.static.find((s) => s.inputs.A === a && s.inputs.B === b) ?? gate.static[0];
  const transition =
    gate.transitions.find((t) => t.pin === lastPin && t.to.A === a && t.to.B === b) ?? gate.transitions[0];
  const y = gateOutput(kind, a, b);
  const nmos = gate.devices.filter((d) => d.type === 'nmos')[0];
  const pmos = gate.devices.filter((d) => d.type === 'pmos')[0];

  const flip = (pin: 'A' | 'B', v: number) => {
    if (pin === 'A') {
      if (v === a) return;
      setA(v);
    } else {
      if (v === b) return;
      setB(v);
    }
    setLastPin(pin);
  };

  return (
    <LabFrame
      title="Two inputs, four transistors"
      subtitle={`${gate.cell}: two NMOS ${nmos.widthUm} um wide, two PMOS ${pmos.widthUm} um wide, all ${nmos.lengthUm} um long`}
      provenance="Physics Simulation"
      provenanceDetail={`${simulatorName(sweeps)} simulation of the four transistors listed in the cell's transistor netlist, with the open SKY130 device models at the typical corner, 1.8 V, 25 C. Each input edge has a ${sweeps.inputSlewPs.toFixed(
        0,
      )} ps slew and the output drives ${sweeps.loadCapFf.toFixed(1)} fF, a grid point of the library's own delay table.`}
      headerRight={
        <div className="ds-segmented" role="radiogroup" aria-label="Gate">
          {(['nand2', 'nor2'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              className={`ds-segmented-item ${kind === k ? 'is-active' : ''}`}
              onClick={() => setKind(k)}
            >
              {k === 'nand2' ? 'NAND' : 'NOR'}
            </button>
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="border-b-[1.5px] border-ds-line bg-ds-draft p-4 lg:border-b-0 lg:border-r-[1.5px]">
          <GateSchematic kind={kind} a={a} b={b} outV={state.outV} vddV={vdd} />
          <div className="mt-2 space-y-2.5 rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
            <BitToggle name="A" value={a} onChange={(v) => flip('A', v)} />
            <BitToggle name="B" value={b} onChange={(v) => flip('B', v)} />
          </div>
        </div>

        <div className="p-4">
          <p className="px-1 text-[14px] font-semibold text-ds-ink">
            The edge you just made: input {transition.pin} goes {transition.from[transition.pin]} to{' '}
            {transition.to[transition.pin]}, with {transition.pin === 'A' ? 'B' : 'A'} held at{' '}
            {transition.pin === 'A' ? b : a}
          </p>
          <TransitionChart transition={transition} vddV={vdd} />
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Meter label="Output Y" value={`${y}  (${state.outV.toFixed(2)} V)`} highlight={y === 1} />
            <Meter
              label="Delay of this edge"
              value={transition.delayPs !== null ? `${transition.delayPs.toFixed(0)} ps` : 'No change'}
              detail={
                transition.libertyDelayPs !== null
                  ? `Library table: ${transition.libertyDelayPs.toFixed(0)} ps`
                  : 'The output was already there'
              }
            />
            <Meter
              label="Standby leakage"
              value={state.libertyLeakagePa !== null ? `${formatPa(state.libertyLeakagePa)} pA` : 'n/a'}
              detail="From the cell library, for this input state"
            />
          </div>

          <table className="mt-4 w-full border-collapse overflow-hidden rounded-[12px] text-center font-ds-mono text-[13px]">
            <caption className="mb-2 text-left font-ds-sans text-[14px] font-semibold text-ds-ink">
              Truth table of the {kind === 'nand2' ? 'NAND' : 'NOR'} gate
            </caption>
            <thead>
              <tr className="border-b-[1.5px] border-ds-line text-xs font-bold text-ds-muted">
                <th scope="col" className="px-3 py-2">A</th>
                <th scope="col" className="px-3 py-2">B</th>
                <th scope="col" className="px-3 py-2">Y</th>
                <th scope="col" className="px-3 py-2 text-left font-ds-sans font-semibold">Which network conducts</th>
              </tr>
            </thead>
            <tbody>
              {gate.static.map((s) => {
                const out = gateOutput(kind, s.inputs.A, s.inputs.B);
                const current = s.inputs.A === a && s.inputs.B === b;
                return (
                  <tr key={`${s.inputs.A}${s.inputs.B}`} className={`border-b border-ds-line ${current ? 'bg-ds-mint-tint font-bold text-ds-ink' : 'text-ds-ink-body'}`}>
                    <td className="px-3 py-2">{s.inputs.A}</td>
                    <td className="px-3 py-2">{s.inputs.B}</td>
                    <td className="px-3 py-2">{out}</td>
                    <td className="px-3 py-2 text-left font-ds-sans">
                      {out ? 'PMOS network pulls up' : 'NMOS network pulls down'}
                      {current && <span className="sr-only"> (current inputs)</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </LabFrame>
  );
}

function GateFindings({ sweeps, library }: { sweeps: GateSweepsData; library: CellLibraryData | null }) {
  const nandRise = slowest(sweeps, 'nand2', 1);
  const norRise = slowest(sweeps, 'nor2', 1);
  const nandFall = slowest(sweeps, 'nand2', 0);
  const norFall = slowest(sweeps, 'nor2', 0);
  const compared = [...sweeps.gates.nand2.transitions, ...sweeps.gates.nor2.transitions].filter(
    (t) => t.delayPs !== null && t.libertyDelayPs !== null,
  );
  const worstGap = Math.max(
    ...compared.map((t) => Math.abs((t.delayPs ?? 0) - (t.libertyDelayPs ?? 0)) / (t.libertyDelayPs ?? 1)),
  );
  const leaks = sweeps.gates.nand2.static
    .map((s) => s.libertyLeakagePa)
    .filter((v): v is number => v !== null);
  const leakMin = Math.min(...leaks);
  const leakMax = Math.max(...leaks);
  const riscv = library?.usage.find((u) => u.specimenId === 'riscv32i');

  return (
    <>
      <section className="mt-12">
        <SectionHeading>What the waveform is</SectionHeading>
        <p className={PROSE}>
          Each time you flip an input, the chart replays a real simulation of that exact change in the SKY130
          cell. When the output has to move, the delay is measured the way timing tools measure it: from the
          moment the input crosses half the supply voltage to the moment the output does.
        </p>
        <p className={PROSE}>
          The cell library records the same delay in a table, shown under each reading. The two were produced
          independently, the library from the foundry's characterization of the complete cell layout and this
          one from the bare transistor netlist, and they agree to within {Math.ceil(worstGap * 100)} percent.
          The last page of this topic covers how Liberty files store those delay tables for every gate in the library.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Why CMOS logic leans on NAND</SectionHeading>
        <p className={PROSE}>
          Switch the lab to NOR and compare. Its output falls quickly, in at most {norFall.toFixed(0)} ps,
          because either NMOS alone can pull it down. But it rises through two PMOS transistors in series, and
          the PMOS was already the weaker device. With identical transistor sizes the slowest rising edge takes{' '}
          {norRise.toFixed(0)} ps for the NOR against {nandRise.toFixed(0)} ps for the NAND.
        </p>
        <p className={PROSE}>
          The NAND puts its series stack on the NMOS side, where the stronger transistor can afford it: its
          slowest falling edge is still only {nandFall.toFixed(0)} ps. That asymmetry is the textbook reason
          CMOS designs favour NAND over NOR, and why NOR gates with many inputs are rare.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Standby current depends on the inputs</SectionHeading>
        <p className={PROSE}>
          A gate that is not switching still leaks, as the Transistors topic showed. How much depends on which
          of its transistors happen to be off. The library records the NAND's leakage separately for all four
          input states: {formatPa(leakMin)} pA with both inputs low, where two switched-off NMOS transistors
          sit in series, and {formatPa(leakMax)} pA with both high, where the leakage path is two switched-off
          PMOS transistors side by side. That is a spread of about {Math.round(leakMax / leakMin / 10) * 10}{' '}
          times, in a cell whose logic state is otherwise irrelevant to power. Power analysis can weight these
          per-state figures by how often each state occurs.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>From two gates to a library</SectionHeading>
        <p className={PROSE}>
          NAND alone is enough to build any logic function, and so is NOR. Real libraries still offer far
          more, because a dedicated cell for a common function is smaller and faster than the same function
          assembled from NANDs.
          {library
            ? ` The SKY130 library used in this course holds ${library.library.cellCount} cells of ${library.library.familyCount} different types, most of them in several sizes.`
            : ''}
          {riscv
            ? ` The largest design in this course, a small RISC-V processor core, is built from ${riscv.logicInstanceCount.toLocaleString(
                'en-US',
              )} of them, including ${riscv.counts.nand2_1} copies of the NAND gate you just operated.`
            : ''}
        </p>
        <p className={PROSE}>
          All of them only compute: the output follows the inputs, after a delay, and forgets them just as
          fast. The next page adds the one thing gates cannot do on their own, which is to remember.
        </p>
      </section>

      <RunItYourself
        summary="Simulate this NAND gate with ngspice and the open SKY130 models."
        intro="You need ngspice 36 or newer and git. The device models are about 700 MB on disk. Nothing here is specific to this course: it is the public SkyWater model library and a twelve-line circuit."
        steps={[
          {
            label: 'Fetch the SKY130 transistor models.',
            code: 'git clone --depth 1 https://github.com/google/skywater-pdk-libs-sky130_fd_pr sky130_fd_pr',
          },
          {
            label: 'Tell ngspice to read the models the way the foundry wrote them.',
            code: "printf 'set ngbehavior=hsa\\nset skywaterpdk\\n' > .spiceinit",
          },
          {
            label: 'Save this as nand2.cir. The four X lines are the four transistors of the cell.',
            code: `* NAND2 built from four SKY130 transistors
.lib "sky130_fd_pr/models/sky130.lib.spice" tt
XP0 y a vdd vdd sky130_fd_pr__pfet_01v8_hvt w=1.0 l=0.15
XP1 y b vdd vdd sky130_fd_pr__pfet_01v8_hvt w=1.0 l=0.15
XN0 y a mid 0 sky130_fd_pr__nfet_01v8 w=0.65 l=0.15
XN1 mid b 0 0 sky130_fd_pr__nfet_01v8 w=0.65 l=0.15
Vdd vdd 0 1.8
Vb b 0 1.8
Va a 0 PULSE(0 1.8 0.2n 0.09n 0.09n 0.6n 1.6n)
Cl y 0 9.13f
.control
tran 1p 1.6n
meas tran fall_delay trig v(a) val=0.9 rise=1 targ v(y) val=0.9 fall=1
meas tran rise_delay trig v(a) val=0.9 fall=1 targ v(y) val=0.9 rise=1
.endc
.end`,
          },
          { label: 'Run it.', code: 'ngspice -b nand2.cir' },
        ]}
        outro="The last two lines of output are the falling and rising delays, close to 69 ps and 97 ps. They are a few picoseconds quicker than the lab above, which also models the capacitance of each transistor's source and drain areas. Change w= on the PMOS lines, or the load on the Cl line, and run it again."
      />
    </>
  );
}

export function GatePairsPage({ completedChapters, onChapterCompleted }: GatesPageProps) {
  const { data: sweeps, error } = useGateSweeps();
  const { data: library } = useCellLibrary();
  return (
    <TopicShell
      topic={GATES_TOPIC}
      page={PAIRS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          An inverter flips one signal. Computing needs gates that combine signals: this and that, this or
          that. Every such gate follows one rule you already know from the inverter. A network of NMOS
          transistors can pull the output down to ground, a mirror-image network of PMOS transistors can pull
          it up to the supply, and for every combination of inputs exactly one of the two conducts.
        </p>
      }
    >
      <section className="mt-12">
        <SectionHeading>Series means and, parallel means or</SectionHeading>
        <p className={PROSE}>
          Put two NMOS transistors in series, one after the other, and the output reaches ground only if the
          first and the second are both on. Put them in parallel, side by side, and it reaches ground if
          either one is on. The PMOS network is always wired the opposite way round, in series where the NMOS
          are in parallel, so that it conducts in exactly the cases where the NMOS network does not.
        </p>
        <p className={PROSE}>
          Because NMOS transistors pull down, the natural CMOS gates invert. The series arrangement gives
          not-and, written NAND: the output is 0 only when both inputs are 1. The parallel arrangement gives
          not-or, written NOR: the output is 0 when either input is 1. A plain AND gate is a NAND followed by
          an inverter. Set the inputs below and watch which transistors conduct.
        </p>
      </section>

      {sweeps ? (
        <>
          <GateLab sweeps={sweeps} />
          <GateFindings sweeps={sweeps} library={library} />
        </>
      ) : (
        <LoadingNote error={error} what="SKY130 gate simulation data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(GATES_TOPIC.id, PAIRS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'nand3',
            prompt: 'A three-input NAND gate has its three NMOS transistors in series. How are its three PMOS transistors connected?',
            options: [
              { id: 'a', label: 'Also in series, so that all three must be on to pull the output up.' },
              { id: 'b', label: 'In parallel, so that any single input at 0 pulls the output up.' },
              { id: 'c', label: 'Two in series and one in parallel, to balance the rise and fall times.' },
            ],
            correctId: 'b',
            explanation:
              'The pull-up network is the mirror image of the pull-down network. Series NMOS conduct only when every input is 1, so the PMOS must conduct in every other case: any input at 0 is enough, which is a parallel connection.',
          },
          {
            id: 'nor-slow',
            prompt: 'Built from the same transistors, why does the output of a NOR gate rise more slowly than that of a NAND gate?',
            options: [
              { id: 'a', label: 'The NOR output has to charge a larger load capacitance.' },
              { id: 'b', label: 'The NOR pulls up through two PMOS transistors in series, and the PMOS is the weaker device to begin with.' },
              { id: 'c', label: 'The NOR gate needs both inputs to change before its output can move.' },
            ],
            correctId: 'b',
            explanation:
              'Two transistors in series deliver roughly half the current of one. The NAND puts its series stack on the stronger NMOS side; the NOR puts it on the PMOS side, where it hurts most.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  The flip-flop                                                           */
/* -------------------------------------------------------------------------- */

const SIGNAL_COLORS = {
  clk: INK.primary,
  d: ACCENTS.amberDeep,
  master: INK.skyLabel,
  q: ACCENTS.mintDeep,
} as const;

/* Moments worth stopping at. Times follow the data edges baked by eda/scripts/run_gate_sweeps.py. */
const STORY_MOMENTS: { tNs: number; title: string; text: string }[] = [
  {
    tNs: 0.5,
    title: 'D rises, clock low',
    text: 'The master latch is open, so it takes the new 1 in. The slave is shut. Q does not move.',
  },
  {
    tNs: 1.12,
    title: 'First rising edge',
    text: 'The master shuts with the 1 inside. The slave opens and passes it on. Q becomes 1 a moment after the edge.',
  },
  {
    tNs: 1.4,
    title: 'D falls, clock high',
    text: 'The master is shut. The change on D waits outside and Q is unaffected.',
  },
  {
    tNs: 2.0,
    title: 'Clock falls',
    text: 'The master opens and picks up the 0 that was waiting on D. The slave has just shut, so Q still shows 1.',
  },
  {
    tNs: 2.86,
    title: 'A pulse between edges',
    text: 'Q took the 0 at the second edge. Now D pulses high and back while the clock is high. The master never sees it.',
  },
  {
    tNs: 5.2,
    title: 'D dips and recovers',
    text: 'While the clock is low the master follows D down and back up. By the next edge D is 1 again, so Q stays 1.',
  },
];

function FlopStoryLab({ sweeps }: { sweeps: GateSweepsData }) {
  const story = sweeps.flop.story;
  const n = story.signals.clk.length;
  const [index, setIndex] = useState(Math.round(STORY_MOMENTS[0].tNs / story.stepNs));
  const [playing, setPlaying] = useState(false);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    const tick = (now: number) => {
      /* 1 ns of simulated time per second of wall clock */
      const advance = Math.max(1, Math.round(((now - last) / 1000) * (1 / story.stepNs)));
      last = now;
      setIndex((i) => {
        const next = i + advance;
        if (next >= n - 1) {
          setPlaying(false);
          return n - 1;
        }
        return next;
      });
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [playing, n, story.stepNs]);

  const xs = useMemo(() => Array.from({ length: n }, (_, i) => i * story.stepNs), [n, story.stepNs]);
  const t = index * story.stepNs;
  const half = sweeps.vddV / 2;
  const bit = (v: number) => (v > half ? 1 : 0);
  const clk = bit(story.signals.clk[index]);
  const d = bit(story.signals.d[index]);
  const master = bit(story.signals.master[index]);
  const q = bit(story.signals.q[index]);
  const highBands = story.risingEdgesNs.map((e) => ({
    x0: e,
    x1: Math.min(story.stopNs, e + story.periodNs / 2),
    fill: ACCENTS.mintTint,
  }));
  const moment = [...STORY_MOMENTS].reverse().find((m) => t >= m.tNs - 0.02);

  return (
    <LabFrame
      title="One bit crossing the clock edge"
      subtitle={`${sweeps.flop.cell}: ${sweeps.flop.transistorCount} transistors, clocked every ${story.periodNs} ns`}
      provenance="Physics Simulation"
      provenanceDetail={`${simulatorName(sweeps)} transient simulation of all ${sweeps.flop.transistorCount} transistors of ${sweeps.flop.cell}, with the open SKY130 device models at the typical corner, 1.8 V, 25 C, and ${sweeps.flop.loadCapFf.toFixed(
        1,
      )} fF on Q. The master trace is the voltage on the cell's internal master latch node.`}
    >
      <div className="border-b-[1.5px] border-ds-line p-4">
        <StripChart
          ariaLabel={`Simulated flip-flop waveforms over ${story.stopNs} nanoseconds: clock, data input D, the internal master latch node, and output Q. Q changes only shortly after each rising clock edge. The cursor is at ${t.toFixed(2)} nanoseconds.`}
          strips={[
            { label: 'CLK', sublabel: 'clock', color: SIGNAL_COLORS.clk, xs, ys: story.signals.clk },
            { label: 'D', sublabel: 'data in', color: SIGNAL_COLORS.d, xs, ys: story.signals.d },
            { label: 'M', sublabel: 'master node', color: SIGNAL_COLORS.master, xs, ys: story.signals.master },
            { label: 'Q', sublabel: 'output', color: SIGNAL_COLORS.q, xs, ys: story.signals.q },
          ]}
          xDomain={[0, story.stopNs]}
          vMax={sweeps.vddV * 1.06}
          xTicks={[0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6, 6.4]}
          xFormat={(v) => v.toFixed(1)}
          xLabel="Time (ns). Shaded spans: clock high."
          bands={highBands}
          edges={story.risingEdgesNs.map((x) => ({ x, label: 'rising edge' }))}
          cursorX={t}
        />
        <div className="mt-2 flex flex-wrap items-center gap-4 px-1">
          <button type="button" className="ds-btn ds-btn-compact" onClick={() => (index >= n - 1 ? (setIndex(0), setPlaying(true)) : setPlaying((p) => !p))}>
            {playing ? <Pause className="h-3.5 w-3.5" strokeWidth={2.2} /> : <Play className="h-3.5 w-3.5" strokeWidth={2.2} />}
            <span>{playing ? 'Pause' : index >= n - 1 ? 'Replay' : 'Play'}</span>
          </button>
          <label htmlFor="flop-time" className="sr-only">
            Time cursor
          </label>
          <input
            id="flop-time"
            type="range"
            min={0}
            max={n - 1}
            step={1}
            value={index}
            onChange={(e) => {
              setPlaying(false);
              setIndex(Number(e.target.value));
            }}
            aria-valuetext={`${t.toFixed(2)} nanoseconds`}
            className="ds-slider ds-slider-amber min-w-[240px] flex-1"
          />
          <span className="font-ds-mono text-[14px] font-bold tabular-nums text-ds-ink">{t.toFixed(2)} ns</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="border-b-[1.5px] border-ds-line bg-ds-draft p-4 lg:border-b-0 lg:border-r-[1.5px]">
          <FlopDiagram clk={clk} d={d} master={master} q={q} />
        </div>
        <div className="p-5">
          <p className="text-[14px] font-semibold text-ds-ink">Jump to a moment</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {STORY_MOMENTS.map((m) => (
              <button
                key={m.tNs}
                type="button"
                aria-pressed={moment === m}
                className="ds-mask-toggle"
                onClick={() => {
                  setPlaying(false);
                  setIndex(Math.round(m.tNs / story.stepNs));
                }}
              >
                {m.title}
              </button>
            ))}
          </div>
          <div className="ds-meter ds-meter-highlight mt-4" aria-live="polite">
            <div className="text-xs font-semibold text-ds-muted">{moment ? moment.title : 'Before the first data edge'}</div>
            <p className="mt-1 font-ds-sans text-[14.5px] leading-relaxed text-ds-ink">
              {moment ? moment.text : 'D is 0, the flip-flop holds 0, and the clock is low. Press Play or drag the cursor.'}
            </p>
          </div>
        </div>
      </div>
    </LabFrame>
  );
}

function FlopFindings({ sweeps, library }: { sweeps: GateSweepsData; library: CellLibraryData | null }) {
  const win = sweeps.flop.window;
  const flopCell = library?.cells.dfxtp_1;
  const nandCell = library?.cells.nand2_1;
  const riscv = library?.usage.find((u) => u.specimenId === 'riscv32i');
  return (
    <>
      <section className="mt-12">
        <SectionHeading>A loop that holds, a switch that lets go</SectionHeading>
        <p className={PROSE}>
          Connect two inverters in a ring and the pair holds a value for as long as it has power: a 1 on the
          first inverter's input makes a 0 on its output, which the second inverter turns back into the same
          1. That ring is the memory. To change what it holds, a clocked switch breaks the ring open and lets
          a new value in. The result is a latch. While its switch is open it is transparent, and its output
          follows its input like a wire. While shut, it holds.
        </p>
        <p className={PROSE}>
          A latch alone is awkward to design with, because for half of every clock cycle it lets changes
          straight through. The flip-flop fixes that with two latches in a row that are never open at the same
          time. The master is open while the clock is low and the slave while it is high.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>The contract</SectionHeading>
        <p className={PROSE}>
          Follow the M trace in the lab. While the clock is low, the master tracks every move of D, but the
          shut slave keeps those moves away from Q. At the rising edge the two swap roles: the master shuts
          with whatever it last saw, and the slave opens to pass exactly that value to Q. Then D can do what it
          likes for the rest of the cycle.
        </p>
        <p className={PROSE}>
          So a flip-flop makes one promise. Whatever value is on D at the rising clock edge appears on Q
          shortly afterwards, and stays there until the next rising edge. Designers call that delay
          clock-to-Q. In this simulation it is {win.rising.nominalClkToQPs?.toFixed(0)} ps when Q rises and{' '}
          {win.falling.nominalClkToQPs?.toFixed(0)} ps when it falls. The library lists{' '}
          {win.rising.libertyClkToQPs?.toFixed(0)} ps and {win.falling.libertyClkToQPs?.toFixed(0)} ps for the
          same conditions: it was characterized from the complete cell layout, including the wiring between
          the {sweeps.flop.transistorCount} transistors that this transistor-only simulation leaves out.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What a bit of memory costs</SectionHeading>
        <p className={PROSE}>
          A NAND gate is 4 transistors. This flip-flop is {sweeps.flop.transistorCount}
          {flopCell && nandCell
            ? `, and it occupies ${flopCell.lef.widthUm.toFixed(2)} um of a cell row where the NAND takes ${nandCell.lef.widthUm.toFixed(2)} um`
            : ''}
          . It is also where the clock comes in: every flip-flop has a clock pin, and all of them must see the
          edge at nearly the same moment.
          {riscv
            ? ` In the RISC-V core used as this course's largest design, ${riscv.flopCount.toLocaleString('en-US')} of the ${riscv.logicInstanceCount.toLocaleString(
                'en-US',
              )} cells are flip-flops, about one in ${Math.round(riscv.logicInstanceCount / riscv.flopCount)}.`
            : ''}
        </p>
        <p className={PROSE}>
          That split is how every digital design is organized. Flip-flops, also called registers or sequential
          cells, hold the state. Gates between them, the combinational logic, compute the next state from the
          current one. On each clock edge every flip-flop takes its new value at once, and the gates get one
          clock period to finish computing before the next edge.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/learn/timing/paths" className="ds-btn ds-btn-compact no-underline">
            <span>See flop-to-flop paths in Timing</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
      </section>
    </>
  );
}

export function GateFlipFlopPage({ completedChapters, onChapterCompleted }: GatesPageProps) {
  const { data: sweeps, error } = useGateSweeps();
  const { data: library } = useCellLibrary();
  return (
    <TopicShell
      topic={GATES_TOPIC}
      page={FLOP_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Gates compute, but they forget: the output changes as soon as the inputs do. A chip also has to
          hold a value perfectly still while the logic downstream works on it, and then replace it with a new
          one at a precise moment. The cell that does this is the flip-flop. It looks at its input only at
          the instant the clock rises, and ignores it the rest of the time.
        </p>
      }
    >
      {sweeps ? (
        <>
          <FlopStoryLab sweeps={sweeps} />
          <FlopFindings sweeps={sweeps} library={library} />
        </>
      ) : (
        <LoadingNote error={error} what="SKY130 flip-flop simulation data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(GATES_TOPIC.id, FLOP_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'pulse',
            prompt: 'Between two rising clock edges, D goes from 0 to 1 and back to 0. What does Q do?',
            options: [
              { id: 'a', label: 'It briefly shows the 1, then returns to 0.' },
              { id: 'b', label: 'Nothing. Only the value on D at a rising edge is captured.' },
              { id: 'c', label: 'It captures the 1, because the master latch saw it.' },
            ],
            correctId: 'b',
            explanation:
              'The master latch may follow the pulse while it is open, but the slave is shut for exactly that time. At the next rising edge D is 0 again, and that is the only value that reaches Q.',
          },
          {
            id: 'which-open',
            prompt: 'In this rising-edge flip-flop, which latch is open while the clock is low?',
            options: [
              { id: 'a', label: 'The master, so the next value is already waiting inside when the edge arrives.' },
              { id: 'b', label: 'The slave, so that Q can follow D until the edge.' },
              { id: 'c', label: 'Both, and both shut at the rising edge.' },
            ],
            correctId: 'a',
            explanation:
              'The master takes D in while the clock is low. At the rising edge it shuts and the slave opens, so Q changes once per cycle, right after the edge.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 03  Setup and hold                                                          */
/* -------------------------------------------------------------------------- */

function beforeAfter(ps: number): string {
  if (ps === 0) return 'exactly at the clock edge';
  return `${Math.abs(ps).toFixed(ps % 1 === 0 ? 0 : 1)} ps ${ps < 0 ? 'before' : 'after'} the clock edge`;
}

function CaptureLab({ sweeps }: { sweeps: GateSweepsData }) {
  const win = sweeps.flop.window;
  const [edge, setEdge] = useState<'rising' | 'falling'>('rising');
  const sweep: FlopWindowSweep = win[edge];
  const runs = sweep.runs;
  const defaultIndex = (s: FlopWindowSweep) => Math.max(0, s.runs.findIndex((r) => r.offsetPs >= -150));
  const [index, setIndex] = useState(() => defaultIndex(win.rising));
  const run = runs[Math.min(index, runs.length - 1)];
  const vdd = sweeps.vddV;

  const n = run.qCv.length;
  const xs = useMemo(() => Array.from({ length: n }, (_, i) => win.startPs + i * win.stepPs), [n, win.startPs, win.stepPs]);
  const x0 = xs[0];
  const x1 = xs[n - 1];
  const half = win.clockEdgeRampPs / 2;
  const oldV = edge === 'rising' ? 0 : vdd;
  const newV = edge === 'rising' ? vdd : 0;
  const nominal = sweep.nominalClkToQPs ?? 0;
  const stretch = run.clkToQPs !== null && nominal > 0 ? (run.clkToQPs / nominal - 1) * 100 : null;
  const inWindow =
    sweep.libertySetupPs !== null && sweep.libertyHoldPs !== null && run.offsetPs > -sweep.libertySetupPs && run.offsetPs < sweep.libertyHoldPs;

  return (
    <LabFrame
      title="Move the data edge toward the clock edge"
      subtitle={`${sweeps.flop.cell}: each position of the slider is a separate simulated capture`}
      provenance="Physics Simulation"
      provenanceDetail={`${simulatorName(sweeps)} transient simulations of ${sweeps.flop.cell}, ${runs.length} per data direction, each with the data edge at a different time relative to the clock edge. Clock and data edges have a ${sweeps.flop.edgeSlewPs.toFixed(
        0,
      )} ps slew and Q drives ${sweeps.flop.loadCapFf.toFixed(1)} fF, matching grid points of the library's own tables. The setup and hold markers are read from the SKY130 Liberty file.`}
      headerRight={
        <div className="ds-segmented" role="radiogroup" aria-label="Direction of the data edge">
          {(['rising', 'falling'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={edge === k}
              className={`ds-segmented-item ${edge === k ? 'is-active' : ''}`}
              onClick={() => {
                setEdge(k);
                setIndex(defaultIndex(win[k]));
              }}
            >
              {k === 'rising' ? 'D rises (0 to 1)' : 'D falls (1 to 0)'}
            </button>
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
        <div className="border-b-[1.5px] border-ds-line p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <StripChart
            width={640}
            ariaLabel={`Simulated capture with the data edge ${beforeAfter(run.offsetPs)}. ${
              run.captured ? `Q takes the new value ${run.clkToQPs?.toFixed(0)} picoseconds after the clock edge.` : 'Q keeps the old value: the new data was missed.'
            }`}
            strips={[
              { label: 'CLK', sublabel: 'clock', color: SIGNAL_COLORS.clk, xs: [x0, -half, half, x1], ys: [0, 0, vdd, vdd] },
              {
                label: 'D',
                sublabel: 'data in',
                color: SIGNAL_COLORS.d,
                xs: [x0, run.offsetPs - win.dataEdgeRampPs / 2, run.offsetPs + win.dataEdgeRampPs / 2, x1],
                ys: [oldV, oldV, newV, newV],
              },
              { label: 'M', sublabel: 'master node', color: SIGNAL_COLORS.master, xs, ys: run.masterCv.map((v) => v / 100) },
              { label: 'Q', sublabel: 'output', color: SIGNAL_COLORS.q, xs, ys: run.qCv.map((v) => v / 100) },
            ]}
            xDomain={[x0, x1]}
            vMax={vdd * 1.06}
            xTicks={[-300, -200, -100, 0, 100, 200, 300, 400, 500, 600, 700]}
            xFormat={(v) => (v > 0 ? `+${v}` : String(v))}
            xLabel="Time relative to the clock edge (ps)"
            edges={[{ x: 0, label: 'clock edge' }]}
          />
          <div className="mt-2 rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-3.5">
            <label htmlFor="data-arrival" className="flex flex-wrap items-baseline justify-between gap-3">
              <span className="text-[14px] font-semibold text-ds-ink">When the data edge arrives</span>
              <span className="font-ds-mono text-[14px] font-bold tabular-nums text-ds-ink">{beforeAfter(run.offsetPs)}</span>
            </label>
            <input
              id="data-arrival"
              type="range"
              min={0}
              max={runs.length - 1}
              step={1}
              value={Math.min(index, runs.length - 1)}
              onChange={(e) => setIndex(Number(e.target.value))}
              aria-valuetext={beforeAfter(run.offsetPs)}
              className="ds-slider ds-slider-amber mt-2.5 w-full"
            />
            <p className="mt-2 text-[13px] leading-snug text-ds-muted">
              Steps are {Math.abs(runs[1].offsetPs - runs[0].offsetPs).toFixed(0)} ps apart, and 2.5 ps apart near the point where the capture fails.
            </p>
          </div>
        </div>

        <div className="p-4">
          <ClkToQChart sweep={sweep} offsetPs={run.offsetPs} />
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Meter
              label="Outcome"
              value={run.captured ? 'New value captured' : 'Missed'}
              detail={run.captured ? `Q becomes ${edge === 'rising' ? 1 : 0}` : `Q keeps the old ${edge === 'rising' ? 0 : 1}`}
              highlight={run.captured && !inWindow}
            />
            <Meter
              label="Clock-to-Q delay"
              value={run.clkToQPs !== null ? `${run.clkToQPs.toFixed(0)} ps` : 'No transition'}
              detail={
                stretch !== null
                  ? stretch < 0.5
                    ? 'The normal delay for early data'
                    : `${stretch.toFixed(0)} percent slower than for early data`
                  : 'Q never moved'
              }
            />
            <Meter
              label="Library setup time"
              value={`${sweep.libertySetupPs?.toFixed(1)} ps`}
              detail={`This simulation: ${sweep.measuredSetupPs?.toFixed(1)} ps`}
            />
            <Meter
              label="Library hold time"
              value={`${sweep.libertyHoldPs?.toFixed(1)} ps`}
              detail={`This simulation: ${sweep.hold.measuredHoldPs?.toFixed(1)} ps`}
            />
          </div>
          <p className="mt-3 px-1 text-[13.5px] leading-relaxed text-ds-muted" aria-live="polite">
            {inWindow
              ? 'The data edge is inside the amber band, the window the library forbids. A timing tool would report a violation here whether or not this particular capture happens to succeed.'
              : run.captured
                ? 'The data edge is ahead of the amber band. The library treats this capture as safe.'
                : 'The data edge is past the amber band. The flip-flop safely keeps the old value, and the new one waits for the next clock edge.'}
          </p>
        </div>
      </div>
    </LabFrame>
  );
}

function CaptureFindings({ sweeps }: { sweeps: GateSweepsData }) {
  const rise = sweeps.flop.window.rising;
  const fall = sweeps.flop.window.falling;
  const captured = rise.runs.filter((r) => r.captured && r.clkToQPs !== null);
  const lastGood = captured[captured.length - 1];
  const nominal = rise.nominalClkToQPs ?? 0;
  const setup = rise.libertySetupPs ?? 0;
  const hold = rise.libertyHoldPs ?? 0;
  const holdSentence =
    hold < 0
      ? `Hold time is the earliest moment the data may start to change without disturbing the value being captured. For this cell it is negative: the data may already change ${Math.abs(hold).toFixed(1)} ps before the edge. In many cells it is positive, and the data must then stay still for a while after the edge.`
      : `Hold time is how long after the edge the data must stay still so that the value being captured is not disturbed: ${hold.toFixed(1)} ps for this cell.`;

  return (
    <>
      <section className="mt-12">
        <SectionHeading>A race inside the master latch</SectionHeading>
        <p className={PROSE}>
          Slide the data edge toward the clock edge. Far ahead of it, nothing changes: Q follows the clock
          after {nominal.toFixed(0)} ps every time. In the last few tens of picoseconds, the master latch
          starts to shut before the new value has settled inside it. Watch the M trace hesitate. It still
          settles, but late, and Q comes out late with it: {lastGood.clkToQPs?.toFixed(0)} ps when the data
          arrives {Math.abs(lastGood.offsetPs).toFixed(0)} ps before the edge. One step later the master falls
          back to the old value, and the new data is simply missed.
        </p>
        <p className={PROSE}>
          Neither outcome is acceptable in a working chip. A missed value is a wrong computation. A late Q is
          worse in a way, because it eats into the time the next stage of logic was counting on, without any
          warning.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Two lines drawn by the library</SectionHeading>
        <p className={PROSE}>
          The cell library does not describe that cliff. It records two safe distances from it, each defined
          as the point where the clock-to-Q delay has grown by 10 percent. Setup time is how long before the
          clock edge the data must be stable: {setup.toFixed(1)} ps for a rising data edge on this cell.{' '}
          {holdSentence}
        </p>
        <p className={PROSE}>
          The amber band on the chart is the window between the two, {(setup + hold).toFixed(1)} ps wide.
          Repeating the library's two experiments in this simulation gives {rise.measuredSetupPs?.toFixed(1)}{' '}
          ps and {rise.hold.measuredHoldPs?.toFixed(1)} ps. Now switch the lab to a falling data edge: the
          limits move to {fall.libertySetupPs?.toFixed(1)} ps and {fall.libertyHoldPs?.toFixed(1)} ps, because
          the cell's internal nodes are quicker to pull one way than the other. The library stores a small table for each
          direction, indexed by how sharp the clock and data edges are.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Why timing signoff starts here</SectionHeading>
        <p className={PROSE}>
          Every flip-flop in a design has these two deadlines on every clock edge. For setup, the slowest path
          of logic feeding the flip-flop must deliver its result one setup time before the next edge. That is
          what limits how fast the clock can run. For hold, the fastest path must not deliver the following
          value before the hold time of the current edge has passed. Slowing the clock does not help with
          that one, because both events belong to the same edge.
        </p>
        <p className={PROSE}>
          Static timing analysis is the bookkeeping that checks both deadlines for every flip-flop, using the
          delays of the gates and wires in between. The margin left over on each check is a single number
          called slack.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/learn/timing/setup-hold" className="ds-btn ds-btn-compact no-underline">
            <span>See setup and hold checked on a real path</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
      </section>

      <section className="mt-12">
        <SectionHeading>When the deadline cannot be kept</SectionHeading>
        <p className={PROSE}>
          Some signals have no relationship to the clock at all: a button press, or data arriving from a
          block that runs on a different clock. Sooner or later one of them changes inside the window, and the
          capturing flip-flop hesitates the way the M trace did above. That hesitation is called
          metastability. It cannot be prevented, so designers contain it, by passing such a signal through two
          flip-flops in a row and giving the first a whole clock cycle to make up its mind before anything
          else looks at the result. That pair is called a synchronizer.
        </p>
      </section>
    </>
  );
}

export function GateCaptureWindowPage({ completedChapters, onChapterCompleted }: GatesPageProps) {
  const { data: sweeps, error } = useGateSweeps();
  return (
    <TopicShell
      topic={GATES_TOPIC}
      page={WINDOW_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A flip-flop captures whatever is on its input at the clock edge. But the master latch needs a little
          time to take a value in before it shuts. Data that changes too close to the edge is caught halfway.
          How close is too close is the most consequential pair of numbers in a cell library, because all of
          timing signoff is built on them.
        </p>
      }
    >
      {sweeps ? (
        <>
          <CaptureLab sweeps={sweeps} />
          <CaptureFindings sweeps={sweeps} />
        </>
      ) : (
        <LoadingNote error={error} what="SKY130 flip-flop simulation data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(GATES_TOPIC.id, WINDOW_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'inside-window',
            prompt: 'A flip-flop has a library setup time of 50 ps. On one path the data settles 30 ps before the clock edge. What does a timing tool conclude?',
            options: [
              { id: 'a', label: 'The path passes, because the data did arrive before the clock edge.' },
              { id: 'b', label: 'The path fails setup by 20 ps, whether or not the silicon would happen to capture the value.' },
              { id: 'c', label: 'The path passes, but with a clock-to-Q delay 20 ps longer than usual.' },
            ],
            correctId: 'b',
            explanation:
              'Timing tools do not simulate the latch. They treat the library limit as a hard deadline, because inside the window the outcome is late at best and wrong at worst. Arriving 30 ps early against a 50 ps requirement is a 20 ps violation.',
          },
          {
            id: 'hold-clock',
            prompt: 'Why can a hold violation not be fixed by slowing down the clock?',
            options: [
              { id: 'a', label: 'Because hold compares the data and the clock around the same edge, so the clock period does not enter into it.' },
              { id: 'b', label: 'Because a slower clock makes the gates themselves slower.' },
              { id: 'c', label: 'Because hold violations are caused by leakage, which does not depend on the clock.' },
            ],
            correctId: 'a',
            explanation:
              'A hold problem means new data raced through fast logic and arrived while the flip-flop was still capturing the old value at the same clock edge. Stretching the time to the next edge changes nothing about that race.',
          },
        ]}
      />
    </TopicShell>
  );
}

