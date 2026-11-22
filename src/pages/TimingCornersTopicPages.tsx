import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { CornerId, CornersDesign, CornersDesignData, TimingCheckId, TimingReportPath } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { PathTimeline, TIMELINE_SWATCHES, type SegmentKind, type TimelineRow } from '../components/corners/PathTimeline';
import { INK } from '../design-system';
import {
  CORNERS_PAGE,
  CORNER_ORDER,
  TIMING_FILES_PAGE,
  TIMING_TOPIC,
  VARIATION_PAGE,
  byId,
  conditions,
  corner,
  count,
  ns,
  pathParts,
  ps,
  sharedBuffers,
  shortName,
  useCornersDesign,
  type TimingPageProps,
} from '../components/corners/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';
const INLINE_LINK = 'font-semibold text-ds-mint-deep underline';
const NUM = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
const HEAD_ROW = 'border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted';
const CAPTION = 'border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink';

function DesignPicker({ data, designId, onChange }: { data: CornersDesignData; designId: string; onChange: (id: string) => void }) {
  return (
    <div className="ds-segmented ml-auto" role="radiogroup" aria-label="Design">
      {data.designs.map((d) => (
        <button
          key={d.id}
          type="button"
          role="radio"
          aria-checked={d.id === designId}
          className={`ds-segmented-item ${d.id === designId ? 'is-active' : ''}`}
          onClick={() => onChange(d.id)}
        >
          {d.designName}
        </button>
      ))}
    </div>
  );
}

function StepControls({ steps, index, onChange }: { steps: { id: string; label: string }[]; index: number; onChange: (index: number) => void }) {
  return (
    <>
      <div className="flex gap-2.5">
        <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => onChange(index - 1)}>
          Previous step
        </button>
        <button type="button" className="ds-btn ds-btn-compact ds-btn-primary" disabled={index === steps.length - 1} onClick={() => onChange(index + 1)}>
          Next step
        </button>
      </div>
      <ol className="flex flex-wrap gap-1.5" aria-label="Jump to a step">
        {steps.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              aria-current={i === index ? 'step' : undefined}
              onClick={() => onChange(i)}
              className={`rounded-[8px] border-[1.5px] px-3 py-2 text-[13px] font-semibold transition-colors ${
                i === index
                  ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                  : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
              }`}
            >
              <span className="font-ds-mono font-bold">{i + 1}</span> {s.label}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function Swatch({ color, hatched = false, children }: { color: string; hatched?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ds-ink-body">
      <span
        className="h-3 w-5 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line"
        style={
          hatched
            ? { backgroundImage: `repeating-linear-gradient(45deg, ${INK.separator} 0 2px, ${color} 2px 6px)` }
            : { backgroundColor: color }
        }
        aria-hidden
      />
      {children}
    </span>
  );
}

interface StepText {
  title: string;
  body: ReactNode;
  meters: { label: string; value: string; detail?: string; highlight?: boolean }[];
}

function StepPanel({ index, total, text }: { index: number; total: number; text: StepText }) {
  return (
    <div className="space-y-4 p-5" aria-live="polite">
      <div>
        <p className="font-ds-mono text-xs font-bold text-ds-muted">
          Step {index + 1} of {total}
        </p>
        <h3 className="mt-1.5 font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{text.title}</h3>
        <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-ds-ink-body">{text.body}</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {text.meters.map((m) => (
          <Meter key={m.label} label={m.label} value={m.value} detail={m.detail} highlight={m.highlight} />
        ))}
      </div>
    </div>
  );
}

/** Segments of a path laid end to end so that the bar ends exactly at the reported arrival time. */
function dataSegments(path: TimingReportPath): { start: number; segments: { length: number; kind: SegmentKind }[]; cells: number } {
  const parts = pathParts(path);
  const fromFlop = parts.launchClock.length > 0 || parts.data[0]?.what.endsWith('/Q');
  const segments: { length: number; kind: SegmentKind }[] = [];
  if (parts.launchAt > 0) segments.push({ length: parts.launchAt, kind: 'clock' });
  parts.data.forEach((cell, i) => segments.push({ length: cell.delay, kind: i === 0 && fromFlop ? 'flop' : 'logic' }));
  const drawn = segments.reduce((s, seg) => s + seg.length, 0);
  if (segments.length > 0) segments[segments.length - 1].length += path.arrival - drawn;
  return { start: 0, segments, cells: parts.data.length - (fromFlop ? 1 : 0) };
}

/* -------------------------------------------------------------------------- */
/* 05  Corners and modes                                                       */
/* -------------------------------------------------------------------------- */

type CornerStepId = 'typical' | 'slow' | 'fast' | 'hold';

const CORNER_STEPS: { id: CornerStepId; label: string; shown: CornerId[]; check: TimingCheckId }[] = [
  { id: 'typical', label: 'Typical', shown: ['tt'], check: 'setup' },
  { id: 'slow', label: 'Slow', shown: ['ss', 'tt'], check: 'setup' },
  { id: 'fast', label: 'Fast', shown: ['ss', 'tt', 'ff'], check: 'setup' },
  { id: 'hold', label: 'Hold', shown: ['ss', 'tt', 'ff'], check: 'hold' },
];

function failing(check: { failing: number; endpoints: number }): string {
  return `${count(check.failing)} of ${count(check.endpoints)}`;
}

