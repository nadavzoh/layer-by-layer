import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { FaultCount, FaultPoint, TestData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { DeepDive } from '../components/course/TopicElements';
import { Choice, LAB_GRID, LAB_LEGEND, LAB_STAGE, LAB_TOOLBAR, LabPanel, NEXT_LINK, Swatch, count, type StepText } from '../components/course/LabParts';
import { CIRCUIT_SWATCHES, FAULT_SITES, FaultCircuit, PATTERNS, simulate, type Fault, type FaultSite } from '../components/test/FaultCircuit';
import { CoverageChart, type CoverageSeries } from '../components/test/CoverageChart';
import { SCAN_PAGE, TEST_TOPIC, WHY_PAGE, share, useTest, type TestPageProps } from '../components/test/shared';

/* -------------------------------------------------------------------------- */
/* 01  Why every chip is tested                                                */
/* -------------------------------------------------------------------------- */

function wireValue(values: ReturnType<typeof simulate>, site: FaultSite): number {
  return site === 'pin' ? values.pin : site === 'gate' ? values.gate : values.y;
}

function describeDefect(a: number, b: number, c: number, fault: Fault, exposing: number): StepText {
  const good = simulate(a, b, c);
  const bad = simulate(a, b, c, fault);
  const name = FAULT_SITES.find((s) => s.id === fault.site)?.name ?? 'the wire';
  const wanted = wireValue(good, fault.site);
  const meters = [
    { label: 'Patterns that expose it', value: `${exposing} of ${PATTERNS.length}`, detail: 'Marked in the row of patterns', highlight: true },
    { label: 'The wire should carry', value: String(wanted), detail: `It is held at ${fault.stuck}` },
    { label: 'A good chip answers', value: `Y = ${good.y}` },
    { label: 'This chip answers', value: `Y = ${bad.y}`, detail: good.y === bad.y ? 'The same: it passes' : 'Different: it is rejected' },
  ];
  if (wanted === fault.stuck) {
    return {
      title: 'This pattern cannot see the defect',
      body: (
        <>
          <p>
            For this pattern a good chip puts a {fault.stuck} on {name} anyway. Holding it at {fault.stuck}{' '}
            changes nothing, the chip gives the right answer, and it passes.
          </p>
          <p>
            To expose a wire held at {fault.stuck}, a pattern first has to try to drive it to {1 - fault.stuck}.
          </p>
        </>
      ),
      meters,
    };
  }
  if (good.y === bad.y) {
    const stoppedAtGate = fault.site === 'pin' && good.gate === bad.gate;
    return {
      title: 'The wire is wrong, and the output hides it',
      body: (
        <>
          <p>
            The wire should carry a {wanted} and carries a {fault.stuck}.{' '}
            {stoppedAtGate
              ? 'But B is 0, so the top AND gate gives 0 whatever arrives on its other input. The wrong value stops at that gate.'
              : 'But another AND gate already gives the OR gate a 1, so the output is 1 either way. The wrong value stops at the OR gate.'}
          </p>
          <p>
            A wrong value that no output shows is invisible to a tester. The pattern has to drive the wire the
            other way and also clear a path for the difference to reach an output.
          </p>
        </>
      ),
      meters,
    };
  }
  return {
    title: 'This pattern exposes the defect',
    body: (
      <>
        <p>
          A good chip answers {good.y} and this chip answers {bad.y}. The tester knows the right answer to every
          pattern it applies, sees the difference and rejects the chip.
        </p>
        <p>
          It took two things. The pattern drove the wire to {wanted}, the value the defect cannot give. And every
          other gate on the way stood aside, so that the wrong value alone decided the output.
        </p>
      </>
    ),
    meters,
  };
}

function DefectLab() {
  const [site, setSite] = useState<FaultSite>('gate');
  const [stuck, setStuck] = useState<0 | 1>(0);
  const [pattern, setPattern] = useState(7);
  const fault: Fault = { site, stuck };
  const [a, b, c] = PATTERNS[pattern];
  const exposes = PATTERNS.map(([x, y, z]) => simulate(x, y, z).y !== simulate(x, y, z, fault).y);
  const exposing = exposes.filter(Boolean).length;
  const good = simulate(a, b, c);
  const bad = simulate(a, b, c, fault);
  const siteName = FAULT_SITES.find((s) => s.id === site)?.name ?? 'a wire';
  return (
    <LabFrame
      title="A defect in a circuit small enough to test by hand"
      subtitle="Three AND gates and an OR gate: the output is 1 when at least two inputs are 1"
      provenance="Educational Model"
      provenanceDetail="A circuit drawn for this page. Its values are computed in the browser from the four gates, with one wire forced to the chosen value. A real defect is a short, a break or a weak transistor. Holding a wire at 0 or at 1 is the standard simplification of it."
    >
      <div className={LAB_TOOLBAR}>
        <span className="text-[13px] font-semibold text-ds-ink">Defect on</span>
        <Choice label="Wire with the defect" options={FAULT_SITES.map((s) => ({ id: s.id, label: s.label }))} value={site} onChange={setSite} />
        <Choice
          label="Value the wire is held at"
          options={[
            { id: 0, label: 'Held at 0' },
            { id: 1, label: 'Held at 1' },
          ]}
          value={stuck}
          onChange={(v) => setStuck(v as 0 | 1)}
        />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <FaultCircuit
              a={a}
              b={b}
              c={c}
              fault={fault}
              summary={`A circuit of three AND gates feeding an OR gate, with inputs A ${a}, B ${b} and C ${c}. ${siteName} is held at ${stuck}. A good circuit would give ${good.y} at the output and this one gives ${bad.y}.`}
            />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={CIRCUIT_SWATCHES.one}>Wire carrying a 1</Swatch>
            <Swatch color={CIRCUIT_SWATCHES.wrong}>Wire carrying the wrong value</Swatch>
          </div>
          <div className="ds-sheet mt-4 overflow-hidden">
            <h3 className="border-b-[1.5px] border-ds-line bg-ds-draft px-4 py-2.5 text-[13.5px] font-semibold text-ds-ink">
              The eight input patterns, as A B C. Choose one to apply it.
            </h3>
            <div className="flex flex-wrap gap-2 px-4 py-3" role="radiogroup" aria-label="Input pattern, as A B C">
              {PATTERNS.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={i === pattern}
                  onClick={() => setPattern(i)}
                  className={`min-w-[78px] rounded-[8px] border-[1.5px] px-3 py-2 text-center transition-colors ${exposes[i] ? 'bg-ds-rose' : 'bg-ds-sheet'} ${
                    i === pattern ? 'border-ds-ink-line shadow-ds-chip' : 'border-ds-line hover:border-ds-ink-line'
                  }`}
                >
                  <span className="block font-ds-mono text-[14px] font-bold tracking-[0.15em] text-ds-ink">{p.join('')}</span>
                  <span className="block text-xs font-semibold text-ds-ink-body">{exposes[i] ? 'exposes it' : 'passes'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <LabPanel kicker={`Pattern A B C = ${a} ${b} ${c}`} text={describeDefect(a, b, c, fault, exposing)} />
      </div>
    </LabFrame>
  );
}

type CoverageDesign = 'gcd' | 'core';

const LINE = { computed: undefined, random: '9 6', pins: '2 6' } as const;

function coverageSeries(f: FaultCount): CoverageSeries[] {
  return [
    { id: 'computed', label: 'Scan, computed patterns', dash: LINE.computed, points: f.computed.curve.map((caught, i) => ({ cycles: (i + 1) * f.patternCycles + f.patternCycles - 1, share: caught / f.faults })) },
    { id: 'random', label: 'Scan, random patterns', dash: LINE.random, points: f.random.map((p) => ({ cycles: p.cycles, share: p.caught / f.faults })) },
    { id: 'pins', label: 'Pins only, random values', dash: LINE.pins, points: f.functional.map((p) => ({ cycles: p.cycles, share: p.caught / f.faults })) },
  ];
}

/** The test through the pins at the last point that costs no more than the computed scan patterns do. */
function pinsAtCost(f: FaultCount): FaultPoint {
  return [...f.functional].reverse().find((p) => p.cycles <= f.computed.cycles) ?? f.functional[0];
}

function describeCoverage(data: TestData, design: CoverageDesign): StepText {
  if (design === 'gcd') {
    const f = data.faults;
    const pinsAtSameCost = pinsAtCost(f);
    const pinsLast = f.functional[f.functional.length - 1];
    return {
      title: 'A small design is easy to reach from its pins',
      body: (
        <>
          <p>
            gcd has {f.flops} flip-flops behind {f.inputPins} input pins and {f.outputPins} output pins, and most
            of its flip-flops are loaded straight from a pin. Random values on the pins catch{' '}
            {share(pinsAtSameCost.caught, f.faults)} of its faults in {count(pinsAtSameCost.cycles)} clock cycles.
            Random scan patterns do worse for the same cycles, because {f.flops} of every {f.patternCycles} go
            on shifting.
          </p>
          <p>
            What scan adds here is aim. With every flip-flop settable, a program can work out a pattern for each
            fault that is left. {count(f.computed.patterns)} such patterns, the same {count(f.computed.cycles)}{' '}
            cycles, catch every fault that can be caught at all. The test through the pins was still missing{' '}
            {f.functionalMissedCatchable} of those after {count(pinsLast.cycles)} cycles.
          </p>
        </>
      ),
      meters: [
        { label: 'Faults listed', value: count(f.faults), detail: `${count(f.logicCells)} gates, ${f.flops} flip-flops`, highlight: true },
        { label: 'Computed scan patterns', value: share(f.computed.caught, f.faults), detail: `${count(f.computed.patterns)} patterns, ${count(f.computed.cycles)} cycles` },
        { label: 'Pins only, same cycles', value: share(pinsAtSameCost.caught, f.faults), detail: 'Random values on every cycle' },
        { label: 'Proved impossible to catch', value: count(f.impossible.faults), detail: 'By any scan pattern' },
      ],
    };
  }
  const f = data.coreFaults;
  const pinsEarly = f.functional.find((p) => p.caught / f.faults >= 0.95) ?? f.functional[f.functional.length - 1];
  const scanEarly = [...f.random].reverse().find((p) => p.cycles <= pinsEarly.cycles) ?? f.random[0];
  const pinsLast = f.functional[f.functional.length - 1];
  return {
    title: 'Quick through the pins, then a crawl',
    body: (
      <>
        <p>
          The processor core has {count(f.flops)} flip-flops behind {f.inputPins} input pins and {f.outputPins}{' '}
          output pins. Its instruction arrives on pins, so random values there are random instructions, and
          they catch {share(pinsEarly.caught, f.faults)} of the faults in {count(pinsEarly.cycles)} cycles. Scan
          is far behind at that point, with {share(scanEarly.caught, f.faults)}: one pattern costs{' '}
          {f.patternCycles} cycles, all but one of them spent shifting.
        </p>
        <p>
          Then the test through the pins slows to a crawl. By {count(pinsLast.cycles)} cycles it has reached{' '}
          {share(pinsLast.caught, f.faults)}, and {count(f.functionalMissedCatchable)} of the faults it has
          missed are ones that a scan pattern can catch. {count(f.computed.patterns)} computed patterns catch
          every fault that can be caught, and prove that the remaining {count(f.impossible.faults)} cannot be
          caught at all.
        </p>
      </>
    ),
    meters: [
      { label: 'Faults listed', value: count(f.faults), detail: `${count(f.logicCells)} gates, ${count(f.flops)} flip-flops`, highlight: true },
      { label: 'Computed scan patterns', value: share(f.computed.caught, f.faults), detail: `${count(f.computed.patterns)} patterns, ${count(f.computed.cycles)} cycles` },
      { label: 'Pins only', value: share(pinsLast.caught, f.faults), detail: `After ${count(pinsLast.cycles)} cycles` },
      { label: 'Proved impossible to catch', value: count(f.impossible.faults), detail: 'By any scan pattern' },
    ],
  };
}

function CoverageLab({ data }: { data: TestData }) {
  const [design, setDesign] = useState<CoverageDesign>('gcd');
  const f: FaultCount = design === 'gcd' ? data.faults : data.coreFaults;
  const series = coverageSeries(f);
  const ceiling = f.computed.caught / f.faults;
  const names: Record<CoverageDesign, string> = { gcd: 'gcd', core: 'Processor core' };
  const ends = series.map((s) => `${s.label} reach ${(s.points[s.points.length - 1].share * 100).toFixed(1)}% after ${count(s.points[s.points.length - 1].cycles)} cycles`).join('. ');
  return (
    <LabFrame
      title="What three kinds of test catch in a real netlist"
      subtitle="Share of all listed faults caught, against the clock cycles a tester spends"
      provenance="Educational Model"
      provenanceDetail={`The netlists are the ones the open-source flow wrote for gcd and for the processor core of the earlier topics. The fault list and the simulator are the course's own: every pin of every gate and flip-flop held at 0 and at 1, with the clock network left out. Computed patterns come from an open-source solver, one fault at a time, and each is checked in the simulator. They are not merged afterwards, as a production tool would do to shorten the test. The test through the pins applies random values on every cycle after a reset. It is not a test program written by someone who knows the design, which would do better. Timing plays no part, and one scan pattern is charged ${data.faults.patternCycles} cycles in gcd and ${data.coreFaults.patternCycles} in the core.`}
    >
      <div className={LAB_TOOLBAR}>
        <span className="text-[13px] font-semibold text-ds-ink">Design</span>
        <Choice
          label="Design"
          options={[
            { id: 'gcd', label: names.gcd },
            { id: 'core', label: names.core },
          ]}
          value={design}
          onChange={setDesign}
        />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="overflow-x-auto">
            <CoverageChart
              series={series}
              ceiling={ceiling}
              ceilingLabel={`every fault that can be caught: ${(ceiling * 100).toFixed(1)}%`}
              summary={`Share of the ${count(f.faults)} faults of ${names[design]} caught against tester clock cycles, on a scale of decades. ${ends}. Faults that can be caught at all are ${(ceiling * 100).toFixed(1)}% of the list.`}
            />
          </div>
        </div>
        <LabPanel kicker={names[design]} text={describeCoverage(data, design)} />
      </div>
    </LabFrame>
  );
}

function WhyFindings({ data }: { data: TestData }) {
  const f = data.faults;
  const core = data.coreFaults;
  const hardest = f.topUp.hardest;
  const zeroFaults = hardest.reduce((s, h) => s + h.faults, 0);
  const zeroBits = hardest.reduce((s, h) => s + h.reads.length, 0);
  return (
    <>
      <section className="mt-14">
        <SectionHeading>From defects to a list of faults</SectionHeading>
        <p className={PROSE}>
          The earlier topics checked the design: that the logic is right, that it is fast enough, that the layout
          obeys the rules. None of that says anything about one particular chip. A speck of dust, a contact that
          did not open or two wires that touch will break a chip whose design is perfect, and some share of
          every wafer has such defects.
        </p>
        <p className={PROSE}>
          Nobody can list every possible defect, so test works from a stand-in that can be listed. Take each pin
          of each gate, and suppose it is held at 0, then at 1. gcd, the smallest design of this course, has{' '}
          {count(f.logicCells)} gates and {f.flops} flip-flops outside its clock network, which makes{' '}
          {count(f.faults)} such faults. The share of the list that a test catches is its fault coverage, and
          that is the number test teams are held to. The model is crude and it has lasted for decades, because a
          test that catches nearly every fault on the list turns out to catch most real defects as well.
        </p>
      </section>

      <CoverageLab data={data} />

      <section className="mt-14">
        <SectionHeading>Why chance is not enough</SectionHeading>
        <p className={PROSE}>
          Random patterns do most of the work and then stall. After {count(f.topUp.randomPatterns)} of them in
          gcd, {f.topUp.catchable} faults that can be caught were still free, and {zeroFaults} of those sat on
          just {hardest.length} gates. Together they check whether one register is zero: each reads{' '}
          {hardest[0]?.reads.length ?? 0} of its {zeroBits} bits. A fault on one of them only shows when all the
          bits, or all but one, are 0, and a random value has all {zeroBits} at 0 once in{' '}
          {count(2 ** zeroBits)} tries.
        </p>
        <p className={PROSE}>
          A program that can set every flip-flop simply loads the register with the value it needs. {f.topUp.patterns} computed
          patterns finished what {count(f.topUp.randomPatterns)} random ones had left, and in the processor core{' '}
          {count(core.topUp.patterns)} finished what {count(core.topUp.randomPatterns)} had left. This is what
          production test tools do: random patterns first because they are cheap, then patterns aimed at each
          fault that remains.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Faults that no test can catch</SectionHeading>
        <p className={PROSE}>
          For {f.impossible.faults} faults in gcd the solver found no pattern, and that is a proof: no setting
          of the flip-flops and the pins exposes them. {f.impossible.neverDiffers} sit on wires that carry the
          same value whatever the design does, {f.impossible.tieCells} of them the outputs of cells that exist
          to supply a constant. Holding such a wire at the value it always has changes nothing. The other{' '}
          {f.impossible.neverSeen} can take the wrong value, and nothing downstream ever notices.
        </p>
        <p className={PROSE}>
          The processor core has {count(core.impossible.faults)}, and {count(core.impossible.registerZero)} of
          them tell a story. Its instruction set defines register 0 as always zero. The code never writes that
          register and never uses what it reads from it, yet the netlist holds its{' '}
          {core.impossible.registerZeroFlops} flip-flops, each with its enable tied to 0. No test can see them,
          because the chip never looks at them either.
        </p>
        <p className={PROSE}>
          A coverage report lists these faults apart, so that the figure for what can be caught is not dragged
          down by what cannot. The list is still worth reading. A fault that cannot be caught marks logic that
          does nothing, and that is sometimes spare area, as here, and sometimes the trace of a mistake in the
          code.
        </p>
        <p className={PROSE}>
          All of this rested on one assumption: that a tester can set and read every flip-flop. On a real chip it
          can only touch the pins. The next page is about the wiring that closes that gap.
        </p>

        <DeepDive
          title="ATPG fault models: stuck-at vs. at-speed transition faults and SAT search"
          summary="How automated pattern generators prove a defect is testable and catch timing-related manufacturing defects."
        >
          <p>
            To generate one test pattern for a target stuck-at fault (say, wire{' '}
            <span className="font-ds-mono font-bold text-ds-ink">w</span> stuck-at-0), an{' '}
            <strong className="text-ds-ink">ATPG</strong> (Automatic Test Pattern Generation) engine solves two
            simultaneous constraints using SAT / branch-and-bound search: <strong className="text-ds-ink">excitation</strong>{' '}
            (drive <span className="font-ds-mono text-ds-ink">w = 1</span> in the good circuit so good and faulty
            machines differ) and <strong className="text-ds-ink">propagation</strong> (sensitize a path of gates so
            that single-bit difference reaches an observable flip-flop or output pin).
          </p>
          <p>
            Modern silicon defects often slow a wire down (for example, a resistive partial via) rather than hard-shorting
            it to 0 or 1. <strong className="text-ds-ink">Transition-delay (at-speed)</strong> ATPG therefore runs
            two-cycle launch-and-capture tests at the chip&apos;s real functional clock speed, checking that a 0-to-1
            or 1-to-0 edge actually arrives before the capture edge.
          </p>
        </DeepDive>

        <p className="mt-8">
          <Link to={`/learn/${TEST_TOPIC.id}/${SCAN_PAGE.slug}`} className={NEXT_LINK}>
            Next: {SCAN_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function TestWhyPage({ completedChapters, onChapterCompleted }: TestPageProps) {
  const { data, error } = useTest();
  return (
    <TopicShell
      topic={TEST_TOPIC}
      page={WHY_PAGE}
      completedChapters={completedChapters}
      lead="A design can be correct and a chip still be broken. Manufacturing leaves defects, so every chip that is made is tested before it is sold, and the test has a few seconds to find one bad wire among millions."
    >
      <DefectLab />
      {data ? <WhyFindings data={data} /> : <LoadingNote error={error} what="the fault data" />}

      <CheckYourself
        chapterId={topicPageCheckId(TEST_TOPIC.id, WHY_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'activate',
            prompt: 'A defect holds a wire at 1. A test pattern drives that same wire to 1. What does the tester see?',
            options: [
              { id: 'a', label: 'A wrong answer, because the wire is defective.' },
              { id: 'b', label: 'The right answer. The chip passes this pattern.' },
              { id: 'c', label: 'No answer at all.' },
            ],
            correctId: 'b',
            explanation:
              'A wire held at 1 only misbehaves when it should be 0. A pattern has to try to drive the wire to the opposite value, and then let the difference reach an output.',
          },
          {
            id: 'coverage',
            prompt: 'A test is reported to have 96% fault coverage. What does that say?',
            options: [
              { id: 'a', label: 'That 4% of the chips made are defective.' },
              { id: 'b', label: 'That of a list of modelled faults, the patterns would expose 96%. Some of the rest may be impossible to catch at all.' },
              { id: 'c', label: 'That 96% of the design has been proved correct.' },
            ],
            correctId: 'b',
            explanation:
              'Coverage counts faults on a list, such as every pin held at 0 and at 1. It says nothing about how many chips are bad, and nothing about whether the design is right.',
          },
        ]}
      />
    </TopicShell>
  );
}
