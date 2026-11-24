import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ScanDesign, TestData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { Code } from '../components/course/format';
import {
  CAPTION,
  Choice,
  HEAD_ROW,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  INLINE_LINK,
  LabPanel,
  NEXT_LINK,
  NUM,
  StepControls,
  StepPanel,
  Swatch,
  count,
  plural,
  type StepText,
} from '../components/course/LabParts';
import { CHAIN_SWATCHES, CoreChainMap, GcdChainMap } from '../components/test/ChainMaps';
import { COST_PAGE, SCAN_PAGE, TEST_TOPIC, growth, scanDesign, share, useTest, type TestPageProps } from '../components/test/shared';

/* -------------------------------------------------------------------------- */
/* 02  Scan chains                                                             */
/* -------------------------------------------------------------------------- */

type ScanStep = 'chain' | 'shift-in' | 'capture' | 'shift-out';

const SCAN_STEPS: { id: ScanStep; label: string }[] = [
  { id: 'chain', label: 'The chain' },
  { id: 'shift-in', label: 'Shift in' },
  { id: 'capture', label: 'Capture' },
  { id: 'shift-out', label: 'Shift out' },
];

type ChainOrder = 'built' | 'name';

/** A row of bits in the order a tester sends or receives them, in groups of five. The first `done` are set in ink. */
function BitStrip({ title, bits, done }: { title: string; bits: number[]; done: number }) {
  const groups: number[][] = [];
  for (let i = 0; i < bits.length; i += 5) groups.push(bits.slice(i, i + 5));
  return (
    <div className="ds-sheet mt-4 overflow-hidden">
      <h3 className="border-b-[1.5px] border-ds-line bg-ds-draft px-4 py-2.5 text-[13.5px] font-semibold text-ds-ink">{title}</h3>
      <p className="flex flex-wrap gap-x-3 gap-y-1 px-4 py-3 font-ds-mono text-[14px] tabular-nums" aria-label={`${title}: ${bits.join(' ')}`}>
        {groups.map((g, gi) => (
          <span key={gi} aria-hidden>
            {g.map((bit, i) => (
              <span key={i} className={gi * 5 + i < done ? 'font-bold text-ds-ink' : 'text-ds-muted'}>
                {bit}
              </span>
            ))}
          </span>
        ))}
      </p>
    </div>
  );
}

