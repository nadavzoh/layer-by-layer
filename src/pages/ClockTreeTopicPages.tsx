import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ClockTreeDesign, ClockTreeDesignData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { ClockTreeCanvas, CLOCK_TREE_SWATCHES, type ClockTreeView } from '../components/clocktree/ClockTreeCanvas';
import { INK, SURFACES, TYPOGRAPHY } from '../design-system';
import {
  CLOCK_TREE_TOPIC,
  REPORTS_PAGE,
  SKEW_PAGE,
  TREE_PAGE,
  count,
  ff,
  ns,
  ps,
  useClockTreeDesign,
  type ClockTreePageProps,
} from '../components/clocktree/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';
const INLINE_LINK = 'font-semibold text-ds-mint-deep underline';

function byId(data: ClockTreeDesignData, id: string): ClockTreeDesign {
  return data.designs.find((d) => d.id === id) ?? data.designs[0];
}

/** The strongest clock buffer of the library, and what it may drive. */
function strongest(data: ClockTreeDesignData): { cell: string; maxLoadFf: number; inputFf: number } {
  const [cell, limits] = Object.entries(data.library.clockBuffers).reduce((a, b) => (b[1].maxLoadFf > a[1].maxLoadFf ? b : a));
  return { cell, ...limits };
}

function lastLevel(d: ClockTreeDesign) {
  const depth = Math.max(...d.nodes.map((n) => n.depth));
  return d.nodes.filter((n) => n.depth === depth);
}

function range(values: number[]): string {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return lo === hi ? `${lo}` : `${lo} to ${hi}`;
}

