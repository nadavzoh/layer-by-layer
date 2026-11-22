import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { BoundaryCheck, BoundaryKind, BudgetDesign, HierarchyData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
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
  Swatch,
  count,
  type PanelMeter,
  type StepText,
} from '../components/course/LabParts';
import { PathTimeline, TIMELINE_SWATCHES, type SegmentKind, type TimelineRow } from '../components/corners/PathTimeline';
import { ns } from '../components/corners/shared';
import {
  BUDGETS_PAGE,
  HANDOFFS_PAGE,
  HIERARCHY_TOPIC,
  fileSize,
  useHierarchy,
  type HierarchyPageProps,
} from '../components/hierarchy/shared';

const SLIP_PAGE = '/learn/rtl/constraints';

/* -------------------------------------------------------------------------- */
/* 03  Sharing a clock period across a boundary                                */
/* -------------------------------------------------------------------------- */

type ShareId = 'built' | number;

const KINDS: { kind: BoundaryKind; label: string; sub: string; from: string; to: string }[] = [
  { kind: 'in2reg', label: 'Into the block', sub: 'pin to flip-flop', from: 'pin', to: 'flip-flop' },
  { kind: 'reg2out', label: 'Out of the block', sub: 'flip-flop to pin', from: 'flip-flop', to: 'pin' },
  { kind: 'in2out', label: 'Straight through', sub: 'pin to pin', from: 'pin', to: 'pin' },
];

function checksAt(design: BudgetDesign, share: ShareId): Record<BoundaryKind, BoundaryCheck | null> {
  if (share === 'built') return design.asBuilt;
  return design.shares.find((s) => s.pct === share) ?? design.asBuilt;
}

/** Time left for the outside on a path, read back from its slack: whatever the clock and the block did not use. */
function outsideNs(design: BudgetDesign, kind: BoundaryKind, check: BoundaryCheck): number {
  const p = design.paths[kind];
  if (!p) return 0;
  return Math.max(0, p.deadlineNs - p.clockNs - p.insideNs - check.worst);
}

function budgetRow(design: BudgetDesign, k: (typeof KINDS)[number], check: BoundaryCheck | null): TimelineRow {
  const path = design.paths[k.kind];
  const blank = { id: k.kind, label: k.label, pending: true, start: 0, segments: [] };
  if (!path) return { ...blank, sublabel: 'no such path' };
  if (!check) return { ...blank, sublabel: 'not checked' };
  const each = outsideNs(design, k.kind, check) / (k.kind === 'in2out' ? 2 : 1);
  const outside: { length: number; kind: SegmentKind } = { length: each, kind: 'flop' };
  return {
    id: k.kind,
    label: k.label,
    sublabel: k.sub,
    start: 0,
    segments: [
      { length: path.clockNs, kind: 'clock' },
      ...(k.kind !== 'reg2out' ? [outside] : []),
      { length: path.insideNs, kind: 'logic' },
      ...(k.kind !== 'in2reg' ? [outside] : []),
    ],
    marker: { at: path.deadlineNs, label: path.deadlineNs.toFixed(2) },
    verdict: { pass: check.worst >= 0, label: `slack ${ns(check.worst, 2, true)}` },
    note: `${k.from} ${path.start} to ${k.to} ${path.end}`,
  };
}

function kindMeter(design: BudgetDesign, k: (typeof KINDS)[number], check: BoundaryCheck | null): PanelMeter {
  if (!design.paths[k.kind]) return { label: k.label, value: 'None', detail: 'No such path in this design' };
  if (!check) return { label: k.label, value: 'Not checked', detail: 'No arrival time on the inputs', highlight: true };
  return {
    label: k.label,
    value: ns(check.worst, 2, true),
    detail: check.failing === 0 ? `All ${count(check.endpoints)} endpoints pass` : `${count(check.failing)} of ${count(check.endpoints)} endpoints fail`,
    highlight: check.failing > 0,
  };
}

