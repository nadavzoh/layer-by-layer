import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { LowPowerData, PowerDomainsData, SupplyData, VtData, VtRun } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import {
  CAPTION,
  Choice,
  HEAD_ROW,
  INLINE_LINK,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  LabPanel,
  NEXT_LINK,
  NUM,
  StepControls,
  StepPanel,
  Swatch,
  count,
  type StepText,
} from '../components/course/LabParts';
import { DOMAIN_SWATCHES, DomainMap, VT_FILLS, VtMap, type DomainView } from '../components/lowpower/PowerMaps';
import { SUPPLY_LINES, SupplyChart } from '../components/lowpower/PowerCharts';
import {
  CELLS_PAGE,
  DOMAINS_PAGE,
  FILES_PAGE,
  POWER_TOPIC,
  leakage,
  mw,
  percent,
  times,
  useLowPower,
  type PowerPageProps,
} from '../components/lowpower/shared';

const DL = 'mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line';
const DL_ROW = 'grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]';
const SMALL_NOTE = 'prose-measure mt-3 text-[14px] leading-relaxed text-ds-muted';

/* -------------------------------------------------------------------------- */
/* 02  Power gating and multiple supplies                                      */
/* -------------------------------------------------------------------------- */

const DOMAIN_STEPS: { id: DomainView; label: string }[] = [
  { id: 'domains', label: 'Two domains' },
  { id: 'isolation', label: 'Isolation' },
  { id: 'off', label: 'Switched off' },
];

function um2(box: [number, number, number, number]): number {
  return ((box[2] - box[0]) * (box[3] - box[1])) / 1e6;
}

function describeDomainStep(d: PowerDomainsData, view: DomainView): StepText {
  const c = d.counts;
  const totalLeak = d.leakageNw.block + d.leakageNw.isolation + d.leakageNw.wrapper;
  if (view === 'domains') {
    return {
      title: 'One design, two power domains',
      body: (
        <>
          <p>
            The design is the greatest common divisor block of the earlier topics inside a small wrapper that
            registers its results. A separate file, the power intent, says that the block is one power domain and
            everything else is another, and that the block's supply passes through a switch.
          </p>
          <p>
            The logic knows nothing of this. The floorplan does: the block's domain is given an area of its own,
            and the placer keeps every cell of the block inside it, because a switched supply needs its own power
            rails.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells in the block', value: count(c.block), detail: 'Can lose their supply', highlight: true },
        { label: 'Cells in the wrapper', value: count(c.wrapper), detail: 'Always on' },
        { label: "Block's area", value: `${count(Math.round(um2(d.regionNm)))} um2`, detail: `Of a ${d.dieNm[0] / 1000} by ${d.dieNm[1] / 1000} um die` },
        { label: 'Lines of logic changed', value: '0', detail: 'The intent is a separate file' },
      ],
    };
  }
  if (view === 'isolation') {
    return {
      title: 'A guard on every output',
      body: (
        <>
          <p>
            When the tool read the intent it added {c.isolation} cells that are in no line of the logic, one on
            each output of the block. Each is an AND gate with a second input named {d.pins.filter((p) => p.added).map((p) => p.name).slice(-1)[0]}. While
            that input is low the output is held at 0, whatever the block does.
          </p>
          <p>
            It also added two input pins to the design for the control signals. Something that stays on, a small
            power controller, must drive them in the right order.
          </p>
        </>
      ),
      meters: [
        { label: 'Isolation cells added', value: count(c.isolation), detail: `${d.isolated.length} outputs of the block`, highlight: true },
        { label: 'Cells', value: `${count(c.cellsBefore)} to ${count(c.cellsAfter)}`, detail: 'Before and after reading the intent' },
        { label: 'Pins of the design', value: `${c.portsBefore} to ${c.portsAfter}`, detail: d.pins.filter((p) => p.added).map((p) => p.name).join(' and ') },
        { label: 'One isolation cell', value: `${d.isolationCell.areaUm2.toFixed(2)} um2`, detail: 'A two-input AND' },
      ],
    };
  }
  return {
    title: 'What switching off saves, and what it costs',
    body: (
      <>
        <p>
          With the switch open the block uses nothing, not even leakage. Its outputs drift to no particular
          voltage, the isolation cells hide that from the wrapper, and its flip-flops forget what they held. On waking, the block must be reset or have its state restored.
        </p>
        <p>
          In this library at room temperature there is little to win: the whole block leaks{' '}
          {leakage(d.leakageNw.block)} against {mw(d.power.totalMw, 2)} when running. The technique earns its
          place on processes that leak far more, and in chips that spend most of their life waiting.
        </p>
      </>
    ),
    meters: [
      { label: 'Leakage in the block', value: leakage(d.leakageNw.block), detail: `${percent(d.leakageNw.block, totalLeak)} of the design's leakage`, highlight: true },
      { label: 'Leakage that remains', value: leakage(d.leakageNw.wrapper + d.leakageNw.isolation), detail: 'Wrapper and isolation cells' },
      { label: 'State kept in the block', value: 'None', detail: 'No retention cells here' },
      { label: 'Power when running', value: mw(d.power.totalMw, 2), detail: `Estimated at a ${d.clockNs} ns clock` },
    ],
  };
}