function describeScanStep(data: TestData, step: ScanStep, cycle: number, order: ChainOrder): StepText {
  const gcd = scanDesign(data, 'gcd');
  const chain = gcd.chains[0];
  const n = chain.order.length;
  const p = data.pattern;
  const f = data.faults;
  const enabled = data.flipFlops[1];
  if (step === 'chain') {
    return {
      title: 'Every flip-flop becomes a link in a chain',
      body: (
        <>
          <p>
            This is gcd from the earlier topics, built again with scan. Only its {n} flip-flops are drawn. Each was
            swapped for a scan flip-flop, which has a second data input and a pin that selects between the two.
            The second input of each is wired to the output of the one before, and that of the first to a new pin
            of the design.
          </p>
          <p>
            While scan enable is 0 the chain does nothing and the design works as before. While it is 1, every
            clock edge moves each bit one flip-flop along.{' '}
            {order === 'built'
              ? 'The numbers give the order.'
              : `This is the same chain if it were wired in the order of the flip-flops' names: ${count(chain.nameHopsUm)} um of hops where the tool needed ${count(chain.hopsUm)}.`}
          </p>
        </>
      ),
      meters: [
        { label: 'Flip-flops on the chain', value: count(n), detail: 'All of them', highlight: true },
        { label: 'Pins added', value: count(gcd.pinsAdded), detail: 'Scan in, scan out, scan enable' },
        {
          label: 'Hops, flip-flop to flip-flop',
          value: `${count(order === 'built' ? chain.hopsUm : chain.nameHopsUm)} um`,
          detail: order === 'built' ? 'In the order the tool chose' : 'In the order of the names',
        },
        { label: 'One flip-flop', value: `${enabled.plain.areaUm2.toFixed(1)} to ${enabled.scan.areaUm2.toFixed(1)} um2`, detail: 'With its scan input' },
      ],
    };
  }
  if (step === 'shift-in') {
    return {
      title: `Shift in: ${n} clock cycles to set every flip-flop`,
      body: (
        <>
          <p>
            Scan enable is held at 1. On each clock edge the tester puts one bit on scan in, and every bit already
            in the chain moves one place along. The bit meant for the last flip-flop goes in first. Move the
            slider to clock the chain.
          </p>
          <p>
            The logic between the flip-flops sees these passing values and computes nonsense from them. Nobody
            reads it.
          </p>
        </>
      ),
      meters: [
        { label: 'Clock cycles so far', value: `${cycle} of ${n}`, highlight: true },
        { label: 'Flip-flops holding a test bit', value: count(Math.min(cycle, n)), detail: cycle === n ? 'The pattern is in place' : 'The rest hold what was there before' },
      ],
    };
  }
  if (step === 'capture') {
    const changed = p.load.filter((bit, i) => bit !== p.capture[i]).length;
    return {
      title: 'Capture: one clock cycle as itself',
      body: (
        <>
          <p>
            Scan enable drops to 0 and the tester sets the ordinary input pins. The logic now computes from the
            state that was shifted in, and one clock edge stores the results in the flip-flops through their
            normal data inputs. {count(changed)} of {n} hold a different bit than before. They are outlined.
          </p>
          <p>
            This is the only cycle of the test on which the design does what it was designed to do. A stuck wire
            that this state stirred up has now put a wrong bit into some flip-flop or onto an output pin.
          </p>
        </>
      ),
      meters: [
        { label: 'Clock cycles', value: '1', detail: 'With scan enable at 0', highlight: true },
        { label: 'Flip-flops that changed', value: `${count(changed)} of ${n}` },
        { label: 'Input pins the tester sets', value: count(f.inputPins), detail: 'As well as the flip-flops' },
        { label: 'Output pins it reads', value: count(f.outputPins), detail: 'Directly, on this cycle' },
      ],
    };
  }
  return {
    title: 'Shift out, and compare',
    body: (
      <>
        <p>
          Scan enable goes back to 1, and {n} more clock cycles push the captured bits out of scan out, the last
          flip-flop's first. The tester compares each with the bit a good chip gives. One mismatch and the chip
          is rejected, and the place of the mismatch in the stream says which flip-flop caught the wrong value.
        </p>
        <p>
          The next pattern shifts in during the same cycles, so a pattern costs {n + 1} cycles: {n} to shift and
          one to capture. This one pattern exposes {count(p.caught)} of the {count(f.faults)} faults counted
          on the last page.
        </p>
      </>
    ),
    meters: [
      { label: 'Cycles for one pattern', value: count(n + 1), detail: `${n} to shift, 1 to capture`, highlight: true },
      { label: 'Faults this pattern exposes', value: count(p.caught), detail: `${share(p.caught, f.faults, 0)} of all ${count(f.faults)}` },
      { label: 'All computed patterns', value: count(f.computed.patterns), detail: `${count(f.computed.cycles)} cycles in all` },
      { label: 'Bits compared', value: count(n + f.outputPins), detail: 'Each pattern: the chain and the output pins' },
    ],
  };
}