function describeCornerStep(data: CornersDesignData, d: CornersDesign, id: CornerStepId): StepText {
  const tt = d.scenes.tt.setup;
  const ss = d.scenes.ss.setup;
  const ff = d.scenes.ff.setup;
  const lib = (c: CornerId) => corner(data, c);
  if (id === 'typical') {
    return {
      title: 'The corner the flow used',
      body: (
        <>
          <p>
            Everything in the Implementation part was timed with one library: typical transistors at{' '}
            {conditions(lib('tt'))}. With it, the slowest path of {d.designName} needs {ns(tt.path.arrival)} and must
            arrive by {ns(tt.path.required)}. The bar is the path, the line is the deadline.
          </p>
          <p>
            {tt.worst < 0
              ? `It is late by ${ns(-tt.worst)}. The clock asked of ${d.designName} is faster than this run of the flow achieves, as the earlier pages of this topic showed.`
              : `It arrives with ${ns(tt.worst)} to spare.`}{' '}
            One library is one assumption about the silicon, the supply and the temperature. A real chip will not
            hold still at it.
          </p>
        </>
      ),
      meters: [
        { label: 'Worst setup slack, typical', value: ns(tt.worst, 2, true), highlight: tt.worst >= 0 },
        { label: 'Endpoints that fail', value: failing(tt) },
        { label: 'Clock period', value: ns(d.periodNs, 1) },
        { label: 'Cells on the path', value: `${dataSegments(tt.path).cells}`, detail: 'After the flip-flop it starts at' },
      ],
    };
  }
  if (id === 'slow') {
    const same = shortName(ss.path.start) === shortName(tt.path.start) && shortName(ss.path.end) === shortName(tt.path.end);
    return {
      title: 'The same layout, slow',
      body: (
        <>
          <p>
            Now the same layout, cell for cell and wire for wire, with the slow library: slow transistors at{' '}
            {conditions(lib('ss'))}. Nothing moved, but every cell takes longer. The slowest path needs{' '}
            {ns(ss.path.arrival)}, {(ss.path.arrival / tt.path.arrival).toFixed(1)} times the typical figure, and
            the clock has not waited for it.
          </p>
          <p>
            {same
              ? 'It is the same path as before, only slower.'
              : `It is not even the same path: this one starts at ${shortName(ss.path.start)}, the typical one at ${shortName(tt.path.start)}. Cells do not all slow down by the same factor, so the order of the paths changes from corner to corner.`}
          </p>
        </>
      ),
      meters: [
        { label: 'Worst setup slack, slow', value: ns(ss.worst, 2, true), highlight: ss.worst >= 0 },
        { label: 'Endpoints that fail', value: failing(ss), detail: `${failing(tt)} at typical` },
        { label: 'Slowest path', value: ns(ss.path.arrival), detail: `${ns(tt.path.arrival)} at typical` },
        { label: 'Total negative slack', value: ns(ss.total, 1), detail: 'Summed over the failing endpoints' },
      ],
    };
  }
  if (id === 'fast') {
    return {
      title: 'And fast',
      body: (
        <>
          <p>
            Fast transistors at {conditions(lib('ff'))}. The slowest path needs only {ns(ff.path.arrival)}, and setup
            has more room here than at either other corner.
          </p>
          <p>
            If a chip only had to be fast enough, nobody would look at this corner. It is timed because of the
            other check, in the next step.
          </p>
        </>
      ),
      meters: [
        { label: 'Worst setup slack, fast', value: ns(ff.worst, 2, true), highlight: ff.worst >= 0 },
        { label: 'Endpoints that fail', value: failing(ff) },
        { label: 'Slowest path', value: ns(ff.path.arrival), detail: `${ns(ss.path.arrival)} at slow` },
        { label: 'Slow against fast', value: `${(ss.path.arrival / ff.path.arrival).toFixed(1)} times`, detail: 'Delay of the slowest path' },
      ],
    };
  }
  const hold = CORNER_ORDER.map((c) => ({ c, check: d.scenes[c].hold }));
  const tightest = hold.reduce((a, b) => (b.check.worst < a.check.worst ? b : a));
  return {
    title: 'Hold turns the order around',
    body: (
      <>
        <p>
          Hold asks the opposite question: does new data arrive so soon that it overwrites the value a flip-flop
          is still capturing? The bar is now the quickest path, the line is the earliest moment it may arrive,
          and the bar has to reach past the line.
        </p>
        <p>
          The margin is smallest at the {lib(tightest.c).label.toLowerCase()} corner, {ns(tightest.check.worst)},
          where data races ahead. Setup is decided where cells are slow and hold where they are fast, so no
          single corner can sign off both.
        </p>
      </>
    ),
    meters: [
      ...hold.map(({ c, check }) => ({ label: `Worst hold slack, ${lib(c).label.toLowerCase()}`, value: ns(check.worst, 2, true) })),
      { label: 'Hold violations, all corners', value: count(hold.reduce((s, h) => s + h.check.failing, 0)) },
    ],
  };
}

