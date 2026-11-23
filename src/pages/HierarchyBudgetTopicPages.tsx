import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { BoundaryCheck, BoundaryKind, BudgetDesign, HierarchyData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import {
  Choice,
  INLINE_LINK,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  LabPanel,
  Swatch,
  count,
  type PanelMeter,
  type StepText,
} from '../components/course/LabParts';
import { PathTimeline, TIMELINE_SWATCHES, type SegmentKind, type TimelineRow } from '../components/corners/PathTimeline';
import { ns } from '../components/corners/shared';
import {
  BUDGETS_PAGE,
  HIERARCHY_TOPIC,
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
            No input was given an arrival time in the original constraints (a classic missing-constraint hazard noted
            in{' '}
            <Link to={SLIP_PAGE} className={INLINE_LINK}>
              Specification &amp; RTL
            </Link>
            ). Paths that start at an input pin were never timed until a budget share is chosen above.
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

function BudgetFindings() {
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Splitting one clock across two teams</SectionHeading>
        <p className={PROSE}>
          A path leaving one block and entering another has two owners building their blocks in parallel. Top-level
          integration divides the clock period upfront into input and output delay budgets in each block&apos;s SDC
          file. On every boundary signal, the sending block&apos;s share, the top-level interconnect delay, and the
          receiving block&apos;s share must add up to no more than one clock period.
        </p>
        <p className={PROSE}>
          Because a combinational straight-through path pays an external budget at both its input pin and its output
          pin, large SoC methodologies enforce <strong className="text-ds-ink">registered boundaries</strong>:
          placing flip-flops directly at block outputs (and often inputs) so inter-block timing stays decoupled and
          easy to budget, at the price of a single pipeline cycle of latency.
        </p>
      </section>

      <IndustryStandards
        intro="Every block or hard macro (such as an SRAM or CPU core) is delivered to chip-level integration as a standard four-view package."
        standards={[
          {
            name: 'Macro LEF',
            format: '.lef',
            role: 'Physical outline, pins & blockages',
            contains: (
              <p>
                Block bounding box, exact boundary pin metal shapes and layers, and routing obstruction zones so
                top-level place and route can wire into the block without loading millions of internal transistors.
              </p>
            ),
            writtenBy: 'Block physical design or SRAM/IP vendor',
            readBy: 'Top-level floorplanning, placement, and routing',
          },
          {
            name: 'Liberty / ETM',
            format: '.lib',
            role: 'Extracted Timing Model (black-box timing)',
            contains: (
              <p>
                A standard Liberty file characterizing only the block&apos;s external pins (input setup/hold,
                clock-to-output delays, pin capacitances, and feedthrough arcs) per PVT corner so top-level STA can
                time full-chip interfaces quickly.
              </p>
            ),
            writtenBy: 'Block timing signoff or memory compiler',
            readBy: 'Top-level synthesis, budgeting, and static timing signoff',
          },
          {
            name: 'Block SDC',
            format: '.sdc',
            role: 'Boundary timing budgets & clocks',
            contains: (
              <p>
                Pin-by-pin input/output budgets, clock definitions, and boundary exceptions negotiated between block
                owners and top-level chip integration.
              </p>
            ),
            writtenBy: 'Top-level integration & block owners',
            readBy: 'Block synthesis, place and route, and timing signoff',
          },
          {
            name: 'OASIS / GDSII',
            format: '.oas, .gds',
            role: 'Complete mask polygons for final merge',
            contains: (
              <p>
                The full DRC/LVS-clean internal transistor and metal geometry of the block or macro, swapped in at
                full-chip stream-out to replace the abstract LEF shell before tapeout.
              </p>
            ),
            writtenBy: 'Block stream-out or IP vendor',
            readBy: 'Full-chip mask merge, top-level DRC/LVS, foundry',
          },
        ]}
        notStandardized="Time-budgeting scripts, pin-assignment spreadsheets, Interface Logic Model (ILM) vendor bundles, and block release checklists vary across companies and EDA suites."
      />

      <DependsOnThis
        intro="Clean hierarchical handoffs allow dozens of block teams to converge simultaneously without blocking one another."
        items={[
          {
            consumer: 'Top-level place and route',
            reads: 'Block LEF outlines, pin locations, and macro keep-out halos to place blocks and route top-level buses.',
            rerun: 'Moving a pin or changing a block outline breaks top-level routing and forces neighbor blocks to realign.',
          },
          {
            consumer: 'Full-chip timing signoff',
            reads: 'Block ETMs/ILMs plus top-level SPEF to verify that both halves of every cross-block path meet the clock.',
            rerun: 'If a boundary path fails at top level, top-level integration either shifts the budget or pushes an ECO to one block.',
          },
          {
            consumer: 'Full-chip physical verification & tapeout',
            reads: 'Verified block OASIS/GDSII files merged into the final full-chip die.',
            rerun: 'Every block drop must be DRC/LVS clean before top-level merge and mask release.',
          },
        ]}
      />

      <WordsYoullHear
        intro="Hierarchical chip integration terms you will hear on any multi-team SoC."
        terms={[
          { term: 'Hard macro / block', meaning: 'A sub-block or IP (such as an SRAM, PHY, or CPU core) built once and placed as a fixed physical unit at the level above.' },
          { term: 'Abstract / LEF view', meaning: 'Lightweight boundary shell exposing only size, pins, and metal obstructions while hiding internal cells.' },
          { term: 'ETM (Extracted Timing Model)', meaning: "A black-box Liberty (.lib) timing view summarizing a block's interface timing for fast top-level STA." },
          { term: 'ILM (Interface Logic Model)', meaning: 'A trimmed netlist keeping only the logic between block pins and the first/last boundary flip-flops.' },
          { term: 'Time budgeting', meaning: 'Assigning each block its exact share of the clock period on every boundary pin.' },
          { term: 'Registered boundary', meaning: 'Design rule placing flip-flops right at block edges to eliminate cross-block combinational paths.' },
          { term: 'Feedthrough', meaning: 'A top-level signal wire allowed to pass straight across an intermediate block to avoid detouring around it.' },
          { term: 'Top-level merge / chip finishing', meaning: 'Assembling all blocks, I/O pad rings, seal ring, and top-level routes into one final OASIS/GDSII chip.' },
        ]}
      />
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
          A path crossing from one block to another must fit inside one clock period, yet each half is built by a
          different team. Explore how boundary time budgets behave across two real designs, then review the four
          industry-standard handoff views every block delivers to top-level integration.
        </p>
      }
    >
      {data ? (
        <>
          <BudgetLab data={data} />
          <BudgetFindings />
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