function ScanLab({ data }: { data: TestData }) {
  const gcd = scanDesign(data, 'gcd');
  const chain = gcd.chains[0];
  const n = chain.order.length;
  const p = data.pattern;
  const [index, setIndex] = useState(0);
  const [cycle, setCycle] = useState(Math.round(n / 3));
  const [order, setOrder] = useState<ChainOrder>('built');
  const step = SCAN_STEPS[index];

  let marks: (string | null)[];
  let changed: Set<number> | undefined;
  let summary: string;
  if (step.id === 'chain') {
    marks = chain.order.map((_, i) => (order === 'built' ? String(i + 1) : null));
    summary = `The ${n} flip-flops of gcd on a die ${(gcd.builds[1].dieNm[0] / 1000).toFixed(0)} um wide, joined by one line from the scan in pin on the bottom edge to the scan out pin beside it, ${order === 'built' ? 'hopping between near neighbours' : 'in the order of their names, crossing the die many times'}. The scan enable pin is on the left edge.`;
  } else if (step.id === 'shift-in') {
    // After k cycles the flip-flop at position i holds the bit that was sent k - 1 - i cycles ago.
    marks = chain.order.map((_, i) => (cycle - 1 - i >= 0 ? String(p.load[n - cycle + i]) : null));
    summary = `The scan chain of gcd after ${cycle} of ${n} shift cycles. The first ${Math.min(cycle, n)} flip-flops on the chain hold test bits.`;
  } else {
    marks = p.capture.map(String);
    if (step.id === 'capture') changed = new Set(p.load.flatMap((bit, i) => (bit !== p.capture[i] ? [i] : [])));
    summary = `The scan chain of gcd after the capture cycle, with the bit each flip-flop captured${step.id === 'capture' ? ' and the flip-flops that changed outlined' : ''}.`;
  }
  const sent = [...p.load].reverse();

  return (
    <LabFrame
      title="One test pattern through the scan chain of gcd"
      subtitle={`${gcd.design}: ${n} flip-flops on one chain, SKY130`}
      provenance="Flow Output"
      provenanceDetail="The layout, the order of the chain and the three pins are read from a complete run of the open-source flow on gcd, with scan put in by the place and route tool's own commands. The pattern is one of the computed patterns of the last page, the one whose bits are most evenly mixed. Its bits were worked out on the netlist without scan, then reproduced by clocking the flow's scan netlist cycle by cycle in the course's own simulator: the two agree on every bit."
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={SCAN_STEPS} index={index} onChange={setIndex} />
        {step.id === 'chain' && (
          <Choice
            label="Order of the chain"
            options={[
              { id: 'built', label: 'As built' },
              { id: 'name', label: 'By name' },
            ]}
            value={order}
            onChange={setOrder}
            className="ml-auto"
          />
        )}
        {step.id === 'shift-in' && (
          <label className="ml-auto flex items-center gap-3 text-[13px] font-semibold text-ds-ink">
            Clock cycle
            <input
              type="range"
              className="ds-slider w-44"
              min={0}
              max={n}
              step={1}
              value={cycle}
              onChange={(e) => setCycle(Number(e.target.value))}
              aria-valuetext={`${cycle} of ${n}`}
            />
            <span className="w-16 font-ds-mono tabular-nums">
              {cycle} of {n}
            </span>
          </label>
        )}
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <GcdChainMap design={gcd} marks={marks} bits={step.id !== 'chain'} changed={changed} order={step.id === 'chain' && order === 'name' ? chain.nameOrder : undefined} summary={summary} />
          </div>
          <div className={LAB_LEGEND}>
            {step.id === 'chain' ? (
              <Swatch color={CHAIN_SWATCHES.idle}>Scan flip-flop{order === 'built' ? ', with its place on the chain' : ''}</Swatch>
            ) : (
              <>
                <Swatch color={CHAIN_SWATCHES.one}>Holds a 1</Swatch>
                <Swatch color={CHAIN_SWATCHES.zero}>Holds a 0</Swatch>
                {step.id === 'shift-in' && <Swatch color={CHAIN_SWATCHES.idle}>No test bit yet</Swatch>}
              </>
            )}
            <Swatch color={CHAIN_SWATCHES.pin}>Pin added for scan</Swatch>
          </div>
          {step.id === 'shift-in' && <BitStrip title="What the tester sends into scan in, first bit first" bits={sent} done={cycle} />}
          {step.id === 'shift-out' && <BitStrip title="What the tester reads on scan out, first bit first" bits={p.stream} done={n} />}
        </div>
        <StepPanel index={index} total={SCAN_STEPS.length} text={describeScanStep(data, step.id, cycle, order)} />
      </div>
    </LabFrame>
  );
}