function describeBudget(design: BudgetDesign, share: ShareId): StepText {
  const checks = checksAt(design, share);
  const meters = KINDS.map((k) => kindMeter(design, k, checks[k.kind]));
  const period = design.periodNs;
  const out = checks.reg2out;
  const outShare = out ? outsideNs(design, 'reg2out', out) : 0;
  const kept = (text: string): PanelMeter => ({ label: 'Kept for the outside', value: `${outShare.toFixed(2)} ns`, detail: text });
  const registered = !design.paths.in2out;

  if (registered) {
    const half = design.shares[design.shares.length - 1];
    const least = Math.min(...KINDS.map((k) => half[k.kind]?.worst ?? Infinity));
    const inside = Math.max(...KINDS.map((k) => design.paths[k.kind]?.insideNs ?? 0));
    return {
      title: share === 'built' ? `As built: ${design.builtWithPct}% kept, everything passes` : `${share}% kept at every pin`,
      body: (
        <>
          <p>
            This design has flip-flops at its pins. Each output comes straight from a flip-flop, and each input
            passes through little logic before it reaches one. The slowest crossing path spends{' '}
            {inside.toFixed(2)} ns inside the block.
          </p>
          <p>
            Whatever the outside keeps, up to half the period, both kinds of path pass, with {least.toFixed(2)} ns
            to spare at worst. No path leads straight through. Compare this with the other design at any setting.
          </p>
        </>
      ),
      meters: [...meters, kept(`${Math.round((outShare / period) * 100)}% of ${period} ns, at every input and output`)],
    };
  }

  if (share === 'built') {
    return {
      title: 'As built: only the outputs were checked',
      body: (
        <>
          <p>
            The constraints this block was built with keep a fifth of the period, {outShare.toFixed(2)} ns, for
            whatever is outside each pin. The outputs were checked against that
            {out ? `, and ${count(out.failing)} of ${count(out.endpoints)} miss it, by up to ${Math.abs(out.worst).toFixed(2)} ns.` : '.'}
          </p>
          <p>
            No input was given an arrival time, because of the one-character slip read in{' '}
            <Link to={SLIP_PAGE} className={INLINE_LINK}>
              Specification &amp; RTL
            </Link>
            . Paths that start at an input pin were never timed, so no report could show them failing. Choose a
            share to time them.
          </p>
        </>
      ),
      meters: [...meters, kept('At the outputs. The inputs have no constraint')],
    };
  }

  const into = design.paths.in2reg;
  if (share === 0) {
    return {
      title: 'Nothing kept, and the inputs still fail',
      body: (
        <>
          <p>
            At 0% the outside gets no time at all. Inputs arrive at the very start of the cycle and outputs may
            be used at its very end. No real chip could offer that. The outputs now pass.
          </p>
          <p>
            Paths from the inputs fail anyway. {into?.start} needs {into?.insideNs.toFixed(2)} ns inside the block
            to reach a flip-flop, and the clock period is {period} ns. No budget repairs that. The block has to
            change, or the clock does.
          </p>
        </>
      ),
      meters: [...meters, kept('Nothing, on either side')],
    };
  }
  return {
    title: `${share}% kept at every pin`,
    body: (
      <>
        <p>
          Each input now arrives {outShare.toFixed(2)} ns into the cycle and each output is needed{' '}
          {outShare.toFixed(2)} ns before its end. A path straight through pays twice, once at each pin, so it
          falls behind fastest.
        </p>
        <p>
          The counts are what the two teams would argue about. Each failing endpoint is a path that one side
          must shorten or the other must give time to.
          {share === 20 ? ' This is the share the block was meant to be built with.' : ''}
        </p>
      </>
    ),
    meters: [...meters, kept(`${share}% of ${period} ns, at every input and output`)],
  };
}