function DesignPicker({ data, designId, onChange }: { data: ClockTreeDesignData; designId: string; onChange: (id: string) => void }) {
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

/* -------------------------------------------------------------------------- */
/* 01  Why the clock needs a tree                                              */
/* -------------------------------------------------------------------------- */

interface StepText {
  title: string;
  body: ReactNode;
  meters: { label: string; value: string; detail?: string }[];
  summary: string;
}

const STEPS: { id: ClockTreeView; label: string; describe: (d: ClockTreeDesign, data: ClockTreeDesignData) => StepText }[] = [
  {
    id: 'net',
    label: 'One net',
    describe: (d, data) => {
      const top = strongest(data);
      const tooHeavy = d.before.totalFf > top.maxLoadFf;
      return {
        title: 'One net to every flip-flop',
        body: (
          <>
            <p>
              After placement the clock is still a single net, from the clk pin on the edge of the die to the clock
              input of every flip-flop. Until now every tool treated it as ideal: the edge was assumed to reach all
              of them at the same instant, and nothing had to drive it.
            </p>
            <p>
              {tooHeavy
                ? `It cannot stay that way. The ${count(d.before.loads)} clock inputs alone add up to ${ff(d.before.totalFf)}, more than the largest clock buffer of the library is allowed to drive, before a micrometre of wire is counted.`
                : `For a block this small, one strong buffer could drive all ${count(d.before.loads)} inputs. The flow builds a tree anyway, by the same rules as for a large block, which makes this a good place to see those rules.`}
            </p>
          </>
        ),
        meters: [
          { label: 'Flip-flops on the clock', value: count(d.before.loads) },
          { label: 'Their clock inputs, together', value: ff(d.before.totalFf), detail: 'Wires not counted' },
          { label: 'Most one clock buffer may drive', value: ff(top.maxLoadFf), detail: `${top.cell}, the largest in the library` },
        ],
        summary: `The clock of ${d.designName} before the tree: one net from the clk pin to all ${d.before.loads} flip-flops.`,
      };
    },
  },
  {
    id: 'tree',
    label: 'The tree',
    describe: (d) => {
      const leaves = lastLevel(d);
      const heaviest = Math.max(...d.nodes.map((n) => n.loadFf));
      return {
        title: 'Divided until every group is small',
        body: (
          <>
            <p>
              Clock tree synthesis divides the flip-flops by where they sit: one cut across the core, then a cut
              across each part, and so on. The log of this run says where it stops: when a group holds no more
              than 15 inputs. Each group gets its own buffer, and those buffers are fed by buffers higher up, back
              to the pin.
            </p>
            <p>
              Here that took {count(d.log.buffers)} buffers. Every flip-flop is {range([d.log.minPathBuffers, d.log.maxPathBuffers])}{' '}
              buffers away from the pin.
              {d.log.dummyLoads > 0 &&
                ` The dashed ${d.log.dummyLoads === 1 ? 'cell is' : 'cells are'} not part of the logic: ${d.log.dummyLoads === 1 ? 'it drives' : 'they drive'} nothing, and ${d.log.dummyLoads === 1 ? 'was' : 'were'} added to ${d.log.dummyLoads === 1 ? 'a branch' : 'some branches'} as extra load. The log calls them dummy loads.`}
            </p>
          </>
        ),
        meters: [
          { label: 'Clock buffers', value: count(d.log.buffers), detail: `${Math.max(...d.nodes.map((n) => n.depth)) + 1} levels deep` },
          { label: 'Inputs on each last buffer', value: range(leaves.map((n) => n.fanout)), detail: 'Flip-flops and added loads' },
          { label: 'Heaviest load on one buffer', value: ff(heaviest), detail: `It was ${ff(d.before.totalFf)} on the single net` },
          { label: 'Added loads', value: count(d.log.dummyLoads) },
        ],
        summary: `The clock tree of ${d.designName}: ${d.log.buffers} buffers in ${Math.max(...d.nodes.map((n) => n.depth)) + 1} levels between the clk pin and ${d.sinks.flops} flip-flops.`,
      };
    },
  },
  {
    id: 'timed',
    label: 'Timed',
    describe: (d, data) => ({
      title: 'The same edge, at slightly different times',
      body: (
        <>
          <p>
            With the tree in place, the timing engine can compute when the rising edge reaches each flip-flop. It
            leaves the pin at time zero. The first flip-flop sees it after {ns(d.latency.minNs, 4)}, the last after{' '}
            {ns(d.latency.maxNs, 4)}. The two paths are drawn in bold.
          </p>
          <p>
            The time from the pin to a flip-flop is the insertion delay. The difference between the first and the
            last is the skew: {ps(d.latency.skewNs, 1)}. Both paths pass the same number of buffers. What differs is
            the load on each branch and the length of its wires.
          </p>
        </>
      ),
      meters: [
        { label: 'First arrival', value: ns(d.latency.minNs, 4) },
        { label: 'Last arrival', value: ns(d.latency.maxNs, 4) },
        { label: 'Skew', value: ps(d.latency.skewNs, 1), detail: 'Last minus first' },
        { label: 'Slowest edge at a flip-flop', value: ns(d.sinks.slowestEdgeNs, 2), detail: `The library allows ${data.library.maxSlewNs} ns` },
      ],
      summary: `The clock tree of ${d.designName} with the paths to the first and the last flip-flop the edge reaches drawn in bold. They arrive ${ps(d.latency.skewNs, 1)} apart.`,
    }),
  },
];

function Swatch({ color, round = false, children }: { color: string; round?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ds-ink-body">
      <span
        className={`shrink-0 border-[1.5px] border-ds-ink-line ${round ? 'h-3.5 w-3.5 rounded-full' : 'h-3 w-5 rounded-[3px]'}`}
        style={{ backgroundColor: color }}
        aria-hidden
      />
      {children}
    </span>
  );
}

function TreeLab({ data }: { data: ClockTreeDesignData }) {
  const [designId, setDesignId] = useState('gcd');
  const [index, setIndex] = useState(0);
  const design = byId(data, designId);
  const step = STEPS[index];
  const text = step.describe(design, data);

  return (
    <LabFrame
      title="The clock of a real block, before and after"
      subtitle={`${design.designName}: ${design.name}`}
      provenance="Flow Output"
      provenanceDetail="Cells, buffers and connections are read from the databases that this course's run of the flow wrote after placement and after clock tree synthesis. Capacitances and arrival times are computed on those databases by OpenSTA, the timing engine of the flow, with wires estimated from the placement as the flow does at this step. The earliest and latest arrivals match the engine's own clock latency report."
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
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="flex justify-center overflow-x-auto">
            <ClockTreeCanvas design={design} view={step.id} summary={text.summary} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            <Swatch color={CLOCK_TREE_SWATCHES.flop}>A flip-flop</Swatch>
            <Swatch color={CLOCK_TREE_SWATCHES.buffer} round>
              A clock buffer
            </Swatch>
            <span className="text-[13px] text-ds-muted">A line shows what drives what. It is not the route of a wire.</span>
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

function CostTable({ data }: { data: ClockTreeDesignData }) {
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          What the clock tree added, from the flow's log and its power report for the finished layout
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Flip-flops</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Clock buffers</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Added loads</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Moves to make room</th>
            <th scope="col" className="px-5 py-2.5 font-bold">Clock share of power</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => (
            <tr key={d.id}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
              <td className={num}>{count(d.sinks.flops)}</td>
              <td className={num}>{count(d.log.buffers)}</td>
              <td className={num}>{count(d.log.dummyLoads)}</td>
              <td className={num}>{count(d.log.movesAfterTree)}</td>
              <td className="px-5 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="block h-2.5 rounded-full bg-ds-mint-deep" style={{ width: `${d.power.finished.clockPct * 2.4}px` }} aria-hidden />
                  <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{d.power.finished.clockPct.toFixed(1)}%</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TreeFindings({ data }: { data: ClockTreeDesignData }) {
  const gcd = byId(data, 'gcd');
  const top = strongest(data);
  const cells = [...new Set(data.designs.flatMap((d) => d.nodes.map((n) => n.cell)))].sort((a, b) => Number(a.split('_')[1]) - Number(b.split('_')[1]));
  const shares = data.designs.map((d) => d.power.finished.clockPct);
  return (
    <>
      <section className="mt-12">
        <SectionHeading>What a tree is made of</SectionHeading>
        <p className={PROSE}>
          The library has buffers meant for clocks. In these three runs the flow used {cells.join(', ').replace(/, ([^,]*)$/, ' and $1')}.
          The largest, {top.cell}, may drive {ff(top.maxLoadFf)} and is itself a load of {ff(top.inputFf)} for whatever
          drives it. That ratio is what makes a tree work: each level multiplies how much the level above it can
          reach.
        </p>
        <p className={PROSE}>
          Two more things come with the tree. The first is the added loads of the second step, {count(gcd.log.dummyLoads)} of
          them in gcd. The second is an instruction to the router. In gcd, the two clock nets nearest the pin are
          marked in the DEF to be routed 0.40 um from any neighbour on metal 1, where the normal minimum is 0.14 um. A signal
          switching right next to a clock wire can shift the clock edge, and every flip-flop below that wire would
          feel it. The{' '}
          <Link to="/learn/noise/crosstalk" className={INLINE_LINK}>
            Signal Integrity
          </Link>{' '}
          topic shows that effect.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What it costs</SectionHeading>
        <p className={PROSE}>
          The buffers need sites, so cells that were already placed had to move aside. They also need power, and
          that is the larger cost.
        </p>
        <CostTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          In the flow's power estimate for the finished layouts, the clock network takes {Math.min(...shares).toFixed(0)} to{' '}
          {Math.max(...shares).toFixed(0)} percent of the total. The clock is the one signal certain to switch twice in
          every cycle, and it reaches every flip-flop. This is why designers switch the clock off for registers that
          have nothing to do, with gates placed inside the tree. That is called clock gating. These three designs
          have none: every cell in their trees is a buffer.
        </p>
        <p className={PROSE}>
          <Link to={SKEW_PAGE.path} className={NEXT_LINK}>
            Next: when the edge arrives, flip-flop by flip-flop
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function ClockTreeTreePage({ completedChapters, onChapterCompleted }: ClockTreePageProps) {
  const { data, error } = useClockTreeDesign();
  return (
    <TopicShell
      topic={CLOCK_TREE_TOPIC}
      page={TREE_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Every flip-flop in a block listens to the same clock, and the whole idea of synchronous logic rests on
          them hearing it together. Through placement, the tools simply assumed they do. This step makes it true,
          or nearly: it builds the network of buffers that carries one clock edge from a pin to every flip-flop.
          This page shows that network in the real designs of this course.
        </p>
      }
    >
      {data ? (
        <>
          <TreeLab data={data} />
          <TreeFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="clock tree data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(CLOCK_TREE_TOPIC.id, TREE_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'why',
            prompt: 'A block has 1,000 flip-flops. Why can the clock pin not simply be wired to all of them?',
            options: [
              { id: 'a', label: 'Because a net may connect at most 15 pins.' },
              { id: 'b', label: 'Because their inputs together are a heavier load than any one driver is allowed to carry, and far flip-flops would see the edge later than near ones.' },
              { id: 'c', label: 'Because flip-flops need different clocks.' },
            ],
            correctId: 'b',
            explanation:
              'A tree splits the load so that every buffer drives a small group, and gives every flip-flop a path of similar length. The figure of 15 was the stopping rule of one tool in one run, not a law.',
          },
          {
            id: 'power',
            prompt: 'In these designs the clock network takes about a quarter to a third of the power. What explains so large a share for so few cells?',
            options: [
              { id: 'a', label: 'Clock buffers leak more than other cells.' },
              { id: 'b', label: 'The clock switches twice in every cycle and drives every flip-flop, while most data signals switch far less often.' },
              { id: 'c', label: 'The clock runs at a higher voltage.' },
            ],
            correctId: 'b',
            explanation:
              'Dynamic power follows how often a capacitance is charged. No signal in a synchronous block is charged and discharged more often than its clock.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  Skew and insertion delay                                                */
/* -------------------------------------------------------------------------- */

const CHART_TEXT = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;

/** The edge on its way down the tree: when it reaches each level, on one time axis that starts at the pin. */
function JourneyChart({ design }: { design: ClockTreeDesign }) {
  const W = 760;
  const L = 150;
  const R = 34;
  const ROW = 38;
  const T = 30;
  const depths = [...new Set(design.nodes.map((n) => n.depth))].sort((a, b) => a - b);
  const rows = [
    ...depths.map((depth) => {
      const at = design.nodes.filter((n) => n.depth === depth).map((n) => n.arrivalNs);
      return { label: depth === 0 ? 'First buffer' : `Buffers, level ${depth + 1}`, lo: Math.min(...at), hi: Math.max(...at) };
    }),
    { label: 'Flip-flops', lo: design.latency.minNs, hi: design.latency.maxNs },
  ];
  const H = T + rows.length * ROW + 44;
  const end = Math.max(design.latency.maxNs, design.latency.assumedNs ?? 0) * 1.08;
  const x = (t: number) => L + (t / end) * (W - L - R);
  const step = end > 0.5 ? 0.2 : 0.1;
  const ticks = Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step);
  const assumed = design.latency.assumedNs;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full min-w-[620px]"
      role="img"
      aria-label={`The clock edge of ${design.designName} on its way down the tree. ${rows.map((r) => `${r.label}: ${r.lo === r.hi ? r.lo.toFixed(3) : `${r.lo.toFixed(3)} to ${r.hi.toFixed(3)}`} nanoseconds after the pin`).join('. ')}.`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={T - 6} y2={T + rows.length * ROW} stroke={SURFACES.line} strokeWidth={1} />
          <text x={x(t)} y={T + rows.length * ROW + 18} textAnchor="middle" {...CHART_TEXT}>
            {t.toFixed(1)}
          </text>
        </g>
      ))}
      {assumed !== null && (
        <g>
          <line x1={x(assumed)} x2={x(assumed)} y1={T - 6} y2={T + rows.length * ROW} stroke={INK.separator} strokeWidth={1.5} strokeDasharray="4 4" />
          <text x={x(assumed)} y={T - 12} textAnchor="middle" {...CHART_TEXT} fontWeight={700}>
            {`assumed: ${assumed.toFixed(3)}`}
          </text>
        </g>
      )}
      {rows.map((r, i) => {
        const y = T + i * ROW + ROW / 2;
        const last = i === rows.length - 1;
        return (
          <g key={r.label}>
            <text x={L - 14} y={y + 4} textAnchor="end" {...CHART_TEXT} fontWeight={700} fill={INK.primary}>
              {r.label}
            </text>
            <line x1={x(0)} x2={x(r.lo)} y1={y} y2={y} stroke={INK.separator} strokeWidth={last ? 2.5 : 1.5} />
            <rect x={x(r.lo) - 1.5} y={y - 8} width={Math.max(3, x(r.hi) - x(r.lo) + 3)} height={16} rx={1.5} fill={INK.primary} />
          </g>
        );
      })}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" {...CHART_TEXT}>
        nanoseconds after the edge enters the clk pin
      </text>
    </svg>
  );
}

/** The last row of the journey, magnified: how many flip-flops the edge reaches in each slice of time. */
function ArrivalHistogram({ design }: { design: ClockTreeDesign }) {
  const W = 760;
  const H = 230;
  const L = 56;
  const R = 34;
  const T = 22;
  const B = 50;
  const arrivals = design.sinks.arrivalNs.slice(0, design.sinks.flops);
  const lo = design.latency.minNs;
  const hi = design.latency.maxNs;
  const span = Math.max(hi - lo, 1e-6);
  const bins = Math.min(24, Math.max(6, Math.round(Math.sqrt(arrivals.length) * 1.2)));
  const counts = Array.from({ length: bins }, () => 0);
  for (const a of arrivals) counts[Math.min(bins - 1, Math.max(0, Math.floor(((a - lo) / span) * bins)))] += 1;
  const most = Math.max(...counts);
  const bw = (W - L - R) / bins;
  const y = (c: number) => T + (1 - c / most) * (H - T - B);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full min-w-[620px]"
      role="img"
      aria-label={`How many of the ${arrivals.length} flip-flops of ${design.designName} the clock edge reaches in each slice of time, from ${lo.toFixed(4)} to ${hi.toFixed(4)} nanoseconds: a spread of ${ps(design.latency.skewNs, 1)}.`}
    >
      {[0, most].map((c) => (
        <g key={c}>
          <line x1={L} x2={W - R} y1={y(c)} y2={y(c)} stroke={SURFACES.line} strokeWidth={1} />
          <text x={L - 8} y={y(c) + 4} textAnchor="end" {...CHART_TEXT}>
            {c}
          </text>
        </g>
      ))}
      {counts.map((c, i) =>
        c === 0 ? null : <rect key={i} x={L + i * bw + 1} y={y(c)} width={bw - 2} height={H - B - y(c)} fill={INK.separator} />,
      )}
      <text x={L} y={H - B + 18} textAnchor="start" {...CHART_TEXT} fontWeight={700} fill={INK.primary}>
        {`first: ${lo.toFixed(4)} ns`}
      </text>
      <text x={W - R} y={H - B + 18} textAnchor="end" {...CHART_TEXT} fontWeight={700} fill={INK.primary}>
        {`last: ${hi.toFixed(4)} ns`}
      </text>
      <text x={(L + W - R) / 2} y={H - B + 18} textAnchor="middle" {...CHART_TEXT}>
        {`skew: ${ps(design.latency.skewNs, 1)}`}
      </text>
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" {...CHART_TEXT}>
        flip-flops reached in each slice of time
      </text>
    </svg>
  );
}

function ArrivalLab({ data }: { data: ClockTreeDesignData }) {
  const [designId, setDesignId] = useState('riscv32i');
  const d = byId(data, designId);
  const share = (d.latency.skewNs / d.clock.periodNs) * 100;
  return (
    <LabFrame
      title="One edge, from the pin to every flip-flop"
      subtitle={`${d.designName}: ${d.name}`}
      provenance="Flow Output"
      provenanceDetail="Arrival times of the rising clock edge, computed by OpenSTA, the timing engine of the flow, on the database that this course's run of the flow wrote after clock tree synthesis. Wires are estimated from the placement, as the flow does at this step. The first and last arrival match the engine's own clock latency report. The assumed value is the one in the design's constraints file."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <span className="text-[14px] font-semibold text-ds-ink">The upper chart is the whole trip. The lower one magnifies its last row.</span>
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-2 border-b-[1.5px] border-ds-line p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="overflow-x-auto">
            <JourneyChart design={d} />
          </div>
          <div className="overflow-x-auto border-t-[1.5px] border-ds-line pt-3">
            <ArrivalHistogram design={d} />
          </div>
        </div>
        <div className="grid content-start gap-3 p-5" aria-live="polite">
          <Meter label="Insertion delay" value={`${ns(d.latency.minNs)} to ${ns(d.latency.maxNs)}`} detail="From the pin to a flip-flop" />
          <Meter label="Skew" value={ps(d.latency.skewNs, 1)} detail="Between the first and the last flip-flop" />
          <Meter label="Clock period" value={ns(d.clock.periodNs, 1)} detail={`Skew is ${share.toFixed(1)} percent of it`} />
          <Meter
            label="Assumed before the tree"
            value={d.latency.assumedNs === null ? 'nothing' : ns(d.latency.assumedNs)}
            detail={d.latency.assumedNs === null ? 'The constraints of this design gave no figure' : 'Written in the constraints by the designer'}
          />
        </div>
      </div>
    </LabFrame>
  );
}

function SkewTable({ data }: { data: ClockTreeDesignData }) {
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  const stages = data.designs[0].stages;
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          Skew, and the worst hold slack, at the end of each step from here on. From the flow's metrics files.
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" rowSpan={2} className="px-5 py-2.5 align-bottom font-bold">Design</th>
            <th scope="colgroup" colSpan={stages.length} className="px-4 pt-2.5 text-center font-bold">Skew</th>
            <th scope="colgroup" colSpan={stages.length} className="border-l-[1.5px] border-ds-line px-4 pt-2.5 text-center font-bold">Worst hold slack</th>
          </tr>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            {[0, 1].map((group) =>
              stages.map((s, i) => (
                <th key={`${group}-${s.id}`} scope="col" className={`px-4 py-2.5 text-right font-bold ${group === 1 && i === 0 ? 'border-l-[1.5px] border-ds-line' : ''}`}>
                  {s.label}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => (
            <tr key={d.id}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
              {d.stages.map((s) => (
                <td key={s.id} className={num}>{ps(s.skewNs, 1)}</td>
              ))}
              {d.stages.map((s, i) => (
                <td key={s.id} className={`${num} ${i === 0 ? 'border-l-[1.5px] border-ds-line' : ''}`}>{`${s.holdWsNs >= 0 ? '+' : ''}${s.holdWsNs.toFixed(2)} ns`}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RepairTable({ data }: { data: ClockTreeDesignData }) {
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          Timing repair right after the tree, from the flow's logs
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Paths ending late</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Worst setup slack</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Cells resized</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Buffers added</th>
            <th scope="col" className="px-5 py-2.5 text-right font-bold">Hold violations</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => {
            const r = d.log.repair;
            return (
              <tr key={d.id}>
                <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
                <td className={num}>{r ? `${count(r.failingBefore)} to ${count(r.failingAfter)}` : 'none'}</td>
                <td className={num}>{r ? `${r.wnsBeforeNs.toFixed(2)} to ${r.wnsAfterNs.toFixed(2)} ns` : `+${d.stages[0].wsNs.toFixed(2)} ns`}</td>
                <td className={num}>{r ? count(r.resized) : '0'}</td>
                <td className={num}>{r ? count(r.inserted) : '0'}</td>
                <td className={`${num} !px-5`}>{d.log.holdViolations === 0 ? 'none' : 'see log'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SkewFindings({ data }: { data: ClockTreeDesignData }) {
  const gcd = byId(data, 'gcd');
  const core = byId(data, 'riscv32i');
  const pipe = byId(data, 'micro_pipe');
  const r = core.log.repair;
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Insertion delay: late, but late together</SectionHeading>
        <p className={PROSE}>
          Inside a block, a delay that every flip-flop shares changes nothing. If both the flip-flop that sends a
          value and the one that receives it hear the clock {ns(gcd.latency.minNs, 2)} late, the time between them is
          what it was. Insertion delay matters at the edge of the block, where signals arrive from logic that is
          clocked by some other tree.
        </p>
        <p className={PROSE}>
          For that reason it is estimated long before the tree exists. The constraints file of gcd tells the
          tools to assume {ns(gcd.latency.assumedNs ?? 0, 2)}, both for the block's own clock and for the clock of
          the outside world that its inputs are timed against. The tree then came out at {ns(gcd.latency.minNs)} to{' '}
          {ns(gcd.latency.maxNs)}. For the processor core the assumption was {ns(core.latency.assumedNs ?? 0)} and the
          tree gave {ns(core.latency.minNs)} to {ns(core.latency.maxNs)}.
          {pipe.latency.assumedNs === null && ' The constraints of micro_pipe assume nothing.'} Once the tree is built,
          the flow replaces the assumption for the block's own clock with one line, set_propagated_clock, which
          tells every later timing run to use the real tree.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Skew: the part that does not cancel</SectionHeading>
        <p className={PROSE}>
          What the two flip-flops of a path do not share is the skew between them. If the receiving one hears the
          edge later than the sending one, the data has that much more time to arrive, which helps setup, and the
          old value has to hold that much longer, which hurts hold. The other way round, the effects swap. The{' '}
          <Link to="/learn/timing/setup-hold" className={INLINE_LINK}>
            Static Timing
          </Link>{' '}
          topic has a lab for exactly this trade.
        </p>
        <SkewTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          The flow's figure counts only pairs of flip-flops that have a path between them, so it can be smaller
          than the spread over all flip-flops in the lab above. Two things stand out. Skew is small next to the
          clock period in all three designs, and it shifts a little at each step as better wire estimates replace
          rough ones. And every hold check passes. Hold is a race
          within a single clock edge, so it means little while the clock is ideal and is checked in earnest from
          this step on. Where a hold check fails, the usual cure is delay: buffers added to the path that is too
          fast. The metrics file of this step has a field that counts them, and it reads 0 for all three designs.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Repair again, with a real clock</SectionHeading>
        <p className={PROSE}>
          With real arrival times at every flip-flop, the slack of every path changes a little, and the flow runs
          timing repair once more.
        </p>
        <RepairTable data={data} />
        {r && (
          <p className={`${PROSE} !mt-5`}>
            In the processor core, {count(r.failingBefore)} paths ended late before this repair and {count(r.failingAfter)}{' '}
            after it, for {count(r.resized)} resized cells and {count(r.inserted)} new buffers. Since repair changes the
            netlist, the flow then compares the netlist after it with the one before, with the kind of proof shown
            in the{' '}
            <Link to="/learn/equivalence/miter" className={INLINE_LINK}>
              Equivalence Checking
            </Link>{' '}
            topic. All three logs end that check with the same line: the output of repair passed.
          </p>
        )}
        <p className={PROSE}>
          <Link to={REPORTS_PAGE.path} className={NEXT_LINK}>
            Next: read the tree in the flow's files
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function ClockTreeSkewPage({ completedChapters, onChapterCompleted }: ClockTreePageProps) {
  const { data, error } = useClockTreeDesign();
  return (
    <TopicShell
      topic={CLOCK_TREE_TOPIC}
      page={SKEW_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A clock tree is judged by two numbers. Insertion delay is how long the edge takes from the pin to a
          flip-flop. Skew is how much that time differs from one flip-flop to another. This page follows one edge
          down the trees of the three designs and then looks at what each number does to timing.
        </p>
      }
    >
      {data ? (
        <>
          <ArrivalLab data={data} />
          <SkewFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="clock arrival data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(CLOCK_TREE_TOPIC.id, SKEW_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'latency',
            prompt: 'A redesign of a clock tree adds 0.2 ns of delay to every branch equally. What happens to the paths between flip-flops inside the block?',
            options: [
              { id: 'a', label: 'Every path loses 0.2 ns of slack.' },
              { id: 'b', label: 'Nothing. Sender and receiver are late by the same amount. Only paths that cross the edge of the block are affected.' },
              { id: 'c', label: 'Every path gains 0.2 ns of slack.' },
            ],
            correctId: 'b',
            explanation:
              'Insertion delay shared by both ends of a path cancels. It matters where the other end is clocked by something else, which is why it is written into the constraints at the block boundary.',
          },
          {
            id: 'hold',
            prompt: 'Why do hold violations typically first show up after the clock tree is built?',
            options: [
              { id: 'a', label: 'Because the clock tree slows down the data paths.' },
              { id: 'b', label: 'Because with an ideal clock both flip-flops of a path hear the edge at the same instant. Hold fails when the receiving one hears it later, and that needs a real tree.' },
              { id: 'c', label: 'Because hold checks are switched off before this step.' },
            ],
            correctId: 'b',
            explanation:
              'Hold is about the same clock edge at two flip-flops. Skew in the wrong direction lets new data overtake the old value. Before the tree there is no skew to cause it.',
          },
        ]}
      />
    </TopicShell>
  );
}
