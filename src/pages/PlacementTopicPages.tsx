import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { PlacementDesign, PlacementDesignData, PlacementSnapshot, PlacementSnapshotId, SizingCase } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { PlacementCanvas, PLACEMENT_SWATCHES } from '../components/placement/PlacementCanvas';
import { INK, SURFACES, TYPOGRAPHY } from '../design-system';
import {
  LOGS_PAGE,
  PLACEMENT_TOPIC,
  REPAIR_PAGE,
  SPREADING_PAGE,
  count,
  fixed,
  slack,
  usePlacementDesign,
  type PlacementPageProps,
} from '../components/placement/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';

function byId(data: PlacementDesignData, id: string): PlacementDesign {
  return data.designs.find((d) => d.id === id) ?? data.designs[0];
}

function pct(fraction: number): string {
  return `${(fraction * 100).toFixed(0)}%`;
}

/* -------------------------------------------------------------------------- */
/* 01  From a heap of cells to legal rows                                      */
/* -------------------------------------------------------------------------- */

interface StepText {
  title: string;
  body: ReactNode;
  meters: { label: string; value: string; detail?: string }[];
  summary: string;
}

const STEPS: { id: PlacementSnapshotId; label: string; describe: (d: PlacementDesign, s: PlacementSnapshot) => StepText }[] = [
  {
    id: 'initial',
    label: 'Start',
    describe: (d, s) => ({
      title: 'Every cell pulled toward its neighbours',
      body: (
        <>
          <p>
            Placement begins by ignoring that cells take up room. Each wire is treated as a spring, and every cell
            slides to where the pull of the cells and pins it connects to balances out. The result is a heap near
            the middle of the core.
          </p>
          <p>
            The wires are as short here as they will ever be, and nothing about it could be built. The darker a
            patch, the more cells lie on top of each other there.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells to place', value: count(s.movable), detail: `Plus ${count(s.instances - s.movable)} tap cells, already fixed` },
        { label: 'Overflow', value: pct(s.overflow ?? 0), detail: 'Share of the cell area lying where there is no room for it' },
        { label: 'Wirelength', value: `${fixed(s.hpwlUm)} um`, detail: 'Estimated, since no wire exists yet' },
      ],
      summary: `Placement of ${d.designName} at the start: all ${s.movable} cells heaped near the middle of the core, overlapping.`,
    }),
  },
  {
    id: 'spreading',
    label: 'Spreading',
    describe: (d, s) => ({
      title: 'Pushed apart, a little more each round',
      body: (
        <>
          <p>
            A second force is now at work. The core is divided into {d.bins.nx} by {d.bins.ny} bins, and cells are
            pushed out of any bin that is fuller than the target density of {d.targetDensity}. The push grows
            stronger with every iteration while the springs keep pulling, so the heap spreads without coming
            apart.
          </p>
          <p>
            {s.added > 0
              ? `The black cells did not exist at the start. By this point the flow has paused once to repair the design, which is the subject of the next page, and added ${count(s.added)} buffers.`
              : 'This design needed no repair along the way, so the cells are the same ones as at the start.'}
          </p>
        </>
      ),
      meters: [
        { label: 'Iteration', value: count(s.iteration ?? 0) },
        { label: 'Overflow', value: pct(s.overflow ?? 0), detail: 'Falling' },
        { label: 'Wirelength', value: `${fixed(s.hpwlUm)} um`, detail: 'Rising' },
        { label: 'Buffers added', value: count(s.added) },
      ],
      summary: `Placement of ${d.designName} part of the way through: the cells have spread over about half of the core and still overlap.`,
    }),
  },
  {
    id: 'global',
    label: 'Spread out',
    describe: (d, s) => ({
      title: 'Room for everything, and still not legal',
      body: (
        <>
          <p>
            Global placement stops when overflow falls below 10 percent. Every region of the core now has room for
            the cells in it, and connected cells are still near each other.
          </p>
          <p>
            But the positions are free coordinates.{' '}
            {d.offGridAfterGlobal === s.movable
              ? `Not one of the ${count(s.movable)} cells is on a site of a row`
              : `Of the ${count(s.movable)} cells, ${count(d.offGridAfterGlobal)} are not on a site of a row`}
            , and neighbours still overlap a little. No layout can be made from this. It is a very good
            suggestion.
          </p>
        </>
      ),
      meters: [
        { label: 'Iterations', value: count(s.iteration ?? 0) },
        { label: 'Overflow', value: pct(s.overflow ?? 0), detail: 'Below the 10 percent at which it stops' },
        { label: 'Wirelength', value: `${fixed(s.hpwlUm)} um` },
        { label: 'Cells', value: count(s.movable), detail: `${count(s.added)} of them buffers added on the way` },
      ],
      summary: `Placement of ${d.designName} after global placement: cells spread over the whole core, not aligned to rows.`,
    }),
  },
  {
    id: 'legal',
    label: 'Legal',
    describe: (d, s) => {
      const l = d.legalization;
      return {
        title: 'Every cell on a site, none overlapping',
        body: (
          <>
            <p>
              Detailed placement moves each cell to free sites in a nearby row. It made {count(l.moves)} moves, of{' '}
              {l.averageDisplacementUm} um on average and {l.maxDisplacementUm} um at most: a few cell widths.
            </p>
            <p>
              Snapping to the grid lengthened the wires from {fixed(l.hpwlBeforeUm)} to {fixed(l.hpwlLegalizedUm)} um.
              The same step then swapped and mirrored cells within their neighbourhoods and won back{' '}
              {fixed(l.hpwlLegalizedUm - l.hpwlFinalUm)} of those {fixed(l.hpwlLegalizedUm - l.hpwlBeforeUm)} um.
              This is the placement that the rest of the flow builds on.
            </p>
          </>
        ),
        meters: [
          { label: 'Moves made', value: count(l.moves), detail: `${l.averageDisplacementUm} um on average` },
          { label: 'Largest move', value: `${l.maxDisplacementUm} um` },
          { label: 'Wirelength', value: `${fixed(s.hpwlUm)} um`, detail: `${fixed(l.hpwlLegalizedUm)} um right after snapping` },
          { label: 'Overlaps', value: '0', detail: 'Checked by the tool, and again when this page was built' },
        ],
        summary: `Placement of ${d.designName} after detailed placement: every cell sits in a row, with no overlaps.`,
      };
    },
  },
];