function CoreChainsLab({ core }: { core: ScanDesign }) {
  const [selected, setSelected] = useState(0);
  const chain = core.chains[selected];
  const n = chain.order.length;
  const inputs = core.chains.length;
  const outputs = core.chains.filter((c) => !c.out.shared).length;
  const text: StepText = {
    title: `From ${chain.in.name} to ${chain.out.name}`,
    body: (
      <>
        <p>
          The {inputs} chains are not {inputs} regions. Each winds through the whole area where the flip-flops
          sit, and they lie on top of one another. Within a chain the tool still hops between near neighbours.
          During a shift all {inputs} move together, one bit each on every clock edge.
        </p>
        {chain.out.shared ? (
          <p>
            This chain got no output pin of its own. Its last flip-flop already drove <Code>{chain.out.name}</Code>,
            an output of the processor, so the tool ended the chain there. During a test that pin is a scan output.
          </p>
        ) : (
          <p>
            One scan enable serves every chain, so {inputs} chains cost {core.pinsAdded} pins here: {inputs} inputs,{' '}
            {outputs} outputs and the enable.
          </p>
        )}
      </>
    ),
    meters: [
      { label: 'Flip-flops on this chain', value: count(n), detail: `Of ${count(core.builds[1].flops)}`, highlight: true },
      { label: 'Cycles for one pattern', value: count(n + 1), detail: `${count(core.builds[1].flops + 1)} on a single chain` },
      { label: 'Hops, flip-flop to flip-flop', value: `${count(chain.hopsUm)} um`, detail: `${count(chain.nameHopsUm)} um in the order of the names` },
      { label: 'Ends at', value: chain.out.name, detail: chain.out.shared ? 'A pin the design already had' : 'A pin added for scan' },
    ],
  };
  return (
    <LabFrame
      title="The scan chains of a processor core"
      subtitle={`${core.design}: ${count(core.builds[1].flops)} flip-flops on ${core.chains.length} chains, SKY130`}
      provenance="Flow Output"
      provenanceDetail={`A complete run of the open-source flow on the processor core of the earlier topics, with scan put in by the place and route tool's own commands and at most ${core.chainsAllowed} chains allowed. The chains are traced in the finished layout, from each scan input through every flip-flop to the pin where the chain ends, and match the order the tool reported.`}
    >
      <div className={LAB_TOOLBAR}>
        <span className="text-[13px] font-semibold text-ds-ink">Chain</span>
        <Choice label="Scan chain" options={core.chains.map((_, i) => ({ id: i, label: String(i + 1) }))} value={selected} onChange={setSelected} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <CoreChainMap
              design={core}
              selected={selected}
              summary={`The ${count(core.builds[1].flops)} flip-flops of the processor core on a die ${(core.builds[1].dieNm[0] / 1000).toFixed(0)} um wide. The ${n} flip-flops of chain ${selected + 1} are marked and joined by a line from pin ${chain.in.name} to pin ${chain.out.name}. They are spread over the whole area in which the flip-flops sit.`}
            />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={CHAIN_SWATCHES.one}>Flip-flop on this chain</Swatch>
            <Swatch color={CHAIN_SWATCHES.idle}>Flip-flop on another chain</Swatch>
            <Swatch color={CHAIN_SWATCHES.pin}>Where the chain starts and ends</Swatch>
          </div>
        </div>
        <LabPanel kicker={`Chain ${selected + 1} of ${core.chains.length}`} text={text} />
      </div>
    </LabFrame>
  );
}