function DomainLab({ d }: { d: PowerDomainsData }) {
  const [index, setIndex] = useState(0);
  const step = DOMAIN_STEPS[index];
  const c = d.counts;
  const summary: Record<DomainView, string> = {
    domains: `A placed design, ${d.dieNm[0] / 1000} um wide. The right-hand part is a dashed rectangle holding the ${count(c.block)} cells of the block that can be switched off. The ${c.wrapper} always-on cells of the wrapper sit to its left.`,
    isolation: `The same layout with ${c.isolation} isolation cells highlighted inside the block's rectangle, and two added pins on the bottom edge named ${d.pins.filter((p) => p.added).map((p) => p.name).join(' and ')}.`,
    off: `The same layout with the block's cells faded to show the block switched off. The wrapper cells and the isolation cells remain.`,
  };
  return (
    <LabFrame
      title="A block that can be switched off"
      subtitle={`${d.design}: ${count(c.cellsAfter)} cells in two power domains, SKY130`}
      provenance="Flow Output"
      provenanceDetail={`Synthesised, given its power intent and placed with the open-source flow. The cells, their positions, the isolation cells and the added pins are read from that result, and leakage is the timer's figure at 25 C. The design stops at placement. The public SKY130 library has no power switch cell, so the switch exists only as a statement in the intent, no second supply rail is built, and the tool placed the isolation cells inside the block's area, where a finished design would have to feed them from the supply that stays on.`}
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={DOMAIN_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <DomainMap domains={d} view={step.id} summary={summary[step.id]} />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={DOMAIN_SWATCHES.wrapper}>Always-on cell</Swatch>
            <Swatch color={DOMAIN_SWATCHES.block}>Cell of the block</Swatch>
            {step.id !== 'domains' && <Swatch color={DOMAIN_SWATCHES.isolation}>Isolation cell or added pin</Swatch>}
            <Swatch color={DOMAIN_SWATCHES.region} dashed>
              Area of the switchable domain
            </Swatch>
          </div>
        </div>
        <StepPanel index={index} total={DOMAIN_STEPS.length} text={describeDomainStep(d, step.id)} />
      </div>
    </LabFrame>
  );
}

const GATING_PARTS: { part: string; text: string }[] = [
  {
    part: 'Power switches',
    text: 'Wide transistors between the supply that is always present and the rails of the block. One switch cannot carry a block, so hundreds of small switch cells are placed in columns through it or in a ring around it, and they are turned on a few at a time so that the rush of charge into the empty block does not pull the supply down for its neighbours.',
  },
  {
    part: 'Isolation cells',
    text: 'A wire that nothing drives settles between 0 and 1, and a gate with such an input conducts from supply to ground and passes nonsense on. Every signal leaving a block that can be off goes through a cell that forces it to a known value while the block sleeps.',
  },
  {
    part: 'Retention flip-flops',
    text: 'A flip-flop with a second small storage element on the supply that stays on. A save signal copies the value across before the switch opens and a restore signal copies it back. It is larger than an ordinary flip-flop, so only state that is expensive to rebuild gets one. The rest is reset on waking.',
  },
  {
    part: 'Always-on cells',
    text: 'A signal that must cross a sleeping area, such as the sleep signal itself, needs buffers that do not sleep. They are built with a second supply pin and tied to the permanent supply even though they sit among switched rails.',
  },
  {
    part: 'A power controller',
    text: 'A small state machine in logic that never sleeps. Going down it stops the clock, raises isolation, saves state and opens the switch. Coming up it does the same in reverse and waits for the supply to settle in between. Waking takes time and energy, so a block is only worth switching off if it will stay off long enough.',
  },
];

function SupplyLab({ supply }: { supply: SupplyData }) {
  const [selected, setSelected] = useState(1.2);
  const point = supply.points.find((p) => p.supplyV === selected) ?? supply.points[0];
  const nominal = supply.points.find((p) => p.supplyV === supply.nominalV) ?? supply.points[0];
  const options = supply.points.map((p) => ({ id: p.supplyV, label: `${p.supplyV.toFixed(2).replace(/0$/, '')} V` }));
  const square = (point.supplyV / supply.nominalV) ** 2;
  const below = point.supplyV < supply.nominalV;
  const ratio = (r: number) => (r >= 1 ? `${r.toFixed(r >= 10 ? 0 : 2)} times` : `${(r * 100).toFixed(r < 0.1 ? 1 : 0)}%`);
  const text: StepText =
    point.supplyV === supply.nominalV
      ? {
          title: 'The supply the library was built for',
          body: (
            <>
              <p>
                At {supply.nominalV} V the inverter of the Logic Gates topic, driving four copies of itself, switches
                in {point.delayPs.toFixed(0)} ps and takes {point.energyFj.toFixed(1)} fJ from the supply each time
                its output rises. Standing still it leaks {point.leakagePw.toFixed(2)} pW.
              </p>
              <p>Every other point on the chart is drawn as a ratio to these three numbers. Choose a lower supply.</p>
            </>
          ),
          meters: [
            { label: 'Delay', value: `${point.delayPs.toFixed(0)} ps`, highlight: true },
            { label: 'Energy to switch', value: `${point.energyFj.toFixed(1)} fJ` },
            { label: 'Leakage', value: `${point.leakagePw.toFixed(2)} pW` },
            { label: 'Supply', value: `${supply.nominalV} V`, detail: 'Nominal for SKY130' },
          ],
        }
      : {
          title: below ? 'Less energy, bought with speed' : 'More speed, bought with energy',
          body: below ? (
            <>
              <p>
                At {point.supplyV} V each switch takes {ratio(point.energyRatio)} of the energy it took at{' '}
                {supply.nominalV} V. The square of the voltage ratio is {(square * 100).toFixed(0)}%, so the simple
                rule is a good guide and the simulation comes in a little under it. Leakage falls further still.
              </p>
              <p>
                The price is delay, {ratio(point.delayRatio)} as long, and it grows faster the nearer the supply
                comes to the threshold of the transistors. A block that has time to spare can make this trade. A
                block on the critical path cannot.
              </p>
            </>
          ) : (
            <>
              <p>
                Above the nominal supply the inverter is a little faster, {ratio(point.delayRatio)} of the delay,
                and pays for it everywhere else: {ratio(point.energyRatio)} the energy for each switch and{' '}
                {ratio(point.leakageRatio)} the leakage.
              </p>
              <p>
                Raising the supply for a short burst of speed is a real technique, limited by heat and by how much
                voltage the thin gate insulator survives.
              </p>
            </>
          ),
          meters: [
            { label: 'Delay', value: `${point.delayPs.toFixed(0)} ps`, detail: `${ratio(point.delayRatio)} ${below ? 'as long' : 'of nominal'}`, highlight: true },
            { label: 'Energy to switch', value: `${point.energyFj.toFixed(1)} fJ`, detail: `${ratio(point.energyRatio)} of nominal` },
            { label: 'Leakage', value: `${point.leakagePw.toFixed(point.leakagePw < 0.1 ? 3 : 2)} pW`, detail: `${ratio(point.leakageRatio)} of nominal` },
            { label: 'Voltage ratio, squared', value: `${(square * 100).toFixed(0)}%`, detail: `${point.supplyV} V against ${supply.nominalV} V` },
          ],
        };
  return (
    <LabFrame
      title="One inverter at eight supply voltages"
      subtitle={`${supply.cell}, driving ${supply.fanout} copies of itself, ${supply.temperatureC} C`}
      provenance="Physics Simulation"
      provenanceDetail={`Simulated with ngspice on the SKY130 transistor models, typical devices. The measured inverter is the third in a chain of five, each loaded by ${supply.fanout} inverters, so its input has a realistic edge. Delay is the average of the rising and falling delay, energy is what the inverter draws from its own supply for one rise of its output, and leakage is the average of its two resting states. The netlist has no wiring, so delays are shorter than in a placed design. The nominal figures are ${nominal.delayPs.toFixed(1)} ps, ${nominal.energyFj.toFixed(2)} fJ and ${nominal.leakagePw.toFixed(3)} pW.`}
    >
      <div className={LAB_TOOLBAR}>
        <Choice label="Supply voltage" options={options} value={selected} onChange={setSelected} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <SupplyChart
              points={supply.points}
              selected={selected}
              nominal={supply.nominalV}
              summary={`A chart of three curves against supply voltage from ${supply.points[0].supplyV} to ${supply.points[supply.points.length - 1].supplyV} V, each as a ratio to its value at ${supply.nominalV} V on a scale of decades. ${SUPPLY_LINES.map((l) => `${l.label} runs from ${supply.points[0][l.id]} to ${supply.points[supply.points.length - 1][l.id]}`).join('. ')}.`}
            />
          </div>
          <p className="mt-2 px-2 text-[13px] leading-relaxed text-ds-muted">
            Each curve is drawn against its own value at {supply.nominalV} V. Every step up the vertical scale is
            ten times more.
          </p>
        </div>
        <LabPanel kicker={`${point.supplyV} V supply`} text={text} />
      </div>
    </LabFrame>
  );
}

function DomainFindings({ data }: { data: LowPowerData }) {
  const lib = data.domains.library;
  const shifter = lib.levelShifter;
  const rows: { kind: string; n: number; note: string }[] = [
    { kind: 'Clock gating cells', n: lib.clockGates, note: 'The cell of the previous page, in several strengths' },
    { kind: 'Isolation cells', n: lib.isolationCells, note: 'Hold an output at 0 or at 1 while a block sleeps' },
    { kind: 'Level shifters', n: lib.levelShifters, note: 'Carry a signal between two supply voltages' },
    { kind: 'Cells with a keep-alive supply pin', n: lib.keepAliveCells, note: 'Mostly buffers and inverters that stay on inside a switched area' },
    { kind: 'Power switches', n: lib.switchCells, note: 'None, which is why the first lab on this page stops where it does' },
  ];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>What switching a block off needs</SectionHeading>
        <p className={PROSE}>
          Stopping a clock stops the switching. It does nothing about leakage, the current that flows through
          transistors that are off. The only cure for leakage in a block that has nothing to do is to take its
          supply away, and that is power gating. The lab showed one of the parts it needs. There are five.
        </p>
        <dl className={DL}>
          {GATING_PARTS.map((p) => (
            <div key={p.part} className={DL_ROW}>
              <dt className="text-[15px] font-bold text-ds-ink">{p.part}</dt>
              <dd className="text-[15px] leading-relaxed text-ds-ink-body">{p.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-14">
        <SectionHeading>Lowering the supply instead of removing it</SectionHeading>
        <p className={PROSE}>
          A block that must keep working cannot be switched off, but it may not need full speed. The energy to
          charge a wire is its capacitance times the square of the supply voltage, so a modest cut in voltage is a
          large cut in power. The simulation below runs the smallest inverter of the library at eight supplies.
        </p>
        <div className="mt-6">
          <SupplyLab supply={data.supply} />
        </div>
      </section>

      <section className="mt-14">
        <SectionHeading>Two supplies on one chip</SectionHeading>
        <p className={PROSE}>
          Chips use that curve in two ways. Some give each block the lowest supply at which it still meets its
          timing, so a slow peripheral block runs at a lower voltage than the processor beside it. Others change
          the supply of one block while it runs, lowering voltage and clock frequency together when there is
          little to do. Either way two neighbouring blocks can be at different voltages, and a signal cannot
          simply cross between them: a 1 from the low side is not high enough to turn the receiving gate fully
          off, so it leaks and may be read wrongly.
        </p>
        <p className={PROSE}>
          The cell that sits on the boundary is a level shifter. It has two supply pins, one for each side. In the
          SKY130 library the smallest one, {shifter.name.replace('sky130_fd_sc_hd__', '')}, has supply pins{' '}
          {shifter.supplyPins.join(' and ')}, accepts inputs from {shifter.inputRangeV[0]} to{' '}
          {shifter.inputRangeV[1]} V, and takes {shifter.areaUm2} um2, {times(shifter.areaUm2, lib.inverterAreaUm2)}{' '}
          times the area of the inverter simulated above. Every signal that crosses pays that area and a gate or
          two of delay, which is a reason to draw domain boundaries where few signals cross.
        </p>
        <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[14px]">
            <caption className={CAPTION}>Cells for power management among the {count(lib.cells)} cells of the SKY130 library</caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-4 py-2.5">Kind of cell</th>
                <th scope="col" className="px-4 py-2.5 text-right">Cells</th>
                <th scope="col" className="px-4 py-2.5">What it is for</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {rows.map((r) => (
                <tr key={r.kind}>
                  <th scope="row" className="px-4 py-3 font-semibold text-ds-ink">{r.kind}</th>
                  <td className={NUM}>{r.n}</td>
                  <td className="px-4 py-3 text-ds-ink-body">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={SMALL_NOTE}>
          Counted from the Liberty file of the library by the attributes that mark each kind. The library has no
          retention flip-flop either.
        </p>
        <p className={PROSE}>
          For the tools, every one of these techniques multiplies work. Each domain needs its own rails in the
          floorplan and its own area in placement. Timing must hold for every combination of voltages the chip can
          be in, which is more corners. And a new class of mistake appears, a crossing with no isolation cell or no
          level shifter, which no logic simulation of the plain code will show. The power intent file exists so
          that every tool can check for it. The last page of this topic reads one.
        </p>
        <p className="mt-8">
          <Link to={`/learn/${POWER_TOPIC.id}/${CELLS_PAGE.slug}`} className={NEXT_LINK}>
            Next: {CELLS_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function PowerDomainsPage({ completedChapters, onChapterCompleted }: PowerPageProps) {
  const { data, error } = useLowPower();
  return (
    <TopicShell
      topic={POWER_TOPIC}
      page={DOMAINS_PAGE}
      completedChapters={completedChapters}
      lead="A block whose clock is stopped still leaks, and a block that runs slowly still pays full price for every switch. Both are fixed at the supply: take it away, or turn it down. Either one draws a border through the chip that every tool must then respect."
    >
      {data ? (
        <>
          <DomainLab d={data.domains} />
          <DomainFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="the power domain data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(POWER_TOPIC.id, DOMAINS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'isolation',
            prompt: 'Why does every output of a block that can be switched off pass through an isolation cell?',
            options: [
              { id: 'a', label: 'To make the outputs faster when the block wakes up.' },
              { id: 'b', label: 'With its supply gone the block drives nothing, and its outputs would settle between 0 and 1 and disturb the logic that is still on.' },
              { id: 'c', label: 'To keep the values of its flip-flops while it is off.' },
            ],
            correctId: 'b',
            explanation:
              'An input held between 0 and 1 makes a gate conduct from supply to ground and pass nonsense on. The isolation cell forces a known value. Keeping state is the job of retention flip-flops, a different cell.',
          },
          {
            id: 'supply',
            prompt: 'A block has plenty of time to spare in every clock cycle. What does running it from a lower supply voltage do?',
            options: [
              { id: 'a', label: 'It cuts the energy of every switch roughly with the square of the voltage, and leakage too, at the cost of slower gates.' },
              { id: 'b', label: 'It makes the block faster and cooler at once.' },
              { id: 'c', label: 'It only reduces leakage. Switching energy does not depend on the supply.' },
            ],
            correctId: 'a',
            explanation:
              'The simulated inverter used well under half the switching energy at two thirds of the supply, and took about three times as long to switch. A block with slack can afford that. Its signals then need level shifters where they meet logic at the full supply.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 03  Choosing fast or low-leakage cells                                      */
/* -------------------------------------------------------------------------- */

function describeRun(vt: VtData, run: VtRun): StepText {
  const base = vt.runs[0];
  const faster = `${((1 - run.minPeriodPs / base.minPeriodPs) * 100).toFixed(0)}%`;
  const swapped = run.cells - run.byFlavour.RVT;
  const mix = vt.flavours.map((f) => `${count(run.byFlavour[f.id])} ${f.id}`).join(', ');
  const meters = [
    { label: 'Shortest clock period', value: `${run.minPeriodPs.toFixed(0)} ps`, detail: `${count(Math.round(run.fmaxMhz))} MHz`, highlight: true },
    { label: 'Leakage', value: leakage(run.leakageNw), detail: run.id === 'rvt' ? 'The baseline' : `${times(run.leakageNw, base.leakageNw)} times regular only` },
    { label: 'Logic cells', value: count(run.cells), detail: mix },
    { label: 'Total power', value: `${run.powerMw.toFixed(2)} mW`, detail: 'Running, at the same clock' },
  ];
  if (run.id === 'rvt') {
    return {
      title: 'Regular cells only',
      body: (
        <>
          <p>
            The same small design as before, built on the ASAP7 kit with the regular flavour of every cell. This
            is the flavour with the highest threshold of the three: its transistors need the most gate voltage to
            turn on, so they are the slowest, and they shut off most firmly, so they leak the least.
          </p>
          <p>The other three builds change nothing but which flavours the tools may pick.</p>
        </>
      ),
      meters,
    };
  }
  if (run.id === 'mixed') {
    return {
      title: 'Fast cells only where they are needed',
      body: (
        <>
          <p>
            Offered all three, the tools built the design from regular cells and then swapped cells on the paths
            that failed timing for faster ones, stopping when the clock was met. {count(swapped)} of{' '}
            {count(run.cells)} cells were swapped, and only {run.byFlavour.SLVT} went to the leakiest flavour.
          </p>
          <p>
            The result is {faster} faster than regular only for {times(run.leakageNw, base.leakageNw)} times the
            leakage. This is how the choice is made in practice: path by path, by the tool, with the designer
            setting which flavours it may use and how many.
          </p>
        </>
      ),
      meters,
    };
  }
  const flavour = vt.flavours.find((f) => f.id === run.offered[0]) ?? vt.flavours[0];
  return {
    title: `${flavour.name} cells only`,
    body: (
      <>
        <p>
          Every cell is of the {flavour.name.toLowerCase()} flavour. The design is {faster} faster than with
          regular cells and leaks {times(run.leakageNw, base.leakageNw)} times as much.
        </p>
        <p>
          {run.id === 'lvt'
            ? 'Most of those cells are on paths that had time to spare with regular cells. They leak more and the design gains nothing from them.'
            : 'This is the fastest the kit can make this design, and the most wasteful: every cell pays the highest leakage, including the many that were never in a hurry.'}
        </p>
      </>
    ),
    meters,
  };
}

function VtLab({ vt }: { vt: VtData }) {
  const [id, setId] = useState<VtRun['id']>('rvt');
  const run = vt.runs.find((r) => r.id === id) ?? vt.runs[0];
  const options = vt.runs.map((r) => ({ id: r.id, label: r.label }));
  return (
    <LabFrame
      title="One design built from three flavours of cell"
      subtitle={`${vt.design} on ${vt.process}, four builds`}
      provenance="Flow Output"
      provenanceDetail={`Each build is a full run of the open-source flow on the ASAP7 kit, which is a predictive kit that no factory makes. Cell positions and flavours are read from the finished layouts, with filler and tap cells left out. All four are timed afterwards with the typical libraries at ${vt.corner.voltageV} V and ${vt.corner.temperatureC} C so that they can be compared. The flow itself aims at a ${vt.runs[0].clockPs} ps clock in a faster corner, which is why it stopped improving builds that this corner shows as slower than that.`}
    >
      <div className={LAB_TOOLBAR}>
        <Choice label="Cells offered to the tools" options={options} value={id} onChange={setId} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <VtMap
              run={run}
              summary={`The placed cells of the design on a die ${(run.dieNm[0] / 1000).toFixed(1)} um wide, coloured by flavour: ${vt.flavours.map((f) => `${run.byFlavour[f.id]} ${f.name.toLowerCase()}`).join(', ')}.`}
            />
          </div>
          <div className={LAB_LEGEND}>
            {vt.flavours.map((f, i) => (
              <Swatch key={f.id} color={VT_FILLS[i]}>
                {f.name} ({f.id})
              </Swatch>
            ))}
          </div>
        </div>
        <LabPanel kicker={`Build ${vt.runs.indexOf(run) + 1} of ${vt.runs.length}`} text={describeRun(vt, run)} />
      </div>
    </LabFrame>
  );
}

function CellFindings({ data }: { data: LowPowerData }) {
  const vt = data.vt;
  const base = vt.flavours[0].inverter;
  const sameArea = vt.flavours.every((f) => f.inverter.areaUm2 === base.areaUm2);
  return (
    <>
      <section className="mt-14">
        <SectionHeading>The same cell, three times</SectionHeading>
        <p className={PROSE}>
          The threshold of a transistor, met in the{' '}
          <Link to="/learn/transistors/switch" className={INLINE_LINK}>
            Transistors
          </Link>{' '}
          topic, is the gate voltage at which it starts to conduct. A factory can set it during manufacturing, and
          a modern process offers several settings. A lower threshold gives more current for the same gate voltage,
          so the gate switches faster. It also leaves the transistor less firmly off at 0 V, and leakage grows
          much faster than speed does.
        </p>
        <p className={PROSE}>
          The library carries every cell once for each setting. Here is the smallest inverter of ASAP7 in its
          three flavours, as its Liberty files describe it.
        </p>
        <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[14px]">
            <caption className={CAPTION}>
              One inverter in three threshold flavours, {vt.corner.voltageV} V, {vt.corner.temperatureC} C
            </caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-4 py-2.5">Flavour</th>
                <th scope="col" className="px-4 py-2.5">Cell</th>
                <th scope="col" className="px-4 py-2.5 text-right">Area</th>
                <th scope="col" className="px-4 py-2.5 text-right">Delay</th>
                <th scope="col" className="px-4 py-2.5 text-right">Leakage</th>
                <th scope="col" className="px-4 py-2.5 text-right">Against regular</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {vt.flavours.map((f) => (
                <tr key={f.id}>
                  <th scope="row" className="px-4 py-3 font-semibold text-ds-ink">
                    {f.name} <span className="font-ds-mono text-[13px] font-normal text-ds-muted">{f.id}</span>
                  </th>
                  <td className="px-4 py-3 font-ds-mono text-[13px] text-ds-ink-body">{f.inverter.cell}</td>
                  <td className={NUM}>{f.inverter.areaUm2.toFixed(3)} um2</td>
                  <td className={NUM}>{f.inverter.delayPs.toFixed(1)} ps</td>
                  <td className={NUM}>{count(Math.round(f.inverter.leakagePw))} pW</td>
                  <td className={NUM}>
                    {f.id === 'RVT'
                      ? 'baseline'
                      : `${((1 - f.inverter.delayPs / base.delayPs) * 100).toFixed(0)}% faster, ${times(f.inverter.leakagePw, base.leakagePw)}x leakage`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={SMALL_NOTE}>
          Delay is the average of the rising and falling delay in the library's table at a {base.slewPs} ps input
          edge and a {base.loadFf} fF load. Leakage is the library's figure for the cell at rest.
        </p>
        <p className={PROSE}>
          Each step down in threshold buys a modest gain in speed for about{' '}
          {Math.round(vt.flavours[1].inverter.leakagePw / base.leakagePw)} times the leakage.{' '}
          {sameArea
            ? 'The three cells have the same area and the same pins in the same places, so one can replace another in a finished layout without moving anything. That is what makes the swap cheap enough to do late.'
            : 'The three cells have the same pins, so one can replace another late in the flow.'}
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What the four builds show</SectionHeading>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[14px]">
            <caption className={CAPTION}>
              {vt.design} on {vt.process}, timed at the typical corner
            </caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-4 py-2.5">Cells offered</th>
                <th scope="col" className="px-4 py-2.5 text-right">Logic cells</th>
                {vt.flavours.map((f) => (
                  <th key={f.id} scope="col" className="px-4 py-2.5 text-right">{f.id}</th>
                ))}
                <th scope="col" className="px-4 py-2.5 text-right">Shortest period</th>
                <th scope="col" className="px-4 py-2.5 text-right">Total power</th>
                <th scope="col" className="px-4 py-2.5 text-right">Leakage</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {vt.runs.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="px-4 py-3 font-semibold text-ds-ink">{r.label}</th>
                  <td className={NUM}>{count(r.cells)}</td>
                  {vt.flavours.map((f) => (
                    <td key={f.id} className={NUM}>{count(r.byFlavour[f.id])}</td>
                  ))}
                  <td className={NUM}>{r.minPeriodPs.toFixed(0)} ps</td>
                  <td className={NUM}>{r.powerMw.toFixed(2)} mW</td>
                  <td className={NUM}>{leakage(r.leakageNw)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          Two things stand out. Leakage spans a factor of {times(vt.runs[2].leakageNw, vt.runs[0].leakageNw)} from
          the first row to the third, while total power hardly moves, because a design switching at full speed
          spends almost all its power on switching. Leakage is the bill for the hours a chip spends idle, and it rises steeply as a chip heats up. That is why
          it is managed separately and why reports give it its own column.
        </p>
        <p className={PROSE}>
          The other is that speed bought with threshold is bought cell by cell. A tool repairing timing can
          replace one cell on one failing path with its faster twin, and a tool recovering power can go the other
          way wherever a path has slack to give back. Teams watch the share of leaky cells in a block as a number
          of its own, often with a limit set for the whole chip.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Other choices of the same kind</SectionHeading>
        <p className={PROSE}>
          Threshold is one of several dials on a cell. Drive strength, met in{' '}
          <Link to="/learn/synthesis/mapping" className={INLINE_LINK}>
            Logic Synthesis
          </Link>
          , trades area and input load for speed. Some libraries also offer cells with slightly longer gates, which
          leak less for a small loss of speed, and cells of different heights. Every one of them multiplies the
          library: the same function in several strengths, each in several flavours. A leading-edge library holds
          thousands of cells for that reason, and the tools choose among them for every gate in the design.
        </p>
        <p className="mt-8">
          <Link to={`/learn/${POWER_TOPIC.id}/${FILES_PAGE.slug}`} className={NEXT_LINK}>
            Next: {FILES_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function PowerCellChoicePage({ completedChapters, onChapterCompleted }: PowerPageProps) {
  const { data, error } = useLowPower();
  return (
    <TopicShell
      topic={POWER_TOPIC}
      page={CELLS_PAGE}
      completedChapters={completedChapters}
      lead="A modern library offers every gate several times over: the same logic and the same outline, with transistors that are faster and leakier or slower and tighter. Choosing between them, cell by cell, is the cheapest power decision in the flow and one of the last to be made."
    >
      {data ? (
        <>
          <VtLab vt={data.vt} />
          <CellFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="the cell flavour data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(POWER_TOPIC.id, CELLS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'trade',
            prompt: 'What does a low-threshold flavour of a cell trade against the regular one?',
            options: [
              { id: 'a', label: 'It is larger, and faster for it.' },
              { id: 'b', label: 'It switches somewhat faster and leaks many times more, in the same outline.' },
              { id: 'c', label: 'It uses less power of every kind and is slower.' },
            ],
            correctId: 'b',
            explanation:
              'In the library read on this page each step down in threshold made the inverter somewhat faster and about ten times leakier, with no change in area. Speed is bought with leakage, not with space.',
          },
          {
            id: 'where',
            prompt: 'A block meets timing only when built entirely from the fastest flavour. What would a power-aware team try first?',
            options: [
              { id: 'a', label: 'Keep the fastest flavour everywhere, since timing is met.' },
              { id: 'b', label: 'Start from the regular flavour and let the tools swap in faster cells only on the paths that fail.' },
              { id: 'c', label: 'Lower the supply voltage of the block.' },
            ],
            correctId: 'b',
            explanation:
              'Most cells are not on a critical path and gain nothing from being fast. Offered all three flavours, the tools here kept most cells regular and the design leaked a fraction of what the all-fast build did.',
          },
        ]}
      />
    </TopicShell>
  );
}
