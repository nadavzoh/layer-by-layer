import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { GatingData, GatingVariant, LowPowerData, PowerTable } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import {
  INLINE_LINK,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  NEXT_LINK,
  StepControls,
  StepPanel,
  Swatch,
  count,
  type StepText,
} from '../components/course/LabParts';
import { FLOP_SWATCHES, FlopMap } from '../components/lowpower/PowerMaps';
import { BarList, type BarRow } from '../components/lowpower/PowerCharts';
import {
  DOMAINS_PAGE,
  GATING_PAGE,
  POWER_TOPIC,
  mw,
  percent,
  useLowPower,
  variant,
  type PowerPageProps,
} from '../components/lowpower/shared';

const DL = 'mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line';
const DL_ROW = 'grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]';

/* -------------------------------------------------------------------------- */
/* 01  Clock gating                                                            */
/* -------------------------------------------------------------------------- */

type GatingStep = 'plain' | 'gated' | 'result';

const GATING_STEPS: { id: GatingStep; label: string }[] = [
  { id: 'plain', label: 'Every cycle' },
  { id: 'gated', label: 'Gated' },
  { id: 'result', label: 'The saving' },
];

/** The names the power report gives its groups, in the words of this page. */
const GROUP_LABEL: Record<string, string> = {
  Sequential: 'Flip-flops',
  Clock: 'Clock network',
  Combinational: 'Logic gates',
};

function group(power: PowerTable, name: string): number {
  return power.groups.find((g) => g.name === name)?.totalMw ?? 0;
}

function saving(before: number, after: number): string {
  return `${((1 - after / before) * 100).toFixed(0)}%`;
}

function describeGatingStep(g: GatingData, step: GatingStep): StepText {
  const [plain, gated] = g.variants;
  const enableFlops = plain.flopCells[0][1];
  const registers = gated.gateGroups.filter((x) => x.flops === 32).length;
  if (step === 'plain') {
    return {
      title: 'Every flip-flop is clocked on every cycle',
      body: (
        <>
          <p>
            This is the processor core of the earlier topics with only its {count(plain.flops)} flip-flops drawn.{' '}
            {count(enableFlops)} of them are its {registers} registers of 32 bits. An instruction writes one
            register at most, so on any cycle at least {registers - 1} registers keep what they hold.
          </p>
          <p>
            They are built from enable flip-flops: each has a switch in front that feeds its own output back in
            unless its enable is high. The clock still arrives, and the flip-flop still does all the work of
            capturing a value it already had.
          </p>
        </>
      ),
      meters: [
        { label: 'Power of the core', value: mw(plain.power.totalMw), detail: `At a ${plain.clockNs} ns clock`, highlight: true },
        { label: 'Used in flip-flops', value: mw(group(plain.power, 'Sequential'), 2), detail: percent(group(plain.power, 'Sequential'), plain.power.totalMw) },
        { label: 'Used in the clock network', value: mw(group(plain.power, 'Clock'), 2), detail: percent(group(plain.power, 'Clock'), plain.power.totalMw) },
        { label: 'Used in logic gates', value: mw(group(plain.power, 'Combinational'), 2), detail: percent(group(plain.power, 'Combinational'), plain.power.totalMw) },
      ],
    };
  }
  if (step === 'gated') {
    return {
      title: 'A gate in the clock of each register',
      body: (
        <>
          <p>
            Asked to, synthesis looks for flip-flops that share a clock and an enable. It replaces each group
            with plain flip-flops and one clock gating cell, which passes the clock on only while the enable is
            high. It found {gated.gatesAtSynthesis} groups here: the {registers} registers and{' '}
            {gated.gatedFlops - registers * 32} bits of the program counter.
          </p>
          {gated.split && (
            <p>
              The clock tree builder then split {gated.split.from} of those gates into {count(gated.split.into)}{' '}
              copies, one beside each small cluster of flip-flops, so that no gate drives a long wire. Every
              amber mark is one copy.
            </p>
          )}
        </>
      ),
      meters: [
        { label: 'Flip-flops behind a gate', value: count(gated.gatedFlops), detail: `Of ${count(gated.flops)}`, highlight: true },
        { label: 'Clock gates from synthesis', value: count(gated.gatesAtSynthesis), detail: 'One for each shared enable' },
        { label: 'Clock gates in the layout', value: count(gated.gateCells), detail: 'After the clock tree was built' },
        { label: 'One flip-flop', value: `${g.cellAreasUm2.edfxtp_1.toFixed(1)} to ${g.cellAreasUm2.dfxtp_1.toFixed(1)} um2`, detail: 'Without its enable switch' },
      ],
    };
  }
  return {
    title: 'What it saved, and what it cost',
    body: (
      <>
        <p>
          The flip-flops now use {mw(group(gated.power, 'Sequential'), 2)} where they used{' '}
          {mw(group(plain.power, 'Sequential'), 2)}. The clock network uses more than before: the gates are part
          of it, there are {count(gated.gateCells)} of them, and the tree above them still switches on every
          cycle. Together the core uses {saving(plain.power.totalMw, gated.power.totalMw)} less.
        </p>
        <p>
          The price is {count(gated.cells - plain.cells)} more cells,{' '}
          {((gated.cellAreaUm2 / plain.cellAreaUm2 - 1) * 100).toFixed(0)}% more cell area and{' '}
          {((gated.wireUm / plain.wireUm - 1) * 100).toFixed(0)}% more wire. The shortest clock period the core can
          run at went from {plain.minPeriodNs} to {gated.minPeriodNs} ns, so speed was not part of the price here.
        </p>
      </>
    ),
    meters: [
      { label: 'Power of the core', value: `${plain.power.totalMw.toFixed(1)} to ${mw(gated.power.totalMw)}`, detail: `${saving(plain.power.totalMw, gated.power.totalMw)} less`, highlight: true },
      { label: 'Flip-flops', value: `${group(plain.power, 'Sequential').toFixed(2)} to ${mw(group(gated.power, 'Sequential'), 2)}` },
      { label: 'Clock network', value: `${group(plain.power, 'Clock').toFixed(2)} to ${mw(group(gated.power, 'Clock'), 2)}`, detail: `${mw(gated.gatePowerMw, 2)} of it in the gates` },
      { label: 'Cells', value: `${count(plain.cells)} to ${count(gated.cells)}`, detail: `${count(plain.cellAreaUm2)} to ${count(gated.cellAreaUm2)} um2` },
    ],
  };
}