function BudgetLab({ data }: { data: HierarchyData }) {
  const designs = data.budgets.designs;
  const [designId, setDesignId] = useState(designs[0].id);
  const [share, setShare] = useState<ShareId>('built');
  const design = designs.find((d) => d.id === designId) ?? designs[0];
  const checks = checksAt(design, share);
  const rows = KINDS.map((k) => budgetRow(design, k, checks[k.kind]));
  // One axis for every setting of a design, so that the bars grow and the scale stays put.
  const maxNs = Math.max(
    ...KINDS.flatMap((k) => {
      const p = design.paths[k.kind];
      if (!p) return [0];
      return [p.deadlineNs, ...design.shares.map((s) => p.deadlineNs - (s[k.kind]?.worst ?? 0))];
    }),
  );
  const summary = `Paths across the pins of ${design.name}, ${share === 'built' ? 'as built' : `with ${share}% of the period kept for the outside`}: ${KINDS.map((k) => {
    const c = checks[k.kind];
    if (!design.paths[k.kind]) return `${k.label.toLowerCase()}, no such path`;
    if (!c) return `${k.label.toLowerCase()}, not checked`;
    return `${k.label.toLowerCase()}, worst slack ${c.worst.toFixed(2)} ns with ${c.failing} of ${c.endpoints} endpoints failing`;
  }).join('; ')}.`;

  return (
    <LabFrame
      title="One clock period, shared across the pins of a block"
      subtitle={`${design.name}, ${design.periodNs} ns clock, ${design.inputs} inputs and ${design.outputs} outputs, timed after routing`}
      provenance="Flow Output"
      provenanceDetail="The finished layout of each design from this course's run of the flow, timed by the open-source timer with the typical library and the extracted wires. As built uses the constraints the flow finished with. For each share, the input and output delays were set to that fraction of the period on every pin and the timer was run again. Each bar is the slowest path of its kind, and each count is of endpoints with negative slack. Nothing was placed or routed again."
    >
      <div className={LAB_TOOLBAR}>
        <span className="text-[13px] font-semibold text-ds-muted" id="budget-share-label">
          Kept for the outside
        </span>
        <Choice<ShareId>
          label="Share of the period kept for the outside"
          value={share}
          onChange={setShare}
          options={[{ id: 'built', label: 'As built' }, ...data.budgets.shares.map((s) => ({ id: s as ShareId, label: `${s}%` }))]}
        />
        <Choice label="Design" className="ml-auto" value={designId} onChange={setDesignId} options={designs.map((d) => ({ id: d.id, label: d.name }))} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <p className="mb-2 px-2 text-[13px] font-semibold text-ds-ink">Slowest path of each kind against its deadline</p>
          <div className="overflow-x-auto">
            <PathTimeline rows={rows} maxNs={maxNs} summary={summary} idPrefix="budget-lab" />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={TIMELINE_SWATCHES.clock}>Clock delay</Swatch>
            <Swatch color={TIMELINE_SWATCHES.flop}>Kept for the outside</Swatch>
            <Swatch color={TIMELINE_SWATCHES.logic}>Inside the block</Swatch>
            <Swatch color={TIMELINE_SWATCHES.pass}>Early by</Swatch>
            <Swatch color={TIMELINE_SWATCHES.fail}>Late by</Swatch>
          </div>
        </div>
        <LabPanel kicker={design.name} text={describeBudget(design, share)} />
      </div>
    </LabFrame>
  );
}

function cell(check: BoundaryCheck | null): ReactNode {
  if (!check) return <span className="font-ds-sans text-ds-muted">not checked</span>;
  return (
    <>
      {ns(check.worst, 2, true)}
      <span className="ml-3 inline-block min-w-[78px] font-ds-sans text-ds-muted">{count(check.failing)} fail</span>
    </>
  );
}