function Swatch({ color, opacity = 1, children }: { color: string; opacity?: number; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ds-ink-body">
      <span className="h-3 w-5 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line" style={{ backgroundColor: color, opacity }} aria-hidden />
      {children}
    </span>
  );
}

function PlacementLab({ data }: { data: PlacementDesignData }) {
  const [designId, setDesignId] = useState('gcd');
  const [index, setIndex] = useState(0);
  const design = byId(data, designId);
  const step = STEPS[index];
  const snapshot = design.snapshots.find((s) => s.id === step.id) ?? design.snapshots[0];
  const text = step.describe(design, snapshot);

  return (
    <LabFrame
      title="One placement, at four moments"
      subtitle={`${design.designName}: ${design.name}`}
      provenance="Flow Output"
      provenanceDetail="The last two moments are read from the databases that this course's run of the flow wrote after global and after detailed placement. The first two come from running the flow's own global placement command again on the same input and stopping it early. An unstopped re-run was compared with the flow's result cell by cell and matched exactly. Cells are drawn to scale."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <div className="flex gap-2.5">
          <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            Previous step
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-compact ds-btn-primary"
            disabled={index === STEPS.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            Next step
          </button>
        </div>
        <ol className="flex flex-wrap gap-1.5" aria-label="Jump to a step">
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                aria-current={i === index ? 'step' : undefined}
                onClick={() => setIndex(i)}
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
        <div className="ds-segmented ml-auto" role="radiogroup" aria-label="Design">
          {data.designs.map((d) => (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={d.id === design.id}
              className={`ds-segmented-item ${d.id === design.id ? 'is-active' : ''}`}
              onClick={() => setDesignId(d.id)}
            >
              {d.designName}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="flex justify-center overflow-x-auto">
            <PlacementCanvas design={design} snapshot={snapshot} summary={text.summary} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            <Swatch color={PLACEMENT_SWATCHES.cell} opacity={0.6}>
              A cell. Darker where cells overlap
            </Swatch>
            <Swatch color={PLACEMENT_SWATCHES.added} opacity={0.72}>
              A buffer added along the way
            </Swatch>
            <Swatch color={PLACEMENT_SWATCHES.tap}>A tap cell, fixed</Swatch>
          </div>
        </div>

        <div className="space-y-4 p-5" aria-live="polite">
          <div>
            <p className="font-ds-mono text-xs font-bold text-ds-muted">
              Step {index + 1} of {STEPS.length}
            </p>
            <h3 className="mt-1.5 font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{text.title}</h3>
            <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-ds-ink-body">{text.body}</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {text.meters.map((m) => (
              <Meter key={m.label} label={m.label} value={m.value} detail={m.detail} />
            ))}
          </div>
        </div>
      </div>
    </LabFrame>
  );
}

/** Overflow and estimated wirelength at every iteration the log printed, on one time axis. */
function ConvergenceChart({ design }: { design: PlacementDesign }) {
  const W = 760;
  const H = 300;
  const L = 56;
  const R = 70;
  const T = 26;
  const B = 44;
  const rows = design.convergence;
  const lastIter = rows[rows.length - 1].iteration;
  const maxWire = Math.max(...rows.map((r) => r.hpwlUm));
  const x = (i: number) => L + (i / lastIter) * (W - L - R);
  const yOverflow = (o: number) => T + (1 - o) * (H - T - B);
  const yWire = (h: number) => T + (1 - h / maxWire) * (H - T - B);
  const line = (y: (r: (typeof rows)[number]) => number) => rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${x(r.iteration).toFixed(1)},${y(r).toFixed(1)}`).join(' ');
  const text = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;
  const last = rows[rows.length - 1];
  return (
    <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto p-4">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[620px]"
        role="img"
        aria-label={`Global placement of ${design.designName} over ${lastIter} iterations. Overflow falls from ${pct(rows[0].overflow)} to ${pct(last.overflow)} while estimated wirelength rises from ${fixed(rows[0].hpwlUm)} to ${fixed(last.hpwlUm)} micrometres.`}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((o) => (
          <g key={o}>
            <line x1={L} x2={W - R} y1={yOverflow(o)} y2={yOverflow(o)} stroke={SURFACES.line} strokeWidth={1} />
            <text x={L - 8} y={yOverflow(o) + 4} textAnchor="end" {...text}>
              {pct(o)}
            </text>
          </g>
        ))}
        {design.repair.passes.map((p) => (
          <g key={p.iteration}>
            <line x1={x(p.iteration)} x2={x(p.iteration)} y1={T} y2={H - B} stroke={INK.separator} strokeWidth={1} strokeDasharray="3 4" />
            <text x={x(p.iteration)} y={T - 9} textAnchor="middle" {...text}>
              repair
            </text>
          </g>
        ))}
        <path d={line((r) => yWire(r.hpwlUm))} fill="none" stroke={INK.separator} strokeWidth={2} strokeDasharray="7 4" />
        <path d={line((r) => yOverflow(r.overflow))} fill="none" stroke={INK.primary} strokeWidth={2.25} />
        <text x={W - R + 8} y={yOverflow(last.overflow) + 4} {...text} fontWeight={700} fill={INK.primary}>
          overflow
        </text>
        <text x={W - R + 8} y={yWire(last.hpwlUm) + 4} {...text} fontWeight={700}>
          wires
        </text>
        <text x={W - R + 8} y={yWire(last.hpwlUm) + 19} {...text}>
          {fixed(last.hpwlUm)} um
        </text>
        {[0, Math.round(lastIter / 2), lastIter].map((i) => (
          <text key={i} x={x(i)} y={H - B + 18} textAnchor="middle" {...text}>
            {i}
          </text>
        ))}
        <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" {...text}>
          iteration of global placement
        </text>
      </svg>
    </div>
  );
}

function SpreadingFindings({ data }: { data: PlacementDesignData }) {
  const gcd = byId(data, 'gcd');
  const core = byId(data, 'riscv32i');
  const rows = gcd.convergence;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const passes = gcd.repair.passes;
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Two goals that pull against each other</SectionHeading>
        <p className={PROSE}>
          Short wires want the cells in a heap. A layout that can be built wants them spread out. Global placement
          is a slow negotiation between the two, and its log records it. This is every row that the log of gcd
          printed.
        </p>
        <ConvergenceChart design={gcd} />
        <p className={`${PROSE} !mt-5`}>
          Over {count(last.iteration)} iterations, overflow fell from {pct(first.overflow)} to {pct(last.overflow)}{' '}
          and the estimated wirelength rose from {fixed(first.hpwlUm)} to {fixed(last.hpwlUm)} um. That rise is the
          price of a layout that can exist.
        </p>
        <p className={PROSE}>
          The curve is not smooth. At iterations {passes.map((p) => p.iteration).join(' and ')} the placer stopped
          and let the repair step of the next page change the design, which adds cells and so adds overflow.
          {gcd.repair.routabilityPasses > 0 &&
            ` In between, it went back to a saved state ${gcd.repair.routabilityPasses === 1 ? 'once' : `${gcd.repair.routabilityPasses} times`} and gave more room to a region where the wires would have been too dense to route. The processor core needed ${count(core.repair.routabilityPasses)} such rounds.`}
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Wirelength before there are wires</SectionHeading>
        <p className={PROSE}>
          No wire exists until routing, so placement works with an estimate. For each net, take the smallest
          rectangle that contains all of its pins, and add its width to its height. The sum over all nets is the
          half-perimeter wirelength, written HPWL in every placement log.
        </p>
        <p className={PROSE}>
          It is a lower bound, and a useful one. Placement finished gcd at {fixed(gcd.legalization.hpwlFinalUm)} um
          of estimated wire. The router later drew {fixed(gcd.routedWirelengthUm)} um, for a design that by then
          also had a clock tree. Real wires turn corners, avoid each other, and branch to reach several pins, so
          the true figure is always higher. What matters to placement is that a change that shortens the estimate
          nearly always shortens the real thing.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>How tightly to pack</SectionHeading>
        <p className={PROSE}>
          The target density is the placer's one important setting: how full each bin is allowed to get. For gcd it
          was {gcd.targetDensity}, in a core that was {gcd.startUtilizationPct.toFixed(0)} percent full when
          placement began. A lower target spreads the cells evenly over the whole core, which leaves room for
          wires and for the buffers that come later, and makes the wires longer. A higher one lets related cells
          stay in tight groups, with short wires, and risks regions too crowded to route.
        </p>
        <p className={PROSE}>
          The target can never be lower than the utilization, since the cells have to go somewhere. This is one
          more way in which the floorplan sets the terms for everything after it.
        </p>
        <p className={PROSE}>
          <Link to={REPAIR_PAGE.path} className={NEXT_LINK}>
            Next: what the flow changed while it placed
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function PlacementSpreadingPage({ completedChapters, onChapterCompleted }: PlacementPageProps) {
  const { data, error } = usePlacementDesign();
  return (
    <TopicShell
      topic={PLACEMENT_TOPIC}
      page={SPREADING_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          The floorplan left rows of empty sites and a list of cells with no positions. Placement gives every
          cell a site. It decides how long the wires will be, and so how fast the block runs and whether it can
          be routed at all. It is done in two steps: a global one that finds roughly where each cell belongs, and
          a detailed one that makes the result legal. This page shows both, on the real designs of this course.
        </p>
      }
    >
      {data ? (
        <>
          <PlacementLab data={data} />
          <SpreadingFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="placement data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(PLACEMENT_TOPIC.id, SPREADING_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'heap',
            prompt: 'At the start of global placement the estimated wirelength is at its lowest. Why not stop there?',
            options: [
              { id: 'a', label: 'Because the cells are on top of each other. Short wires are worth nothing in a layout that cannot be built.' },
              { id: 'b', label: 'Because the estimate is wrong at the start and only becomes right later.' },
              { id: 'c', label: 'Because the clock has not been built yet.' },
            ],
            correctId: 'a',
            explanation:
              'Placement trades wirelength for room. The starting heap has the shortest wires and the highest overflow, and the rest of global placement gives up the first to cure the second.',
          },
          {
            id: 'hpwl',
            prompt: 'A placement log reports an HPWL of 5,200 um. After routing, the wires measure 7,200 um. What does that tell you?',
            options: [
              { id: 'a', label: 'Routing went badly and should be run again.' },
              { id: 'b', label: 'Nothing unusual. HPWL is a lower bound made from boxes around pins, and routed wire is always longer.' },
              { id: 'c', label: 'The two numbers are in different units.' },
            ],
            correctId: 'b',
            explanation:
              'HPWL is an estimate made before any wire exists. It is used to compare placements with each other, not to predict the routed length.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  Resizing and buffering                                                  */
/* -------------------------------------------------------------------------- */

const OPTION_LABELS: Record<SizingCase['option'], { name: string; what: string }> = {
  x1: { name: 'As it is', what: 'The smallest NAND gate drives every load' },
  x2: { name: 'Twice the size', what: 'The same gate at drive strength 2' },
  x4: { name: 'Four times', what: 'The same gate at drive strength 4' },
  x8: { name: 'Eight times', what: 'The same gate at drive strength 8' },
  buffer: { name: 'One buffer', what: 'The small gate drives one large buffer, which drives the loads' },
  tree: { name: 'Four buffers', what: 'The small gate drives four buffers, each with a quarter of the loads' },
};

function SizingLab({ data }: { data: PlacementDesignData }) {
  const sizing = data.sizing;
  const [fanout, setFanout] = useState(16);
  const cases = sizing.cases.filter((c) => c.fanout === fanout);
  const best = cases.reduce((a, b) => (b.delayNs < a.delayNs ? b : a));
  const slowest = Math.max(...cases.map((c) => c.delayNs));
  const asIs = cases.find((c) => c.option === 'x1') ?? cases[0];
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  return (
    <LabFrame
      title="One gate, more and more loads"
      subtitle={`A NAND gate drives the inputs of 1 to ${Math.max(...sizing.fanouts)} flip-flops. Up to six ways to build it.`}
      provenance="Flow Output"
      provenanceDetail={`Each row is a small circuit written for this page and timed by OpenSTA, the timing engine of the flow, with the SKY130 library. Every load brings ${sizing.wireUmPerLoad} um of ${sizing.wireLayer} wire at ${sizing.wireFfPerUm} fF per um, the figure the flow uses for wires during placement. Wire resistance is left out. These circuits are not taken from the course designs.`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <span id="fanout-label" className="text-[14px] font-semibold text-ds-ink">
          Loads on the gate
        </span>
        <div className="ds-segmented" role="radiogroup" aria-labelledby="fanout-label">
          {sizing.fanouts.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={n === fanout}
              className={`ds-segmented-item ${n === fanout ? 'is-active' : ''}`}
              onClick={() => setFanout(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
              <th scope="col" className="px-5 py-2.5 font-bold">Circuit</th>
              <th scope="col" className="px-4 py-2.5 font-bold">Delay to the loads</th>
              <th scope="col" className="px-4 py-2.5 text-right font-bold">Edge at the loads</th>
              <th scope="col" className="px-4 py-2.5 text-right font-bold">Load on the gate before</th>
              <th scope="col" className="px-5 py-2.5 text-right font-bold">Area added</th>
            </tr>
          </thead>
          <tbody className="divide-y-[1.5px] divide-ds-line">
            {cases.map((c) => (
              <tr key={c.option} className={`align-middle ${c === best ? 'bg-ds-mint-tint' : ''}`}>
                <th scope="row" className="px-5 py-3">
                  <span className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-ds-ink">
                    {OPTION_LABELS[c.option].name}
                    {c === best && <span className="ds-badge bg-ds-mint">Fastest</span>}
                    {c.slewViolation && <span className="ds-badge bg-ds-rose">Edge too slow</span>}
                    {c.capViolation && <span className="ds-badge bg-ds-rose">Overloaded</span>}
                  </span>
                  <span className="mt-0.5 block text-[13px] font-normal text-ds-muted">{OPTION_LABELS[c.option].what}</span>
                </th>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="block h-2.5 rounded-full bg-ds-mint-deep"
                      style={{ width: `${Math.max(4, (c.delayNs / slowest) * 170)}px` }}
                      aria-hidden
                    />
                    <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{c.delayNs.toFixed(3)} ns</span>
                  </div>
                </td>
                <td className={num}>{c.slewAtLoadsNs.toFixed(3)} ns</td>
                <td className={num}>{c.driverInputFf.toFixed(1)} fF</td>
                <td className={`${num} !px-5`}>{c.addedAreaUm2 === 0 ? 'none' : `${c.addedAreaUm2.toFixed(1)} um2`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5 text-[14px] leading-relaxed text-ds-ink-body" aria-live="polite">
        {best === asIs
          ? `With ${fanout} ${fanout === 1 ? 'load' : 'loads'}, the small gate is already the fastest. Anything larger is slower overall, because it is a heavier load for the gate before it.`
          : `With ${fanout} loads, the small gate takes ${asIs.delayNs.toFixed(3)} ns. ${OPTION_LABELS[best.option].name === 'One buffer' || OPTION_LABELS[best.option].name === 'Four buffers' ? 'Buffering' : 'A larger gate'} brings that down to ${best.delayNs.toFixed(3)} ns, for ${best.addedAreaUm2.toFixed(1)} um2 of extra cells.`}
      </p>
    </LabFrame>
  );
}

function StageTable({ data }: { data: PlacementDesignData }) {
  const stages = data.designs[0].stages;
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums';
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          Worst setup slack at the end of each step. Negative means too slow for the clock.
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            {stages.map((s) => (
              <th key={s.id} scope="col" className="px-4 py-2.5 text-right font-bold">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => (
            <tr key={d.id}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
              {d.stages.map((s) => (
                <td key={s.id} className={`${num} ${s.wsNs < 0 ? 'font-bold text-ds-ink' : 'text-ds-muted'}`}>
                  {slack(s.wsNs)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RepairTable({ data }: { data: PlacementDesignData }) {
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  const sum = (d: PlacementDesign, key: 'slewViolations' | 'fanoutViolations' | 'capViolations' | 'resized') =>
    d.repair.passes.reduce((a, p) => a + p[key], 0);
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          What repair did during global placement, from the flow's logs
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Buffers on ports</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Limits broken</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Cells resized</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Buffers added</th>
            <th scope="col" className="px-5 py-2.5 text-right font-bold">Cells, start to end</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => {
            const end = d.snapshots.find((s) => s.id === 'global');
            return (
              <tr key={d.id}>
                <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
                <td className={num}>{count(d.repair.inputBuffers + d.repair.outputBuffers)}</td>
                <td className={num}>{count(sum(d, 'slewViolations') + sum(d, 'fanoutViolations') + sum(d, 'capViolations'))}</td>
                <td className={num}>{count(sum(d, 'resized'))}</td>
                <td className={num}>{count(end?.added ?? 0)}</td>
                <td className={`${num} !px-5`}>
                  {count(d.repair.movableAtStart)} to {count(end?.movable ?? 0)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RepairFindings({ data }: { data: PlacementDesignData }) {
  const core = byId(data, 'riscv32i');
  const gcd = byId(data, 'gcd');
  const before = core.stages[0];
  const placed = core.stages[1];
  const first = core.repair.passes[0];
  const sizing = data.sizing;
  return (
    <>
      <section className="mt-12">
        <SectionHeading>The moment the wires get a length</SectionHeading>
        <p className={PROSE}>
          Until placement, timing is computed as if wires cost almost nothing, because nobody knows how long they
          are. Once every cell has a position, each wire has an estimated length, and with it a capacitance that
          its driver has to charge. The same design is suddenly slower.
        </p>
        <StageTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          The processor core missed its clock by {Math.abs(before.wsNs).toFixed(2)} ns before placement and by{' '}
          {Math.abs(placed.wsNs).toFixed(2)} ns after it. Nothing was broken in between. The second figure is simply
          closer to the truth. This is why a timing number from synthesis is treated as a first estimate, and why
          the netlist keeps changing all the way through implementation.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Limits first, then speed</SectionHeading>
        <p className={PROSE}>
          Repair has two jobs, in this order. The first is electrical. The library states limits for every cell:
          the largest capacitance its output may drive, and the slowest edge its input may be given, which is{' '}
          {sizing.maxSlewNs} ns in this library. A flow may add a limit on how many inputs one output drives.
          Outside these limits the delay tables of the library are no longer valid, so a violation has to be
          fixed whether or not the path is slow. On the first pass over the processor core, the flow found{' '}
          {first.slewViolations} such edges, {first.capViolations} overloaded outputs, and {first.fanoutViolations}{' '}
          outputs with too many loads. It resized {first.resized} cells and added {first.buffersForLimits} buffers to
          cure them.
        </p>
        <p className={PROSE}>
          The second job is speed: on the paths that miss the clock, enlarge gates, split heavy loads behind
          buffers, and move the less urgent loads out of the way of the urgent ones. The lab above is that
          decision for a single gate. The flow makes it for every gate on every slow path, and each change moves
          the numbers of its neighbours.
        </p>
        <RepairTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          Every design also got a buffer on each of its ports except the clock, so that the load inside the block
          is hidden from whatever drives it from outside. In the processor core, the {count(core.repair.synthesisBuffersRemoved)}{' '}
          buffers that synthesis had added were first removed: they had been chosen before anyone knew where
          anything would sit.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Not finished here</SectionHeading>
        <p className={PROSE}>
          Repair during placement does not close timing, and is not meant to. The clock is still treated as
          arriving everywhere at once, and the wire lengths are still estimates. The same repair runs again after
          the clock tree is built and again after routing, each time with better information. In gcd, whose clock
          target the flow never reaches, the worst slack stays near {slack(gcd.stages[gcd.stages.length - 1].wsNs)}{' '}
          through every round. That is also real: no amount of resizing rescues a path that is too long for its
          clock. The fix for that is in the RTL or in the constraints.
        </p>
        <p className={PROSE}>
          <Link to={LOGS_PAGE.path} className={NEXT_LINK}>
            Next: read all of this in the logs
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function PlacementRepairPage({ completedChapters, onChapterCompleted }: PlacementPageProps) {
  const { data, error } = usePlacementDesign();
  return (
    <TopicShell
      topic={PLACEMENT_TOPIC}
      page={REPAIR_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          The second half of this topic's name is the part that changes the netlist. While it places, the flow
          also swaps gates for larger ones and adds buffers, because placement is the first moment at which the
          load on each gate is known. This page starts with a single gate, where the trade is easy to see, and
          then counts what the flow did to the three designs.
        </p>
      }
    >
      {data ? (
        <>
          <SizingLab data={data} />
          <RepairFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="repair data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(PLACEMENT_TOPIC.id, REPAIR_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'upsize',
            prompt: 'A gate drives a single nearby input. Would swapping it for the largest version of the same gate make the path faster?',
            options: [
              { id: 'a', label: 'Yes. A larger gate is always faster.' },
              { id: 'b', label: 'Usually not. It has little to drive, and its own larger inputs slow down the gate before it.' },
              { id: 'c', label: 'It makes no difference to timing, only to area.' },
            ],
            correctId: 'b',
            explanation:
              'Drive strength is bought with input capacitance. A large gate pays off when the load is heavy, and costs time when it is light.',
          },
          {
            id: 'worse',
            prompt: 'A block met timing after synthesis and misses it after placement. No setting was changed. What is the most likely reason?',
            options: [
              { id: 'a', label: 'Placement damaged the netlist.' },
              { id: 'b', label: 'The wires now have estimated lengths, so the loads are larger than synthesis assumed.' },
              { id: 'c', label: 'The library was replaced by a slower one.' },
            ],
            correctId: 'b',
            explanation:
              'Each step of implementation knows more about the wires than the one before. Timing reported earlier in the flow is an estimate made with less information.',
          },
        ]}
      />
    </TopicShell>
  );
}