function powerRows(g: GatingData, step: GatingStep): BarRow[] {
  const [plain, gated] = g.variants;
  const names = ['Sequential', 'Clock', 'Combinational'];
  if (step === 'result') {
    return names.flatMap((name) => [
      { label: GROUP_LABEL[name], sub: 'before', value: group(plain.power, name), text: mw(group(plain.power, name), 2), baseline: true },
      { label: GROUP_LABEL[name], sub: 'with clock gating', value: group(gated.power, name), text: mw(group(gated.power, name), 2) },
    ]);
  }
  const v = step === 'plain' ? plain : gated;
  return names.map((name) => ({ label: GROUP_LABEL[name], value: group(v.power, name), text: mw(group(v.power, name), 2) }));
}

function GatingLab({ g }: { g: GatingData }) {
  const [index, setIndex] = useState(0);
  const step = GATING_STEPS[index];
  const [plain, gated] = g.variants;
  const layout: GatingVariant = step.id === 'plain' ? plain : gated;
  const top = Math.max(...g.variants.flatMap((v) => v.power.groups.map((x) => x.totalMw)));
  const summary =
    step.id === 'plain'
      ? `The ${count(plain.flops)} flip-flops of the core on a die ${(plain.dieNm[0] / 1000).toFixed(0)} um wide, spread across the whole die and all marked as clocked on every cycle.`
      : `The ${count(gated.flops)} flip-flops of the core built with clock gating, on a die ${(gated.dieNm[0] / 1000).toFixed(0)} um wide. ${count(gated.gatedFlops)} are marked as waiting behind a clock gate, ${count(gated.flops - gated.gatedFlops)} as clocked on every cycle, and ${count(gated.gateCells)} clock gating cells are scattered among them.`;
  return (
    <LabFrame
      title="The flip-flops of a processor core, with and without clock gating"
      subtitle={`${g.design}: ${count(plain.flops)} flip-flops, SKY130, built twice`}
      provenance="Flow Output"
      provenanceDetail={`Two complete runs of the open-source flow on the same code, the second with clock gate insertion switched on in synthesis. Positions, cell counts, area, wire length and timing are read from the finished layouts. Power is the timer's estimate for each layout with its extracted wiring, at ${plain.clockNs} ns, typical conditions, with no recorded activity: it assumes every input changes on one cycle in ten and works out the rest, which is discussed under the lab.`}
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={GATING_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <FlopMap layout={layout} summary={summary} />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={FLOP_SWATCHES.clocked}>Flip-flop clocked on every cycle</Swatch>
            {step.id !== 'plain' && <Swatch color={FLOP_SWATCHES.waiting}>Flip-flop behind a clock gate</Swatch>}
            {step.id !== 'plain' && <Swatch color={FLOP_SWATCHES.gate}>Clock gating cell</Swatch>}
          </div>
          <div className="mt-4">
            <BarList title="Where the power goes" rows={powerRows(g, step.id)} max={top} labelWidth={132} />
          </div>
        </div>
        <StepPanel index={index} total={GATING_STEPS.length} text={describeGatingStep(g, step.id)} />
      </div>
    </LabFrame>
  );
}

function GatingFindings({ data }: { data: LowPowerData }) {
  const plain = variant(data, 'plain');
  const gated = variant(data, 'gated');
  const internal = plain.power.groups.reduce((s, x) => s + x.internalMw, 0);
  const switching = plain.power.groups.reduce((s, x) => s + x.switchingMw, 0);
  const typical = gated.gateGroups.filter((x) => !x.constant && x.flops === 32);
  const share = typical.length ? Math.max(...typical.map((x) => x.share)) : 0;
  const never = gated.gateGroups.find((x) => x.constant);
  const whatIf = gated.whatIf;
  const kinds: { kind: string; value: string; text: string }[] = [
    {
      kind: 'Switching power',
      value: `${mw(switching, 2)}, ${percent(switching, plain.power.totalMw)}`,
      text: 'Charging and discharging the wires and the gate inputs they lead to. For one wire it is the share of cycles on which it changes, times its capacitance, times the supply voltage squared, times the clock frequency. Every term is a lever: this page pulls the first, the next page the third.',
    },
    {
      kind: 'Internal power',
      value: `${mw(internal, 2)}, ${percent(internal, plain.power.totalMw)}`,
      text: 'What a cell uses inside itself when one of its pins changes: its own small wires, and a brief current straight from supply to ground while both halves of a gate conduct. A flip-flop uses it on every clock edge, whether or not its data changed. The library gives the amounts in tables, like delays.',
    },
    {
      kind: 'Leakage power',
      value: `${plain.power.leakageNw.toFixed(0)} nW`,
      text: 'Current through transistors that are switched off. It flows whenever the supply is on, clock or no clock. In this old process at room temperature it is a millionth of the total. On a modern process it is not, and the third page of this topic is about it.',
    },
  ];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Three kinds of power</SectionHeading>
        <p className={PROSE}>
          A power report splits its total three ways. The figures here are for the core as first built, from the
          same report the lab draws.
        </p>
        <dl className={DL}>
          {kinds.map((k) => (
            <div key={k.kind} className={DL_ROW}>
              <dt className="text-[15px] font-bold text-ds-ink">
                {k.kind}
                <span className="mt-1 block font-ds-mono text-[13px] font-normal text-ds-muted">{k.value}</span>
              </dt>
              <dd className="text-[15px] leading-relaxed text-ds-ink-body">{k.text}</dd>
            </div>
          ))}
        </dl>
        <p className={PROSE}>
          The clock is the busiest signal on any chip. It changes twice in every cycle, where a typical data wire
          changes once in several, and it reaches every flip-flop. That is why the clock network and the clock
          pins of the flip-flops together took {percent(group(plain.power, 'Clock') + group(plain.power, 'Sequential'), plain.power.totalMw)}{' '}
          of this core's power, and why stopping the clock is the first technique anyone reaches for.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Inside a clock gate</SectionHeading>
        <p className={PROSE}>
          An AND gate would do the logic: clock and enable in, gated clock out. It would also be dangerous. If the
          enable changed while the clock was high, the output would rise or fall in the middle of a cycle, and
          the flip-flops behind it would see a clock edge that was never meant. So the cell holds the enable in
          a latch that only listens while the clock is low, and by the time the clock rises the decision is
          fixed for the whole pulse. The{' '}
          <Link to="/learn/gates/flip-flop" className={INLINE_LINK}>
            Logic Gates
          </Link>{' '}
          topic built a flip-flop from two such latches.
        </p>
        <p className={PROSE}>
          The library sells the latch and the AND as one cell, here {data.gating.cellAreasUm2.dlclkp_1.toFixed(1)} um2,
          a little smaller than a flip-flop. The cell brings a timing check with it: the enable must settle before
          the clock rises, exactly as data must at a flip-flop, and a timing report lists these as clock gating
          checks. The gate also sits in the clock path, so its delay is part of what the clock tree has to
          balance.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What the estimate rests on</SectionHeading>
        <p className={PROSE}>
          A power figure is only as good as the activity behind it: how often each wire is assumed to change. No
          program was run here. The timer was left to its default, every input changing on one cycle in ten, and
          from that it worked out that each register's enable is high on {(share * 100).toFixed(2)}% of cycles. A real
          program writes some register on most cycles, which is nearer one cycle in {gated.gateGroups.filter((x) => x.flops === 32).length}{' '}
          for each.
          {whatIf &&
            ` With every enable set to that, the same layout comes to ${mw(whatIf.power.totalMw)} where the default gave ${mw(gated.power.totalMw)}. The saving survives, and the number moved.`}
        </p>
        <p className={PROSE}>
          That is why teams record activity from a simulation of real software and hand the file to the power
          tool, and why two power numbers for one block often disagree: they were made with different activity.
          {never &&
            ` One gate here needs no estimate. Its enable is tied to 0, so its ${never.flops} flip-flops never see a clock edge. It is register zero, which this processor defines as always zero and its code never writes.`}
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Where the gate goes</SectionHeading>
        <p className={PROSE}>
          The gates in this layout ended up at the very bottom of the clock tree, a step from the flip-flops.
          Everything above them, the trunk and the branches, runs all the time, which is why the clock network
          did not get cheaper. A gate placed higher switches off the branch below it as well, buffers and wire
          included, and saves more. It is also harder to time, because its enable must arrive that much earlier.
        </p>
        <p className={PROSE}>
          The largest savings are not found by a tool at all. A designer who knows that a whole block is idle in
          some mode writes one gate for its entire clock into the code. Tools add the fine-grained gates
          underneath, as here. And every gate, at either level, leaves the leakage of the idle logic untouched.
          That takes a different technique.
        </p>
        <p className="mt-8">
          <Link to={`/learn/${POWER_TOPIC.id}/${DOMAINS_PAGE.slug}`} className={NEXT_LINK}>
            Next: {DOMAINS_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function PowerGatingClockPage({ completedChapters, onChapterCompleted }: PowerPageProps) {
  const { data, error } = useLowPower();
  return (
    <TopicShell
      topic={POWER_TOPIC}
      page={GATING_PAGE}
      completedChapters={completedChapters}
      lead="Most of the power in a digital block is spent moving signals that did not need to move, and the clock moves more than anything. The oldest low-power technique is to stop the clock wherever nothing is going to change."
    >
      {data ? (
        <>
          <GatingLab g={data.gating} />
          <GatingFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="the clock gating data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(POWER_TOPIC.id, GATING_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'why-latch',
            prompt: 'Why does a clock gating cell contain a latch, and not only an AND gate?',
            options: [
              { id: 'a', label: 'The latch stores the data while the clock is stopped.' },
              { id: 'b', label: 'The latch keeps the enable steady while the clock is high, so the gated clock never changes in the middle of a pulse.' },
              { id: 'c', label: 'The latch makes the gated clock faster.' },
            ],
            correctId: 'b',
            explanation:
              'A change of the enable while the clock is high would cut a pulse short or start one late, and flip-flops would see an edge that was never meant. The latch only lets the enable through while the clock is low.',
          },
          {
            id: 'activity',
            prompt: 'Two engineers report different power for the same finished block. What is the first thing to compare?',
            options: [
              { id: 'a', label: 'The activity each of them gave the tool: a default guess, or a recording from a simulation, and of which software.' },
              { id: 'b', label: 'The number of wiring layers.' },
              { id: 'c', label: 'The order in which the cells are listed in the netlist.' },
            ],
            correctId: 'a',
            explanation:
              'Switching and internal power both scale with how often signals change. On this page the same layout came to two different totals when only the assumed activity of the enables was changed.',
          },
        ]}
      />
    </TopicShell>
  );
}