function ScanFindings({ data }: { data: TestData }) {
  const gcd = scanDesign(data, 'gcd');
  const core = scanDesign(data, 'core');
  const chain = gcd.chains[0];
  const coreFlops = core.builds[1].flops;
  const longest = Math.max(...core.chains.map((c) => c.order.length));
  const built = core.chains.reduce((s, c) => s + c.hopsUm, 0);
  const named = core.chains.reduce((s, c) => s + c.nameHopsUm, 0);
  const extra = data.flipFlops[0].scan.areaUm2 - data.flipFlops[0].plain.areaUm2;
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Inside a scan flip-flop</SectionHeading>
        <p className={PROSE}>
          A scan flip-flop is an ordinary flip-flop with a two-way switch in front of its data input. The library
          says so itself: for every flip-flop it gives a formula for the value the cell stores on a clock edge.
          These are the two kinds of flip-flop in gcd and the scan cell the tool swapped each for.
        </p>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <caption className={CAPTION}>Flip-flops and their scan versions in the SKY130 library</caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-4 py-3">
                  Cell
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Area, um2
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Input pins
                </th>
                <th scope="col" className="px-4 py-3">
                  What it stores on a clock edge
                </th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {data.flipFlops.flatMap((pair) =>
                [pair.plain, pair.scan].map((cell) => (
                  <tr key={cell.name}>
                    <th scope="row" className="px-4 py-3 font-ds-mono text-[13px] font-bold text-ds-ink">
                      {cell.name}
                    </th>
                    <td className={NUM}>{cell.areaUm2.toFixed(2)}</td>
                    <td className={NUM}>{cell.pins}</td>
                    <td className="px-4 py-3 font-ds-mono text-[13px] text-ds-ink">{cell.nextState}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          In the formulas & is AND, | is OR and ! is NOT. D is the data input, SCD the scan input and SCE the
          scan enable: when SCE is 1 the cell stores SCD, and otherwise it does what the plain cell does. DE is
          the enable of the second kind and IQ the value it already holds. The switch adds {extra.toFixed(2)} um2
          to each flip-flop and sits in front of its data input for good, test or no test. The next page counts
          what that costs.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>The order is free, so the tool picks it</SectionHeading>
        <p className={PROSE}>
          Nothing the chip computes depends on the order of a scan chain, and the tool uses that freedom. It wired
          this chain after the cells had been placed, hopping from each flip-flop to a near neighbour:{' '}
          {count(chain.hopsUm)} um of hops measured in a straight line. The same {chain.order.length} flip-flops
          chained in the order of their names would need {count(chain.nameHopsUm)} um. The first step of the lab
          draws both.
        </p>
        <p className={PROSE}>
          A chain can also be wired earlier, in synthesis, before any cell has a place. It then has to be taken
          apart and wired again once the cells are placed, which is why a layout file has a section that lists
          the chains for the place and route tool; the next page measures scan's area and timing costs alongside the
          STIL/WGL and DEF SCANCHAINS handoff files.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Many short chains</SectionHeading>
        <p className={PROSE}>
          Tester time is paid for on every chip made. One chain through the {count(coreFlops)} flip-flops of the
          processor core would cost {count(coreFlops + 1)} clock cycles for each pattern. So the flip-flops are
          divided among several chains that shift side by side, each with its own pins. Allowed up to{' '}
          {core.chainsAllowed}, the tool made {core.chains.length} of {longest}, and a pattern costs{' '}
          {count(longest + 1)} cycles.
        </p>
        <CoreChainsLab core={core} />
        <p className={PROSE}>
          Placed in the order of their names, these chains would need {count(named)} um of hops. As built they
          need {count(built)} um.
        </p>
        <p className={PROSE}>
          Pins set the limit. A chip with millions of flip-flops would want thousands of chains to keep each one
          short, and has a few hundred pins for everything. So large chips put a small circuit behind a handful
          of scan pins that spreads their bits over many short chains inside, and another that folds the answers
          back into a few outputs. That is scan compression, and the ratio of inside chains to tester pins is its
          headline number.
        </p>
        <p className="mt-8">
          <Link to={`/learn/${TEST_TOPIC.id}/${COST_PAGE.slug}`} className={NEXT_LINK}>
            Next: {COST_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function TestScanPage({ completedChapters, onChapterCompleted }: TestPageProps) {
  const { data, error } = useTest();
  return (
    <TopicShell
      topic={TEST_TOPIC}
      page={SCAN_PAGE}
      completedChapters={completedChapters}
      lead="A tester can only touch the pins of a chip. Scan gives it every flip-flop as well: for the length of a test the flip-flops are joined into a shift register that the tester fills and empties through a few pins."
    >
      {data ? (
        <>
          <ScanLab data={data} />
          <ScanFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="the scan chain data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TEST_TOPIC.id, SCAN_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'cycles',
            prompt: 'A design has one scan chain of 200 flip-flops. About how many clock cycles do 1,000 patterns cost?',
            options: [
              { id: 'a', label: 'About 1,000: one for each pattern.' },
              { id: 'b', label: 'About 200,000: each pattern is shifted through the whole chain and then captured.' },
              { id: 'c', label: 'About 200: one for each flip-flop.' },
            ],
            correctId: 'b',
            explanation:
              'A pattern costs one cycle for every flip-flop on the chain and one to capture, here 201. Splitting the flip-flops over four chains of 50 would bring that down to 51.',
          },
          {
            id: 'order',
            prompt: 'Why is the order of a scan chain decided after the cells are placed?',
            options: [
              { id: 'a', label: 'Because the order changes what the chip computes.' },
              { id: 'b', label: 'Because any order tests equally well, so the tool is free to chain neighbours and keep the wires short.' },
              { id: 'c', label: 'Because testers need the flip-flops in the order of their names.' },
            ],
            correctId: 'b',
            explanation:
              'The chain only has to pass through every flip-flop once. Chained by name, the flip-flops of gcd on this page needed far more wire than in the order the tool chose from their positions.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 03  What test adds to area and timing                                       */
/* -------------------------------------------------------------------------- */

interface CostRow {
  label: string;
  note?: string;
  plain: string;
  scan: string;
  change: string;
}

function costRows(d: ScanDesign): CostRow[] {
  const [plain, scan] = d.builds;
  const ns = (v: number) => `${v.toFixed(2)} ns`;
  const delta = (a: number, b: number, digits = 0) => `${b >= a ? '+' : '-'}${Math.abs((b / a - 1) * 100).toFixed(digits)}%`;
  return [
    { label: 'Cells', plain: count(plain.cells), scan: count(scan.cells), change: `+${count(scan.cells - plain.cells)}` },
    { label: 'Cell area', plain: `${count(plain.cellAreaUm2)} um2`, scan: `${count(scan.cellAreaUm2)} um2`, change: delta(plain.cellAreaUm2, scan.cellAreaUm2) },
    {
      label: 'Flip-flops alone',
      note: `${count(plain.flops)} in both builds`,
      plain: `${count(Math.round(plain.flopAreaUm2))} um2`,
      scan: `${count(Math.round(scan.flopAreaUm2))} um2`,
      change: delta(plain.flopAreaUm2, scan.flopAreaUm2),
    },
    { label: 'Share of the core area in use', plain: `${plain.utilization}%`, scan: `${scan.utilization}%`, change: `+${scan.utilization - plain.utilization} points` },
    { label: 'Wire', plain: `${count(plain.wireUm)} um`, scan: `${count(scan.wireUm)} um`, change: delta(plain.wireUm, scan.wireUm) },
    { label: 'Shortest clock period', plain: ns(plain.minPeriodNs), scan: ns(scan.minPeriodNs), change: delta(plain.minPeriodNs, scan.minPeriodNs, 1) },
    {
      label: 'Setup time of the flip-flop',
      note: 'At the end of the slowest path',
      plain: ns(plain.librarySetupNs),
      scan: ns(scan.librarySetupNs),
      change: `+${(scan.librarySetupNs - plain.librarySetupNs).toFixed(2)} ns`,
    },
    {
      label: 'Least hold margin',
      note: scan.scanHoldNs !== null && scan.scanHoldNs <= (scan.dataHoldNs ?? Infinity) ? 'With scan, on a hop of the chain' : undefined,
      plain: ns(plain.holdSlackNs),
      scan: ns(scan.holdSlackNs),
      change: `${scan.holdSlackNs >= plain.holdSlackNs ? '+' : '-'}${Math.abs(scan.holdSlackNs - plain.holdSlackNs).toFixed(2)} ns`,
    },
  ];
}

function describeCost(d: ScanDesign): StepText {
  const [plain, scan] = d.builds;
  const flopGrowth = scan.flopAreaUm2 - plain.flopAreaUm2;
  const areaGrowth = scan.cellAreaUm2 - plain.cellAreaUm2;
  return {
    title: `${growth(plain.cellAreaUm2, scan.cellAreaUm2)} more cell area, ${growth(plain.wireUm, scan.wireUm)} more wire`,
    body: (
      <>
        <p>
          Both builds start from the same code and the same floorplan. Scan went in after the first placement, so
          the die could not grow: the same core area is now {scan.utilization}% full where it was{' '}
          {plain.utilization}%.
        </p>
        <p>
          The larger flip-flops account for {count(Math.round(flopGrowth))} of the {count(areaGrowth)} um2. The
          rest is {plural(scan.cells - plain.cells, 'cell')} the tool added afterwards, nearly all of them
          buffers: the scan enable alone has to reach all {count(scan.flops)} flip-flops.

        </p>
      </>
    ),
    meters: [
      { label: 'Cell area', value: `+${growth(plain.cellAreaUm2, scan.cellAreaUm2)}`, detail: `${count(plain.cellAreaUm2)} to ${count(scan.cellAreaUm2)} um2`, highlight: true },
      { label: 'Wire', value: `+${growth(plain.wireUm, scan.wireUm)}`, detail: `${count(plain.wireUm)} to ${count(scan.wireUm)} um` },
      { label: 'Shortest clock period', value: `${plain.minPeriodNs.toFixed(2)} to ${scan.minPeriodNs.toFixed(2)} ns`, detail: `${growth(plain.minPeriodNs, scan.minPeriodNs, 1)} slower` },
      { label: 'Pins', value: `+${d.pinsAdded}`, detail: plural(d.chains.length, 'chain') },
    ],
  };
}

function CostLab({ data }: { data: TestData }) {
  const [id, setId] = useState<ScanDesign['id']>('core');
  const d = scanDesign(data, id);
  const rows = costRows(d);
  const names: Record<ScanDesign['id'], string> = { gcd: 'gcd', core: 'Processor core' };
  return (
    <LabFrame
      title="Two designs, each built with and without scan"
      subtitle="The same code, floorplan and clock, through the same flow"
      provenance="Flow Output"
      provenanceDetail="Four complete runs of the open-source flow on SKY130. Cell counts leave out filler cells. Area, wire length and timing are read from the finished layouts, timed with their extracted wiring at typical conditions. Two runs of a flow differ in thousands of small decisions, so a difference of a few percent in speed is not all the doing of scan."
    >
      <div className={LAB_TOOLBAR}>
        <span className="text-[13px] font-semibold text-ds-ink">Design</span>
        <Choice label="Design" options={data.designs.map((x) => ({ id: x.id, label: names[x.id] }))} value={id} onChange={setId} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="ds-sheet overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <caption className={CAPTION}>
                {names[id]}: {count(d.builds[0].flops)} flip-flops, {plural(d.chains.length, 'scan chain')}
              </caption>
              <thead>
                <tr className={HEAD_ROW}>
                  <th scope="col" className="px-4 py-3">
                    Measure
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    As built
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    With scan
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Change
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y-[1.5px] divide-ds-line">
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" className="px-4 py-3 text-[14px] font-semibold text-ds-ink">
                      {r.label}
                      {r.note && <span className="block text-[13px] font-normal text-ds-muted">{r.note}</span>}
                    </th>
                    <td className={NUM}>{r.plain}</td>
                    <td className={NUM}>{r.scan}</td>
                    <td className={`${NUM} font-bold`}>{r.change}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <LabPanel kicker={names[id]} text={describeCost(d)} />
      </div>
    </LabFrame>
  );
}

function CostFindings({ data }: { data: TestData }) {
  const core = scanDesign(data, 'core');
  const [corePlain, coreScan] = core.builds;
  return (
    <>
      <section className="mt-14">
        <SectionHeading>A switch on every path and a race on every chain hop</SectionHeading>
        <p className={PROSE}>
          A scan flip-flop puts a 2-to-1 multiplexer right in front of its storage latch, adding setup time on every
          functional path ({corePlain.librarySetupNs.toFixed(2)} ns to {coreScan.librarySetupNs.toFixed(2)} ns on
          this processor core) plus area for the larger flip-flops and scan-enable buffers.
        </p>
        <p className={PROSE}>
          Meanwhile, each hop of a scan chain connects one flip-flop&apos;s output directly to the next flip-flop&apos;s
          scan input with zero logic in between. Those direct hops are the fastest paths on the chip and prime
          targets for{' '}
          <Link to="/learn/timing/setup-hold" className={INLINE_LINK}>
            hold violations
          </Link>
          ; real designs routinely insert hold-delay buffers along scan chains after CTS.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Separate timing modes and LEC pin constraints</SectionHeading>
        <p className={PROSE}>
          With <Code>scan_en = 0</Code> the chip executes functional logic; with <Code>scan_en = 1</Code> it becomes
          a bank of shift registers. Signoff therefore times the chip in separate modes (functional mode, slow shift
          mode, and at-speed capture mode), and{' '}
          <Link to="/learn/equivalence/miter" className={INLINE_LINK}>
            Equivalence Checking (LEC)
          </Link>{' '}
          constrains <Code>scan_en = 0</Code> so it can prove the scan-inserted netlist still computes the exact
          original RTL function.
        </p>
      </section>

      <IndustryStandards
        intro="Design for Test links physical place and route directly to factory Automatic Test Equipment (ATE) via two standard handoffs."
        standards={[
          {
            name: 'STIL & WGL',
            format: '.stil (IEEE 1450), .wgl',
            role: 'Manufacturing test patterns',
            contains: (
              <p>
                Standard Test Interface Language (and Waveform Generation Language): pin definitions, shift/capture
                clock timing waveforms, and thousands of scan input bitstreams paired with expected output responses
                delivered to the factory tester.
              </p>
            ),
            writtenBy: 'ATPG (Automatic Test Pattern Generation)',
            readBy: 'Gate-level pattern verification & factory ATE test programs',
          },
          {
            name: 'DEF SCANCHAINS & Test-Mode SDC',
            format: '.def, .sdc',
            role: 'Physical chain reordering & test timing',
            contains: (
              <p>
                The <Code>SCANCHAINS</Code> section of DEF lets placement freely reorder flip-flops inside each chain
                to minimize scan wirelength; separate test-mode SDC files define shift and at-speed capture clocks for
                STA.
              </p>
            ),
            writtenBy: 'DFT insertion (then reordered by placement)',
            readBy: 'Placement, routing, static timing signoff, ATPG',
          },
        ]}
        notStandardized="Scan-insertion scripts, embedded scan-compression codecs (EDT / OPMISR), ATPG fault-coverage logs, and ATE tester-specific binary pattern formats vary by vendor."
      />

      <DependsOnThis
        intro="Test logic touches every flip-flop on the chip, creating tight handoffs with implementation, signoff, and manufacturing."
        items={[
          {
            consumer: 'Placement & routing',
            reads: (
              <>
                DEF <Code>SCANCHAINS</Code> so placement can reorder flip-flops along short physical snakes instead of
                criss-crossing the die.
              </>
            ),
            rerun: 'Reordering changes scan connections in the netlist and DEF, so final ATPG runs only on the post-route netlist.',
          },
          {
            consumer: 'Timing signoff & LEC',
            reads: (
              <>
                Test-mode SDCs (shift and capture clocks) and functional-mode LEC pin constraints (
                <Code>scan_en = 0</Code>).
              </>
            ),
            rerun: 'Any scan-chain hold fix or ECO must pass both functional and test-mode STA.',
          },
          {
            consumer: 'Wafer sort & package test (ATE)',
            reads: 'Final verified STIL/WGL patterns (plus memory BIST routines) to screen defective dies before shipping.',
            rerun: 'Any late functional or scan netlist change requires regenerating and re-simulating manufacturing patterns.',
          },
        ]}
      />

      <WordsYoullHear
        intro="Design-for-test terms you will hear from synthesis through factory bring-up."
        terms={[
          { term: 'DFT', said: '"Design for Test"', meaning: 'Extra on-chip structures (scan chains, BIST, boundary scan) built in so factory testers can screen defective silicon rapidly.' },
          { term: 'Scan chain & scan flip-flop', meaning: 'Replacing flip-flops with muxed scan flip-flops stitched into shift registers so testers can load and read every internal state bit.' },
          { term: 'Scan reordering', meaning: 'Letting placement re-sort flip-flops inside each scan chain by physical proximity to cut routing congestion and wirelength.' },
          { term: 'ATPG', said: '"Automatic Test Pattern Generation"', meaning: 'Algorithmic generation of minimal bit patterns maximizing modeled fault coverage.' },
          { term: 'Stuck-at vs. at-speed fault', meaning: 'Static defect holding a node at 0 or 1 vs. timing defect slowing a rising/falling transition past the functional clock edge.' },
          { term: 'Scan compression', meaning: 'On-chip decompressor and compactor feeding hundreds of short internal scan chains from a few tester pins to cut test time.' },
          { term: 'MBIST', said: '"Memory BIST"', meaning: 'Built-In Self-Test controllers placed next to SRAM macros to test millions of memory bitcells at speed.' },
          { term: 'STIL / WGL & ATE', meaning: 'Standard test pattern formats translated into programs running on million-dollar factory Automatic Test Equipment.' },
        ]}
      />
    </>
  );
}

export function TestCostPage({ completedChapters, onChapterCompleted }: TestPageProps) {
  const { data, error } = useTest();
  return (
    <TopicShell
      topic={TEST_TOPIC}
      page={COST_PAGE}
      completedChapters={completedChapters}
      lead="Scan is logic that does nothing in the product. It is paid for in area, in wire, in a little speed on every path and in a second mode that every check has to know about."
    >
      {data ? (
        <>
          <CostLab data={data} />
          <CostFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="the scan cost data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TEST_TOPIC.id, COST_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'hold',
            prompt: 'Scan has just gone into a block. Where would you look first for new hold violations?',
            options: [
              { id: 'a', label: 'On the longest paths through the logic.' },
              { id: 'b', label: 'On the hops of the scan chain, which run from one flip-flop to the next with no logic between.' },
              { id: 'c', label: 'On the input pins of the block.' },
            ],
            correctId: 'b',
            explanation:
              'Hold fails on paths that are too fast, and a wire from one flip-flop straight to the next is as fast as a path gets. In both designs on this page the path with the least hold margin was a hop of the chain.',
          },
          {
            id: 'lec',
            prompt: 'After scan goes in, an equivalence check against the earlier netlist fails at once. What is the most likely reason?',
            options: [
              { id: 'a', label: 'Scan changed what the logic computes.' },
              { id: 'b', label: 'The check was not told that scan enable is held at 0, so it sees new pins and new paths it cannot match.' },
              { id: 'c', label: 'The library is missing the scan flip-flops.' },
            ],
            correctId: 'b',
            explanation:
              'With scan enable at 0 a scan flip-flop does exactly what the plain one did. The flow on this page stopped for that reason: it found two input pins more than before and refused to compare.',
          },
        ]}
      />
    </TopicShell>
  );
}