function BudgetFindings({ data }: { data: HierarchyData }) {
  const core = data.budgets.designs[0];
  const through = core.paths.in2out;
  const m = data.block.model;
  const flops = data.block.inside.flops;
  const zero = core.shares[0].in2reg;
  const rows: { label: string; checks: Record<BoundaryKind, BoundaryCheck | null> }[] = [
    { label: 'As built', checks: core.asBuilt },
    ...core.shares.map((s) => ({ label: `${s.pct}%`, checks: s })),
  ];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>What a budget is</SectionHeading>
        <p className={PROSE}>
          A path that crosses a boundary has two owners. Neither can time the whole of it until both blocks have
          layouts, and by then it is late to learn that the two halves do not fit in one period. So the period
          is divided beforehand. Each block is told, pin by pin, how late its inputs will arrive and how early
          its outputs are needed. Those statements are the input delays and output delays of the block's
          constraints.
        </p>
        <p className={PROSE}>
          The numbers start as a guess, a fixed share of the period like the fifth used here. As the blocks and
          the top level take shape they are replaced by figures from real timing runs, and argued over. A block
          that cannot meet its share asks the other side for time, and what one side is given the other gives
          up: on every crossing path, the two shares and the wire between the blocks must add up to no more
          than one period.
        </p>
        <p className={PROSE}>
          The rule holds only if someone checks it. Each team's report compares its own half with its own
          budget. Two reports can both be clean while the shares they assumed add up to more than a period.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What each share finds</SectionHeading>
        <p className={PROSE}>
          The whole sweep for {core.name}, as a table. Each cell holds the worst slack of that kind of path and
          the number of endpoints that fail.
        </p>
        <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <caption className={CAPTION}>
              {core.name}: worst slack in ns and failing endpoints, by share of the {core.periodNs} ns period kept for the outside
            </caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-5 py-3 font-bold">Kept outside</th>
                {KINDS.map((k) => (
                  <th key={k.kind} scope="col" className="px-4 py-3 text-right font-bold">
                    {k.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className="px-5 py-3 text-[14px] font-bold text-ds-ink">
                    {r.label}
                  </th>
                  {KINDS.map((k) => (
                    <td key={k.kind} className={NUM}>
                      {cell(r.checks[k.kind])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          The first row is what the flow reported, and it looks like a block with a small problem at its
          outputs. Every other row shows a block that cannot meet a {core.periodNs} ns clock at all. Even
          with nothing kept for the outside, {count(zero?.failing ?? 0)} endpoints fail on paths from the
          inputs{zero?.failing === flops ? ', as many as the block has flip-flops' : ''}.
        </p>
        <p className={PROSE}>
          The reason is in the architecture. This core runs each instruction in one cycle, and its memories are
          outside it. An instruction arrives at {through?.start.replace(/\[\d+\]$/, '')}, is decoded, reads its
          registers, passes through the adder, and leaves at {through?.end.replace(/\[\d+\]$/, '')} as a memory
          address, without meeting a flip-flop on the way. That path alone takes {through?.insideNs.toFixed(2)}{' '}
          ns. The timing model on the first page said the same thing in one number: {m.inputs[0].pin} was needed{' '}
          {m.inputs[0].setupNs.toFixed(2)} ns before the clock edge.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Registered boundaries</SectionHeading>
        <p className={PROSE}>
          The usual cure is a rule for the RTL: put a flip-flop directly behind every input of a block, or
          directly before every output, or both. A crossing path then holds a flip-flop, a wire and a
          flip-flop, with a little logic at most. The budget is easy to state and easy to meet, and the timing
          model loses its straight-through entries, which were {count(m.arcs.through)} of the{' '}
          {count(m.arcs.total)} in the model of this core.
        </p>
        <p className={PROSE}>
          The price is a clock cycle. Data that crosses a registered boundary arrives one cycle later than data
          that does not. Where the design cannot spare the cycle, as in a core that does everything in one, the
          boundary is drawn somewhere else, or the path is budgeted by hand and watched for the rest of the
          project.
        </p>
        <p className={PROSE}>
          <Link to={`/learn/${HIERARCHY_TOPIC.id}/${HANDOFFS_PAGE.slug}`} className={NEXT_LINK}>
            Next: the files behind this topic, and who depends on them <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function HierarchyBudgetsPage({ completedChapters, onChapterCompleted }: HierarchyPageProps) {
  const { data, error } = useHierarchy();
  return (
    <TopicShell
      topic={HIERARCHY_TOPIC}
      page={BUDGETS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A path that leaves one block and ends in another has to fit in one clock period, like any other path.
          But each half belongs to a different team, built at a different time. This page times the paths that
          cross the pins of two finished designs while the share of the period left for the other side is
          changed.
        </p>
      }
    >
      {data ? (
        <>
          <BudgetLab data={data} />
          <BudgetFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="budget data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(HIERARCHY_TOPIC.id, BUDGETS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'sum',
            prompt: 'Block A is built assuming its output may use 60% of the period. Block B, which receives that signal, is built assuming it may use 60% as well. Both timing reports are clean. What is true?',
            options: [
              { id: 'a', label: 'The path works, since both blocks met their constraints.' },
              { id: 'b', label: 'The path needs up to 120% of a period, and neither report can show it.' },
              { id: 'c', label: 'The timer of block B would have reported the conflict.' },
            ],
            correctId: 'b',
            explanation:
              'Each report checks one half of the path against the share that block assumed. Whether the shares add up to one period is a question about both blocks at once, and is answered only at the level above.',
          },
          {
            id: 'through',
            prompt: 'In the lab, raising the share kept for the outside hurt the straight-through paths twice as fast as the others. Why?',
            options: [
              { id: 'a', label: 'They pass through twice as much logic.' },
              { id: 'b', label: 'They cross two pins, an input and an output, and the outside keeps its share at each.' },
              { id: 'c', label: 'The timer applies a double margin to paths with no flip-flop.' },
            ],
            correctId: 'b',
            explanation:
              'A path from a flip-flop to a pin gives up one share, at the output. A path from pin to pin gives up one where it enters and one where it leaves, and what remains has to cover all the logic between.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 04  What teams hand each other                                              */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} ${ex.lineCount === 1 ? 'line' : 'lines'}`;
}

function buildFiles(data: HierarchyData): AnatomyFile[] {
  const f = data.files;
  const b = data.block;
  const m = b.model;
  const sdc = data.budgets.finalSdc;
  const core = data.budgets.designs[0];
  const fifth = (core.periodNs * 0.2).toFixed(1);
  const macro = data.memory.macros.find((x) => x.name === data.memory.compare.macro) ?? data.memory.macros[0];
  const t = data.memory.timing;
  const inputs = b.pins.filter((p) => p.dir === 'in').length;
  return [
    {
      id: 'sdc',
      label: 'The budget',
      fileName: f.sdc.name,
      meta: `${lines(f.sdc)}. The constraints ${b.name} was built with. Its last two lines are the whole budget of the block.`,
      segments: f.sdc.segments,
      notes: {
        'sd-period': {
          title: 'The clock period',
          body: <p>{core.periodNs} ns. Every budget in this file is a fraction of this number.</p>,
        },
        'sd-share': {
          title: 'The share for the outside',
          body: (
            <p>
              A fifth of the period is set aside for whatever is outside each pin. It is a guess by whoever wrote
              the file. Nothing was timed to arrive at it.
            </p>
          ),
        },
        'sd-clock': {
          title: 'The real clock',
          body: <p>A clock of that period, arriving at the clock pin of the block.</p>,
        },
        'sd-virtual': {
          title: 'A clock with no pin',
          body: (
            <p>
              The second clock is created without a port, so it is attached to nothing in the block. It stands
              for the clock of the flip-flops outside: the ones that send data in and the ones that take data
              out. Input and output delays are measured against it.
            </p>
          ),
        },
        'sd-latency': {
          title: 'Clock delay, inside and outside',
          body: (
            <p>
              Both clocks are said to reach their flip-flops 0.775 ns after they tick. Once the clock tree is
              built, the timer uses the real delay of the tree for the first line, up to {m.insertionNs.toFixed(2)}{' '}
              ns in this layout, and keeps the stated one for the clock outside. The two have to agree, or every
              crossing path is wrong by the difference.
            </p>
          ),
          readBy: 'The timer',
        },
        'sd-loop': {
          title: 'The slip, again',
          body: (
            <p>
              This loop is meant to collect every input except the clock.{' '}
              <Link to={SLIP_PAGE} className={INLINE_LINK}>
                Specification &amp; RTL
              </Link>{' '}
              read it closely: the dollar sign makes it append to a variable with an empty name, and{' '}
              <code>non_clock_inputs</code> stays empty.
            </p>
          ),
        },
        'sd-in': {
          title: 'An input budget for no pins',
          body: (
            <p>
              A fifth of the period, {fifth} ns, against the clock outside, for an empty list of ports. This
              line was meant to be the block's whole input budget. The constraints of the finished layout hold{' '}
              {sdc.inputDelays} input delays.
            </p>
          ),
        },
        'sd-out': {
          title: 'The output budget',
          body: (
            <p>
              The same {fifth} ns for every output: each must be ready that long before the end of the cycle.
              The constraints of the finished layout hold {sdc.outputDelays} of these, one for each output pin.
            </p>
          ),
        },
      },
    },
    {
      id: 'abstract',
      label: 'The abstract',
      fileName: f.abstract.name,
      meta: `${lines(f.abstract)}, ${fileSize(b.bytes.abstract)}. Written by the place and route tool from the finished layout of ${b.name}.`,
      segments: f.abstract.segments,
      notes: {
        'lf-macro': {
          title: 'A block, in the format of a cell',
          body: (
            <p>
              This is the format that describes the shape of every standard cell. The class is what differs: a
              block is placed as an object of its own, anywhere, and not in a row.
            </p>
          ),
          readBy: 'Floorplanning, placement and routing of the level above',
        },
        'lf-size': {
          title: 'The outline',
          body: <p>Width and height in um. This line is all the level above knows about the shape of the block.</p>,
        },
        'lf-clk': {
          title: 'The clock pin',
          body: (
            <p>
              A name, a direction, and one rectangle of metal on a named layer, here 0.8 um long at the left
              edge. A wire of the level above has to end on this rectangle.
            </p>
          ),
        },
        'lf-pin': {
          title: `One of ${b.pins.length} signal pins`,
          body: (
            <p>
              Each bit of each bus is a pin of its own. This one is on a different layer from the clock pin and
              touches the top edge. {inputs} pins are inputs and {b.pins.length - inputs} are outputs.
            </p>
          ),
        },
        'lf-power': {
          title: 'Power',
          body: (
            <p>
              The supply is a pin too, with {b.power[0].straps.length} long straps on the top metal layer. Its
              use tells the tools to connect it to the power grid and not to route it as a signal.
            </p>
          ),
        },
        'lf-obs': {
          title: 'Everything else',
          body: (
            <p>
              OBS is short for obstruction. One rectangle the size of the block on each of{' '}
              {b.blockedLayers.length} layers. Written without merging, with every wire as its own rectangle,
              the same abstract is {fileSize(b.bytes.abstractDetailed)}.
            </p>
          ),
        },
      },
    },
    {
      id: 'model',
      label: 'The timing model',
      fileName: f.model.name,
      meta: `${lines(f.model)}, ${fileSize(b.bytes.model)}. Written by the timer from the same layout. ${count(m.arcs.total)} timing entries on ${b.pins.length} pins.`,
      segments: f.model.segments,
      notes: {
        'tm-cell': {
          title: 'The block as one library cell',
          body: (
            <p>
              The format is that of the cell library. The whole block appears as a single cell, marked as a
              macro, so every tool that can time a NAND gate can time this.
            </p>
          ),
          readBy: 'Timing of the level above',
        },
        'tm-clock': {
          title: 'The clock pin',
          body: <p>Entries on the other pins refer back to this pin by name.</p>,
        },
        'tm-tree': {
          title: 'Clock delay inside the block',
          body: (
            <p>
              The longest delay from the clock pin to a flip-flop inside, {m.insertionNs.toFixed(2)} ns for a
              rising edge. The level above needs it to balance its own clock tree against the one in here.
            </p>
          ),
        },
        'tm-through': {
          title: 'Straight through',
          body: (
            <p>
              This entry sits in the description of output {m.through[0].to}. It is a delay from input{' '}
              {m.through[0].from} with no flip-flop between: combinational. The seven values are for seven
              loads on the output, in pF, lightest first.
            </p>
          ),
        },
        'tm-edge': {
          title: 'Clock to output',
          body: (
            <p>
              The same output, measured from the rising edge at the clock pin: ready a little over{' '}
              {core.periodNs} ns later into the lightest load. That is more than one period before the wire
              to the next block has been counted.
            </p>
          ),
        },
        'tm-input': {
          title: 'An input pin',
          body: <p>{m.inputs[0].pin}, the input with the largest requirement in the model.</p>,
        },
        'tm-hold': {
          title: 'Hold',
          body: (
            <p>
              How long the input must stay unchanged after the clock edge. The number is negative: the input
              may change more than a nanosecond before the edge without harm.
            </p>
          ),
        },
        'tm-setup': {
          title: 'Setup',
          body: (
            <p>
              The input must be stable {m.inputs[0].setupNs.toFixed(2)} ns before the clock edge at the clock
              pin. The period is {core.periodNs} ns. No signal sent on one edge can arrive that long before
              the next one, which is what page 3 found.
            </p>
          ),
        },
      },
    },
    {
      id: 'ram',
      label: 'A memory\'s timing',
      fileName: f.ram.name,
      meta: `${lines(f.ram)}, ${fileSize(macro.bytes.lib)}. Written by the memory generator for the ${macro.words} by ${macro.wordBits} macro of page 2.`,
      segments: f.ram.segments,
      notes: {
        'rm-cell': {
          title: 'A memory, declared',
          body: (
            <p>
              An address of 8 bits selects one of {macro.words} words, and a word is {macro.wordBits} bits wide.
              Tools that check or test memories read this group.
            </p>
          ),
        },
        'rm-area': {
          title: 'Area',
          body: <p>In um2. It is the outline of the abstract, {macro.widthUm.toFixed(2)} by {macro.heightUm.toFixed(3)} um, multiplied out.</p>,
        },
        'rm-leak': {
          title: 'Leakage',
          body: <p>The power the macro draws while doing nothing, about {t.leakageMw.toFixed(2)} mW in the units of this file.</p>,
        },
        'rm-din': {
          title: 'The data input',
          body: (
            <p>
              A bus of {macro.wordBits} pins, each with the capacitance it presents to its driver. The group
              below says what the bus is for: written to the word selected by addr0 when clk0 ticks.
            </p>
          ),
        },
        'rm-setup': {
          title: 'Setup, as on a flip-flop',
          body: (
            <p>
              Data must be stable {t.setupNs} ns before the rising edge of the clock. All nine entries of the
              table are the same number. A table for a standard cell, measured by circuit simulation, has
              nine different ones.
            </p>
          ),
          readBy: 'Synthesis and every timing run',
        },
        'rm-dout': {
          title: 'The data output',
          body: (
            <p>
              The word that was read. The output has a largest load it may drive, in pF. A tool that wires
              this pin to many places has to add a buffer first.
            </p>
          ),
        },
        'rm-edge': {
          title: 'Ready after the falling edge',
          body: (
            <p>
              This memory delivers its word {t.outputNs[0]} to {t.outputNs[1]} ns after the falling edge of the
              clock, depending on load. A flip-flop that takes the word on the next rising edge leaves the path
              half a period, not a whole one.
            </p>
          ),
        },
        'rm-clk': {
          title: 'The clock pin',
          body: <p>Marked as a clock, so that the timer treats the macro as it treats a flip-flop.</p>,
        },
        'rm-pulse': {
          title: 'Shortest clock pulse',
          body: (
            <p>
              The clock must stay high, and low, for at least this long. It is a check on the clock itself,
              and the timer makes it at the clock pin of every memory and flip-flop.
            </p>
          ),
        },
      },
    },
  ];
}

const VIEWS_SCRIPT = `cat > views.tcl <<'EOF'
read_liberty platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib
read_db results/sky130hd/gcd/base/6_final.odb
read_sdc results/sky130hd/gcd/base/6_final.sdc
read_spef results/sky130hd/gcd/base/6_final.spef
write_abstract_lef -bloat_occupied_layers gcd.lef
write_timing_model gcd.lib
EOF
../tools/install/OpenROAD/bin/openroad -no_init -exit views.tcl`;

const LOOK_SCRIPT = `ls -l results/sky130hd/gcd/base/6_final.def gcd.lef gcd.lib
grep SIZE gcd.lef
grep -c "^  PIN " gcd.lef
grep -c setup_rising gcd.lib
grep -c rising_edge gcd.lib
grep -c combinational gcd.lib`;

export function HierarchyHandoffsPage({ completedChapters, onChapterCompleted }: HierarchyPageProps) {
  const { data, error } = useHierarchy();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={HIERARCHY_TOPIC}
      page={HANDOFFS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Between teams, a block is a handful of files. This page reads four of them: the constraints that
          carry a block's budget, the abstract and the timing model that the level above loads in place of the
          block, and the timing file that comes with a memory.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="Four files that cross a boundary"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts. The constraints are the file the open-source flow ships for this design. The abstract and the timing model were written by the open-source tools from this course's finished layout. The memory's timing file ships with the flow and was written by the OpenRAM generator. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <DependsOnThis
            intro="A block is released to the level above as a set of views, and released again each time it changes. What depends on it mostly comes down to which version of which view a run was made with."
            items={[
              {
                consumer: 'Top-level floorplan and routing',
                reads: 'The abstract of every block and macro: outline, pins, blocked layers.',
                rerun: 'When an outline changes or a pin moves. A change inside the block that keeps both needs nothing here.',
              },
              {
                consumer: 'Top-level timing',
                reads: 'The timing model of every block and the timing file of every macro.',
                rerun: 'Every time a block is released with a new model. Results from before describe a block that no longer exists.',
              },
              {
                consumer: 'The top-level clock tree',
                reads: 'The clock delay inside each block, from its timing model.',
                rerun: 'When the clock tree of a block changes, so that clocks still reach flip-flops in different blocks at matching times.',
              },
              {
                consumer: 'Neighbouring blocks',
                reads: 'The budgets: an output delay in one block and the input delay across the boundary are two halves of one period.',
                rerun: 'When a block cannot meet its share and is given more. The neighbour is built again against the smaller share it has left.',
              },
              {
                consumer: 'Assembly and physical verification',
                reads: 'The full layout of every block and macro, put in place of the abstracts for the final checks.',
                rerun: 'For every release. An abstract that does not match its layout is found here, which is late.',
              },
              {
                consumer: 'Tools that track releases',
                reads: 'Which version of each view of each block went into each run.',
                rerun: 'Every top-level result is valid for one set of block versions. A report that cannot name them cannot be trusted after the next release.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something from the last four pages."
            terms={[
              { term: 'Hierarchical, flat', said: '"hier flow", "flat run"', meaning: 'Building a chip from blocks finished one by one, or handling a whole design as one piece.' },
              { term: 'Block', said: '"partition", "hard block"', meaning: 'A part of a chip that is placed, routed and checked as a unit by its own team.' },
              { term: 'Top level', said: '"top", "full chip"', meaning: 'The level that places finished blocks and connects them. It may itself be a block of something larger.' },
              { term: 'Abstract', said: '"abstract view", "the LEF"', meaning: 'The outline, pins and blocked areas of a block or macro. What placement and routing load in its place.' },
              { term: 'Timing model', said: '"ETM", "extracted timing model", "block lib"', meaning: 'A table of what a block needs and delivers at its pins against its clock. What timing loads in its place.' },
              { term: 'Interface logic model', said: '"ILM"', meaning: 'A cut-down netlist that keeps only the logic between the pins of a block and the first flip-flops. More exact than a table, and larger.' },
              { term: 'Budget', said: '"time budget", "I/O budget", "budgeting"', meaning: 'The division of a clock period between the blocks a path crosses, written as input and output delays.' },
              { term: 'in2reg, reg2out, in2out, reg2reg', said: '"path groups"', meaning: 'Paths sorted by where they start and end: at a pin or at a flip-flop. Reports are often split this way.' },
              { term: 'Registered boundary', said: '"registered outputs", "flopped I/O"', meaning: 'A block whose pins connect straight to flip-flops, so that crossing paths are short on its side.' },
              { term: 'Insertion delay', said: '"clock latency"', meaning: 'The time a clock takes from the clock pin of a block to the flip-flops inside.' },
              { term: 'Macro', said: '"hard macro"', meaning: 'A block that arrives already laid out and is placed as one piece, such as a memory.' },
              { term: 'Memory compiler', said: '"the compiler", "memory generator"', meaning: 'A program that produces a memory macro of a requested size, with all its views.' },
              { term: 'Hard IP, soft IP', said: '"hard macro", "soft core"', meaning: 'A purchased design delivered as a finished layout, or as RTL to be put through the buyer\'s flow.' },
              { term: 'Feedthrough', meaning: 'A top-level connection that passes through a block, on pins and buffers added to the block for it.' },
              { term: 'Repeated block', said: '"MIB", "multiply instantiated block"', meaning: 'One block layout placed several times on a chip. Every copy has to work in every place it is put.' },
            ]}
          />

          <RunItYourself
            summary="Write the abstract and the timing model of a finished gcd."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the whole flow for gcd on SKY130. It took about a minute here.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk',
              },
              {
                label: 'Load the finished layout with its constraints and wires, and write the two views.',
                code: VIEWS_SCRIPT,
              },
              {
                label: 'Compare the sizes, then count what is in each view.',
                code: LOOK_SCRIPT,
              },
            ]}
            outro="The layout file should be about 367 kB, gcd.lef about 9 kB and gcd.lib about 42 kB. The outline is 80.025 by 80.025. The abstract has 56 pins, two of them power. The model has 35 setup entries, one for each input but the clock, 18 clock-to-output entries, one for each output, and no combinational entry at all: no path leads straight through gcd."
          />
        </>
      ) : (
        <LoadingNote error={error} what="handoff files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(HIERARCHY_TOPIC.id, HANDOFFS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'which-view',
            prompt: 'A top-level timing run reports a new violation on a path into a block. Nothing changed at the top level. Which file should you compare with its previous version first?',
            options: [
              { id: 'a', label: 'The abstract of the block.' },
              { id: 'b', label: 'The timing model of the block.' },
              { id: 'c', label: 'The full layout of the block.' },
            ],
            correctId: 'b',
            explanation:
              'Top-level timing sees the block only through its timing model. A setup requirement that grew on one input pin would produce exactly this, and comparing two models pin by pin shows it at once.',
          },
          {
            id: 'virtual',
            prompt: 'The constraints of a block define a second clock that is attached to no pin. What is it for?',
            options: [
              { id: 'a', label: 'It is a spare, used if the first clock fails.' },
              { id: 'b', label: 'It stands for the clock of the flip-flops outside the block, so that input and output delays have something to be measured against.' },
              { id: 'c', label: 'It tells the clock tree step to build a second tree.' },
            ],
            correctId: 'b',
            explanation:
              'A path across a pin starts or ends at a flip-flop the block cannot see. The clock with no pin represents that flip-flop\'s clock, and the input and output delays say how much of the period lies between it and the pin.',
          },
        ]}
      />
    </TopicShell>
  );
}