function CornerLab({ data }: { data: CornersDesignData }) {
  const [designId, setDesignId] = useState('gcd');
  const [index, setIndex] = useState(0);
  const design = byId(data, designId);
  const step = CORNER_STEPS[index];
  const text = describeCornerStep(data, design, step.id);
  const checks = CORNER_ORDER.map((c) => ({ c, check: design.scenes[c][step.check] }));
  const maxNs = Math.max(...checks.flatMap(({ check }) => [check.path.arrival, check.path.required]));
  const rows: TimelineRow[] = checks.map(({ c, check }) => {
    const lib = corner(data, c);
    const drawn = dataSegments(check.path);
    return {
      id: c,
      label: lib.label,
      sublabel: lib.name,
      pending: !step.shown.includes(c),
      start: drawn.start,
      segments: drawn.segments,
      marker: { at: check.path.required, label: check.path.required.toFixed(2) },
      verdict: { pass: check.path.slack >= 0, label: `slack ${ns(check.path.slack, 2, true)}` },
      note: `${shortName(check.path.start)} to ${shortName(check.path.end)}`,
    };
  });
  const shown = checks.filter(({ c }) => step.shown.includes(c));
  const summary = `Worst ${step.check} path of ${design.designName} at ${shown
    .map(({ c, check }) => `the ${corner(data, c).label.toLowerCase()} corner: arrives at ${check.path.arrival.toFixed(2)} ns, required at ${check.path.required.toFixed(2)} ns, slack ${check.path.slack.toFixed(2)} ns`)
    .join('; ')}.`;

  return (
    <LabFrame
      title="One layout, three corners"
      subtitle={`${design.designName}, timed after routing with three libraries of the same cells`}
      provenance="Flow Output"
      provenanceDetail="Each bar is the worst path the timer reported for the finished layout of this course's run of the flow, read with one of three SKY130 Liberty libraries. The typical library is the one the flow used, and its numbers match the flow's own final report. The slow and fast libraries are from the public SKY130 cell library; the flow never saw them. The wire parasitics are the same single extraction in all three."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <StepControls steps={CORNER_STEPS} index={index} onChange={setIndex} />
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <p className="mb-2 px-2 text-[13px] font-semibold text-ds-ink">
            {step.check === 'setup' ? 'Slowest path against its deadline (setup)' : 'Quickest path against the earliest allowed arrival (hold)'}
          </p>
          <div className="overflow-x-auto">
            <PathTimeline rows={rows} maxNs={maxNs} summary={summary} idPrefix="corner-lab" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            <Swatch color={TIMELINE_SWATCHES.clock}>Before the data sets off</Swatch>
            <Swatch color={TIMELINE_SWATCHES.flop}>Flip-flop, clock to output</Swatch>
            <Swatch color={TIMELINE_SWATCHES.logic}>Logic cells</Swatch>
            <Swatch color={TIMELINE_SWATCHES.pass}>Slack to spare</Swatch>
            <Swatch color={TIMELINE_SWATCHES.fail}>Slack missing</Swatch>
          </div>
        </div>
        <StepPanel index={index} total={CORNER_STEPS.length} text={text} />
      </div>
    </LabFrame>
  );
}

const SAMPLE_LABELS: Record<string, string> = {
  inv: 'Inverter, input to output',
  nand: '2-input NAND, input to output',
  clkbuf: 'Clock buffer, input to output',
  clk2q: 'Flip-flop, clock to output',
  setup: 'Flip-flop, setup time',
};

function SampleTable({ data }: { data: CornersDesignData }) {
  const rows = data.samples.filter((s) => SAMPLE_LABELS[s.id]);
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <caption className={CAPTION}>
          The same five lookups in three libraries, for a {data.source.sampleEdgeNs} ns input edge and a {data.source.sampleLoadPf} pF load
        </caption>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" className="px-5 py-2.5 font-bold">What is looked up</th>
            <th scope="col" className="px-4 py-2.5 font-bold">Cell</th>
            {CORNER_ORDER.map((c) => (
              <th key={c} scope="col" className="px-4 py-2.5 text-right font-bold">
                {corner(data, c).label}
                <span className="mt-0.5 block font-medium normal-case tracking-normal">{conditions(corner(data, c))}</span>
              </th>
            ))}
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Slow against fast</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {rows.map((s) => (
            <tr key={s.id}>
              <th scope="row" className="px-5 py-3 text-[14px] font-semibold text-ds-ink">{SAMPLE_LABELS[s.id]}</th>
              <td className="px-4 py-3 font-ds-mono text-[13px] text-ds-ink-body">{s.cell}</td>
              {CORNER_ORDER.map((c) => (
                <td key={c} className={NUM}>
                  {ps(s.ns[c])}
                </td>
              ))}
              <td className={`${NUM} font-bold`}>{(s.ns.ss / s.ns.ff).toFixed(1)} times</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SlackByCornerTable({ data }: { data: CornersDesignData }) {
  const checks: { id: TimingCheckId; label: string }[] = [
    { id: 'setup', label: 'Worst setup slack' },
    { id: 'hold', label: 'Worst hold slack' },
  ];
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-left">
        <caption className={CAPTION}>Worst slack of each finished layout at each corner, in ns, with the number of endpoints that fail</caption>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" rowSpan={2} className="px-5 py-2.5 align-bottom font-bold">Design</th>
            {checks.map((k) => (
              <th key={k.id} scope="colgroup" colSpan={3} className="border-l-[1.5px] border-ds-line px-4 py-2.5 text-center font-bold">
                {k.label}
              </th>
            ))}
          </tr>
          <tr className={HEAD_ROW}>
            {checks.flatMap((k) =>
              CORNER_ORDER.map((c, i) => (
                <th key={`${k.id}-${c}`} scope="col" className={`px-4 py-2.5 text-right font-bold ${i === 0 ? 'border-l-[1.5px] border-ds-line' : ''}`}>
                  {corner(data, c).label}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => (
            <tr key={d.id}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
              {checks.flatMap((k) =>
                CORNER_ORDER.map((c, i) => {
                  const check = d.scenes[c][k.id];
                  return (
                    <td key={`${k.id}-${c}`} className={`${NUM} ${i === 0 ? 'border-l-[1.5px] border-ds-line' : ''}`}>
                      <span className="font-bold">{`${check.worst >= 0 ? '+' : ''}${check.worst.toFixed(2)}`}</span>
                      <span className="mt-0.5 block font-ds-sans text-xs text-ds-muted">
                        {check.failing === 0 ? 'none fail' : `${count(check.failing)} fail`}
                      </span>
                    </td>
                  );
                }),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CornerFindings({ data }: { data: CornersDesignData }) {
  const ss = corner(data, 'ss');
  const tt = corner(data, 'tt');
  const inv = data.samples.find((s) => s.id === 'inv');
  const flop = data.samples.find((s) => s.id === 'clk2q');
  const core = byId(data, 'riscv32i');
  const coreSlow = core.scenes.ss.setup;
  const holdFails = data.designs.reduce((n, d) => n + CORNER_ORDER.reduce((m, c) => m + d.scenes[c].hold.failing, 0), 0);
  return (
    <>
      <section className="mt-12">
        <SectionHeading>What a corner is</SectionHeading>
        <p className={PROSE}>
          Three things that a designer does not control change how fast a cell is. The first is the manufacturing
          process: no two wafers come out alike, and the transistors of one chip can all be a little faster or a
          little slower than intended. The second is the supply voltage, which is allowed a tolerance and sags
          under load. The third is temperature, which depends on where the chip is used and how hard it is
          working. The three together are written PVT.
        </p>
        <p className={PROSE}>
          A corner is one combination of the three, usually an extreme one. The foundry characterizes the whole
          cell library again for each corner it supports, and each result is a Liberty file of its own. The name
          says which: {ss.library} holds the same {count(ss.cells)} cells as the typical library, measured with
          slow transistors at {ss.voltage.toFixed(2)} V and {ss.temperatureC} °C.
        </p>
        <SampleTable data={data} />
        {inv && flop && (
          <p className={`${PROSE} !mt-5`}>
            An inverter that takes {ps(inv.ns.tt)} at the typical corner takes {ps(inv.ns.ss)} at the slow one and{' '}
            {ps(inv.ns.ff)} at the fast one. The flip-flop changes more: from {ps(flop.ns.ff)} to {ps(flop.ns.ss)}.
            The factor differs from cell to cell and from table entry to table entry, which is why a corner needs
            a whole library and not one number to multiply by.
          </p>
        )}
      </section>

      <section className="mt-12">
        <SectionHeading>Which corner decides which check</SectionHeading>
        <SlackByCornerTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          Read the table by its extremes. Setup is worst in the slow column for every design, and hold is
          tightest in the fast column. A design is signed off when both checks pass at every corner on the
          foundry's list, so in practice the slow corner sets how fast the clock may be and the fast corner sets
          how much delay short paths need.
        </p>
        <p className={PROSE}>
          The slow column is also a warning about this course's own runs. The flow optimized each design with
          the typical library only. At the slow corner {count(coreSlow.failing)} of the {count(coreSlow.endpoints)}{' '}
          endpoints of the processor core fail, the worst by {ns(-coreSlow.worst, 1)}. A project that means to
          build the chip gives its tools the slow library from synthesis onward and would end with a slower
          clock or larger cells. Hold{' '}
          {holdFails === 0 ? 'happens to pass everywhere here' : `fails at ${count(holdFails)} endpoints here`},
          with the smallest margins at the fast corner.
        </p>
        <p className={PROSE}>
          Three corners are the least one can say anything with. The public SKY130 library ships more, and on
          modern processes the list is longer for a reason that these numbers do not show: at low supply
          voltages a cell can be slower when it is cold than when it is hot, so the slowest corner is no longer
          simply the hottest, and both have to be timed.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Wires have corners too</SectionHeading>
        <p className={PROSE}>
          Metal varies in manufacturing as well. A layer can come out thicker or thinner, wires wider or
          narrower, the insulator between them thicker or thinner. Each of these moves resistance and
          capacitance, often in opposite directions. So{' '}
          <Link to="/learn/extraction/rc-network" className={INLINE_LINK}>
            extraction
          </Link>{' '}
          is run for several wire corners too, each producing its own parasitics file, and every cell corner is
          paired with the wire corners that can be worst for it.
        </p>
        <p className={PROSE}>
          The open flow used here extracts one set of parasitics, so all three runs above share the same wires.
          Only the cells change between them.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Modes</SectionHeading>
        <p className={PROSE}>
          A chip also does not always do the same thing. In normal operation it runs its function at full clock
          speed. During manufacturing test, its flip-flops are joined into long chains and shifted with a slower
          clock, through paths that normal operation never uses. A block may have a low-power state with some
          clocks stopped. Each of these is a mode, and each has its own{' '}
          <Link to="/learn/timing/constraints" className={INLINE_LINK}>
            constraints file
          </Link>
          : other clocks, other periods, other paths switched off.
        </p>
        <p className={PROSE}>
          Timing must pass in every mode at every corner. One mode with one cell corner and one wire corner is
          called a scenario, a view or, in the timer used here, a scene. Three modes, three cell corners and
          three wire corners already make 27, and real lists are longer. That is where "timed dozens of times"
          comes from, and why the setup that lists the scenarios is a file teams guard carefully. The three
          designs of this course have one mode each, named {data.source.mode} in the script on the last page of
          this topic, so they have {data.corners.length} scenes: {tt.scene} and its two neighbours.
        </p>
        <p className={PROSE}>
          Not every combination can be the worst one, and running all of them costs machines and days. Teams
          work out which scenarios dominate the others and run those in the daily loop, keeping the full list
          for signoff.
        </p>
        <p className={PROSE}>
          Corners move every cell on the chip together. They say nothing about two neighbours being different.
          {' '}
          <Link to={VARIATION_PAGE.path} className={NEXT_LINK}>
            Next: the margins for variation inside one chip
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function TimingCornersPage({ completedChapters, onChapterCompleted }: TimingPageProps) {
  const { data, error } = useCornersDesign();
  return (
    <TopicShell
      topic={TIMING_TOPIC}
      page={CORNERS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Every slack so far came from one library, measured at one voltage and one temperature on typical
          silicon. A chip has to work on all the silicon the factory ships, across its whole range of supply and
          temperature. This page times the same finished layouts again under other conditions and shows why
          the list of conditions grows so long.
        </p>
      }
    >
      {data ? (
        <>
          <CornerLab data={data} />
          <CornerFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="corner data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TIMING_TOPIC.id, CORNERS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'which-corner',
            prompt: 'A block passes setup and hold at the typical corner. Which statement is safe to make?',
            options: [
              { id: 'a', label: 'It will pass at the other corners too, since typical is the middle.' },
              { id: 'b', label: 'Nothing yet. Setup still has to be checked where cells are slow, and hold where they are fast.' },
              { id: 'c', label: 'Only hold needs another look, because setup depends on the clock period alone.' },
            ],
            correctId: 'b',
            explanation:
              'Typical is no bound on either side. Slow cells make long paths late, fast cells make short paths early, and a chip from the factory can be either.',
          },
          {
            id: 'scenario',
            prompt: 'A timing report is headed with the name func_ss_100C_1v60. What does the name most likely identify?',
            options: [
              { id: 'a', label: 'One scenario: the functional mode, timed with the slow library at 100 °C and 1.60 V.' },
              { id: 'b', label: 'The slowest path of the design.' },
              { id: 'c', label: 'A version of the netlist built for hot conditions.' },
            ],
            correctId: 'a',
            explanation:
              'The netlist and layout are the same in every scenario. The name says which mode and which corner this particular run of the timer assumed.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 06  Variation margins                                                       */
/* -------------------------------------------------------------------------- */

type MarginStepId = 'none' | 'derate' | 'removed';

const MARGIN_STEPS: { id: MarginStepId; label: string }[] = [
  { id: 'none', label: 'No margin' },
  { id: 'derate', label: 'Derate' },
  { id: 'removed', label: 'Shared path' },
];

function clockSegments(buffers: { delay: number }[], shared: number, span: number): { length: number; kind: SegmentKind }[] {
  const segments = buffers.map((b, i) => ({ length: b.delay, kind: (i < shared ? 'shared' : 'clock') as SegmentKind }));
  const drawn = segments.reduce((s, seg) => s + seg.length, 0);
  if (segments.length > 0) segments[segments.length - 1].length += span - drawn;
  return segments;
}

function MarginLab({ data }: { data: CornersDesignData }) {
  const [designId, setDesignId] = useState('gcd');
  const [check, setCheck] = useState<TimingCheckId>('hold');
  const [index, setIndex] = useState(0);
  const [pctIndex, setPctIndex] = useState(2);
  const design = byId(data, designId);
  const variation = design.variation[check];
  const stepId = MARGIN_STEPS[index].id;
  const base = variation.steps[0];
  const step = stepId === 'none' ? base : variation.steps[pctIndex];
  const reading = stepId === 'removed' || stepId === 'none' ? step.removed : step.kept;
  const lib = corner(data, variation.corner);
  const parts = pathParts(step.path);
  const shared = sharedBuffers(parts);
  const self = shortName(variation.start) === shortName(variation.end);
  const hold = check === 'hold';
  const early = stepId === 'none' ? undefined : 'made early';
  const late = stepId === 'none' ? undefined : 'made late';
  /** Small slacks read best in ps, large ones in ns. */
  const slackText = (value: number) => (Math.abs(value) < 1 ? ps(value, true) : ns(value, 3, true));
  const data0 = dataSegments(step.path);
  const maxNs = Math.max(
    ...variation.steps.flatMap((s) => [s.path.arrival, s.kept.required, s.removed.required, pathParts(s.path).captureAt]),
  );
  const launchSpan = parts.launchAt;
  const captureSpan = parts.captureAt - parts.captureEdge;
  const apart = captureSpan - launchSpan;
  const rows: TimelineRow[] = [
    {
      id: 'launch',
      label: 'Launch clock',
      sublabel: hold ? early : late,
      start: 0,
      segments: clockSegments(parts.launchClock, shared, launchSpan),
    },
    {
      id: 'capture',
      label: 'Capture clock',
      sublabel: hold ? late : early,
      start: parts.captureEdge,
      segments: clockSegments(parts.captureClock, shared, captureSpan),
      givenBack:
        stepId === 'removed'
          ? { amount: parts.pessimism, label: `${ps(parts.pessimism)} given back`, side: hold ? 'before' : 'after' }
          : stepId === 'derate' && Math.abs(apart) >= 0.0005
            ? { amount: 0, label: `${ps(Math.abs(apart))} ${apart > 0 ? 'later' : 'earlier'} than launch`, side: 'before' }
            : undefined,
    },
    {
      id: 'data',
      label: 'Data',
      sublabel: hold ? early : late,
      start: parts.launchAt,
      segments: data0.segments.slice(1),
      marker: { at: reading.required, label: reading.required.toFixed(3) },
      verdict: { pass: reading.slack >= 0, label: `slack ${slackText(reading.slack)}` },
    },
  ];
  const summary = `${hold ? 'Hold' : 'Setup'} check from ${shortName(variation.start)} to ${shortName(variation.end)} in ${design.designName} at the ${lib.label.toLowerCase()} corner with a derate of ${step.pct} percent: launch clock arrives at ${parts.launchAt.toFixed(3)} ns, capture clock at ${parts.captureAt.toFixed(3)} ns, data at ${step.path.arrival.toFixed(3)} ns, required at ${reading.required.toFixed(3)} ns, slack ${reading.slack.toFixed(3)} ns.`;

  const sharedText =
    shared === 0
      ? 'They share no buffer.'
      : shared === parts.launchClock.length && shared === parts.captureClock.length
        ? `Both pass through the same ${shared} buffers, hatched in the drawing.`
        : `They share the first ${shared} of them, hatched in the drawing.`;

  const text: StepText =
    stepId === 'none'
      ? {
          title: 'One check, no margins',
          body: (
            <>
              <p>
                {hold
                  ? `This is the path with the least hold margin in ${design.designName} at the ${lib.label.toLowerCase()} corner`
                  : `This is the slowest path between two flip-flops in ${design.designName} at the ${lib.label.toLowerCase()} corner`}
                , from {shortName(variation.start)} to {self ? 'itself' : shortName(variation.end)}. Two clock paths
                matter: the one that launches the data and the one that captures it. {sharedText}
              </p>
              <p>
                With no margins every buffer has one delay, whichever clock passes through it
                {Math.abs(apart) < 0.0005
                  ? ', and the two clocks arrive at the same moment.'
                  : `, and the two clocks arrive ${ps(Math.abs(apart))} apart, which is the real skew between the two flip-flops.`}
              </p>
            </>
          ),
          meters: [
            { label: 'Slack of this check', value: slackText(reading.slack), highlight: reading.slack >= 0 },
            { label: 'Derate', value: 'None' },
            { label: 'Launch clock arrives', value: ps(launchSpan) },
            { label: 'Capture clock arrives', value: ps(captureSpan), detail: hold ? undefined : 'After its own edge' },
          ],
        }
      : stepId === 'derate'
        ? {
            title: 'Early gets earlier, late gets later',
            body: (
              <>
                <p>
                  A derate of {step.pct}% shortens every delay on the side that must be early by {step.pct}% and
                  stretches every delay on the side that must be late by {step.pct}%.{' '}
                  {hold
                    ? 'For hold, the launch clock and the data are the early side and the capture clock is the late side.'
                    : 'For setup, the launch clock and the data are the late side and the capture clock is the early side.'}{' '}
                  Slack falls from {slackText(base.removed.slack)} to {slackText(step.kept.slack)}.
                </p>
                <p>
                  Look at the hatched buffers. Both clocks pass through them, and the timer has just assumed
                  that the same buffer is {step.pct}% fast for one clock and {step.pct}% slow for the other, at the
                  same instant.
                </p>
              </>
            ),
            meters: [
              { label: 'Slack of this check', value: slackText(reading.slack), highlight: reading.slack >= 0 },
              { label: 'Lost to the derate', value: ps(base.removed.slack - step.kept.slack) },
              { label: 'Launch clock arrives', value: ps(launchSpan), detail: hold ? 'Early' : 'Late' },
              { label: 'Capture clock arrives', value: ps(captureSpan), detail: hold ? 'Late' : 'Early' },
            ],
          }
        : {
            title: 'Giving back the shared path',
            body: (
              <>
                <p>
                  One buffer cannot be both. The timer finds the part of the clock network that the two clocks
                  share and gives back the difference it invented there: {ps(parts.pessimism)}, the bracket on
                  the capture clock. Slack rises to {slackText(step.removed.slack)}.
                </p>
                <p>
                  {self
                    ? 'Here the two clocks are one clock arriving at one pin, so the whole difference comes back. What the derate still costs is in the data path.'
                    : 'What the derate still costs is real: the data path, and the clock buffers the two flip-flops do not share.'}{' '}
                  The timer does this by default. Reports call the line clock reconvergence pessimism.
                </p>
              </>
            ),
            meters: [
              { label: 'Slack of this check', value: slackText(reading.slack), highlight: reading.slack >= 0 },
              { label: 'Given back', value: ps(parts.pessimism), detail: 'For the shared clock path' },
              { label: 'Still lost to the derate', value: ps(base.removed.slack - step.removed.slack) },
              { label: 'Worst slack in the design', value: ns(step.removed.worst, 3, true), detail: `${hold ? 'Hold' : 'Setup'}, ${lib.label.toLowerCase()} corner` },
            ],
          };

  return (
    <LabFrame
      title="One check, with margins"
      subtitle={`${design.designName}: ${shortName(variation.start)} to ${self ? 'itself' : shortName(variation.end)}, ${lib.label.toLowerCase()} corner`}
      provenance="Flow Output"
      provenanceDetail="Every bar and number is from the timer's report of one path of the finished layout, repeated for each derate with the pessimism on the shared clock path removed and kept. The derates are values chosen for this page to show the mechanism. They are not part of the flow and not the foundry's figures."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <StepControls steps={MARGIN_STEPS} index={index} onChange={setIndex} />
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-3 px-2">
            <div className="flex items-center gap-3">
              <span id="margin-check-label" className="text-[13px] font-semibold text-ds-ink">
                Check
              </span>
              <div className="ds-segmented" role="radiogroup" aria-labelledby="margin-check-label">
                {(['hold', 'setup'] as TimingCheckId[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={k === check}
                    className={`ds-segmented-item ${k === check ? 'is-active' : ''}`}
                    onClick={() => setCheck(k)}
                  >
                    {k === 'hold' ? 'Hold, fast corner' : 'Setup, slow corner'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span id="margin-derate-label" className="text-[13px] font-semibold text-ds-ink">
                Derate
              </span>
              <div className="ds-segmented" role="radiogroup" aria-labelledby="margin-derate-label">
                {variation.steps.slice(1).map((s, i) => (
                  <button
                    key={s.pct}
                    type="button"
                    role="radio"
                    aria-checked={i + 1 === pctIndex}
                    disabled={stepId === 'none'}
                    className={`ds-segmented-item ${i + 1 === pctIndex ? 'is-active' : ''} disabled:opacity-50`}
                    onClick={() => setPctIndex(i + 1)}
                  >
                    {s.pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <PathTimeline rows={rows} maxNs={maxNs} summary={summary} idPrefix="margin-lab" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            <Swatch color={TIMELINE_SWATCHES.clock} hatched>
              Clock buffer both clocks pass through
            </Swatch>
            <Swatch color={TIMELINE_SWATCHES.clock}>Other clock buffer</Swatch>
            <Swatch color={TIMELINE_SWATCHES.flop}>Flip-flop, clock to output</Swatch>
            <Swatch color={TIMELINE_SWATCHES.logic}>Logic cells</Swatch>
            <span className="text-[13px] text-ds-muted">
              The line on the data row is {hold ? 'the earliest moment the data may arrive' : 'the deadline'}.
            </span>
          </div>
        </div>
        <StepPanel index={index} total={MARGIN_STEPS.length} text={text} />
      </div>
    </LabFrame>
  );
}

function DerateTable({ data }: { data: CornersDesignData }) {
  const picks = [0, 5, 10];
  const checks: { id: TimingCheckId; label: string }[] = [
    { id: 'hold', label: 'Worst hold slack, fast corner' },
    { id: 'setup', label: 'Worst setup slack, slow corner' },
  ];
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <caption className={CAPTION}>Worst slack of each whole design under a flat derate, in ns, with shared-path pessimism removed</caption>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" rowSpan={2} className="px-5 py-2.5 align-bottom font-bold">Design</th>
            {checks.map((k) => (
              <th key={k.id} scope="colgroup" colSpan={picks.length} className="border-l-[1.5px] border-ds-line px-4 py-2.5 text-center font-bold">
                {k.label}
              </th>
            ))}
          </tr>
          <tr className={HEAD_ROW}>
            {checks.flatMap((k) =>
              picks.map((p, i) => (
                <th key={`${k.id}-${p}`} scope="col" className={`px-4 py-2.5 text-right font-bold ${i === 0 ? 'border-l-[1.5px] border-ds-line' : ''}`}>
                  {p === 0 ? 'None' : `${p}%`}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => (
            <tr key={d.id}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
              {checks.flatMap((k) =>
                picks.map((p, i) => {
                  const step = d.variation[k.id].steps.find((s) => s.pct === p);
                  return (
                    <td key={`${k.id}-${p}`} className={`${NUM} ${i === 0 ? 'border-l-[1.5px] border-ds-line' : ''}`}>
                      {step ? `${step.removed.worst >= 0 ? '+' : ''}${step.removed.worst.toFixed(3)}` : ''}
                    </td>
                  );
                }),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MarginFindings({ data }: { data: CornersDesignData }) {
  const gcd = byId(data, 'gcd');
  const core = byId(data, 'riscv32i');
  const at = (d: CornersDesign, check: TimingCheckId, pct: number) => d.variation[check].steps.find((s) => s.pct === pct) ?? d.variation[check].steps[0];
  const coreHold0 = at(core, 'hold', 0);
  const coreHold5 = at(core, 'hold', 5);
  const coreSetup0 = at(core, 'setup', 0);
  const coreSetup5 = at(core, 'setup', 5);
  const gcdHold5 = at(gcd, 'hold', 5);
  const gcdParts = pathParts(gcdHold5.path);
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Two copies are never the same</SectionHeading>
        <p className={PROSE}>
          A corner moves the whole chip one way: every cell slow, or every cell fast. Inside one chip there is
          a second, smaller spread. Two copies of the same buffer, a few rows apart, differ because their
          transistors did not print identically, because one sits where the supply has sagged a little further,
          and because one is next to something hot. This is on-chip variation, usually shortened to OCV.
        </p>
        <p className={PROSE}>
          It matters because every timing check compares two things. If the launching side is a little slower
          than the library says and the capturing side a little faster, a path that passes at the corner fails
          on silicon. The timer cannot know which way each cell leans, so it assumes the worst lean for each
          side of each check.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Derates</SectionHeading>
        <p className={PROSE}>
          The simplest way to say this to a timer is a pair of factors, one for delays that must be early and
          one for delays that must be late. They are called derates, and the lab above applies them to one
          check. Applied to whole designs:
        </p>
        <DerateTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          A derate costs in proportion to the delay it is applied to. The hold slack of the processor core
          falls by {ps(coreHold0.removed.worst - coreHold5.removed.worst)} at 5%, because hold paths are short.
          Its setup slack at the slow corner falls by {ps(coreSetup0.removed.worst - coreSetup5.removed.worst)},
          because the slowest path is long and every cell on it is stretched. Margins of a few percent are
          paid for in clock frequency.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>The shared clock path</SectionHeading>
        <p className={PROSE}>
          Derating both sides of a check makes the timer contradict itself wherever the two sides pass through
          the same cell. In gcd, the check in the lab has a flip-flop capturing its own output, so the launch
          clock and the capture clock are the same edge at the same pin. With a 5% derate the timer still
          computes two arrival times for it, {ps(gcdParts.launchAt)} and {ps(gcdParts.captureAt - gcdParts.captureEdge)},
          and then gives the {ps(gcdParts.pessimism)} between them back.
        </p>
        <p className={PROSE}>
          The correction has several names for the same thing: clock reconvergence pessimism removal, common
          path pessimism removal, CRPR, CPPR. It is why the shape of the{' '}
          <Link to="/learn/clock-tree/tree" className={INLINE_LINK}>
            clock tree
          </Link>{' '}
          matters beyond skew. Two flip-flops that share most of their clock path lose little to derates. Two
          that part ways at the root carry the full margin on every buffer.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Clock uncertainty</SectionHeading>
        <p className={PROSE}>
          Derates scale delays. One more margin is a plain subtraction. The clock edge itself does not arrive
          at perfectly even intervals: its source jitters, so one cycle can be a little shorter than the last.
          The constraints state this as clock uncertainty, in time units, separately for setup and hold, and the
          timer takes it straight off the slack of every check on that clock. Teams often add a little more on
          top as margin in hand.
        </p>
        <p className={PROSE}>
          Before the clock tree is built, the same setting does a second job: it stands in for the skew that
          the tree will have. After the tree is built that part is removed, because the real skew is now in
          the clock paths.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Beyond one number</SectionHeading>
        <p className={PROSE}>
          A flat derate treats a path of two cells and a path of forty alike. That is too harsh on the long
          one: random differences between cells partly cancel along a path, so forty cells are never all at
          their worst together. Later methods take this into account. One gives the timer a table of derates by
          the number of cells on the path and the distance it covers, known as AOCV. A newer one puts the
          spread of every cell into the library itself, as a statistical value next to each delay, and lets
          the timer add them up properly along each path. That is known as POCV, and the library format that
          carries it as LVF.
        </p>
        <p className={PROSE}>
          On modern processes the statistical form is the normal one, and the flat derate of this page is
          what it replaced. The SKY130 libraries carry no such data, so this course can show only the flat
          form.{' '}
          <Link to={TIMING_FILES_PAGE.path} className={NEXT_LINK}>
            Next: read the scenes, the margins and the report
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function TimingVariationPage({ completedChapters, onChapterCompleted }: TimingPageProps) {
  const { data, error } = useCornersDesign();
  return (
    <TopicShell
      topic={TIMING_TOPIC}
      page={VARIATION_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Corners cover what differs from chip to chip. They assume that inside one chip every copy of a cell
          behaves exactly like the library entry. It does not. This page adds the margins that cover the
          difference, on one real check, and shows what each costs.
        </p>
      }
    >
      {data ? (
        <>
          <MarginLab data={data} />
          <MarginFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="corner data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TIMING_TOPIC.id, VARIATION_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'sides',
            prompt: 'In a hold check with derates, which delays does the timer make shorter?',
            options: [
              { id: 'a', label: 'The capture clock path only.' },
              { id: 'b', label: 'The launch clock path and the data path, since hold fails when data arrives too early.' },
              { id: 'c', label: 'All delays, by the same factor.' },
            ],
            correctId: 'b',
            explanation:
              'Each check has a side that hurts when it is early and a side that hurts when it is late. For hold, early data against a late capture clock is the bad case, so launch and data are shortened and capture is stretched.',
          },
          {
            id: 'crpr',
            prompt: 'A report shows a line "clock reconvergence pessimism" that improves slack by 20 ps. Where does it come from?',
            options: [
              { id: 'a', label: 'The timer assumed shared clock buffers were both early and late, and corrects that.' },
              { id: 'b', label: 'The clock tree was rebuilt with less skew.' },
              { id: 'c', label: 'A bonus the tool grants to short paths.' },
            ],
            correctId: 'a',
            explanation:
              'Nothing in the design changed. The line removes a contradiction in the analysis: one buffer cannot be fast for the launch clock and slow for the capture clock at the same moment.',
          },
        ]}
      />
    </TopicShell>
  );
}
