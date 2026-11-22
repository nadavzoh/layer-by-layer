import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { FloorplanDesign, FloorplanDesignData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import {
  FloorplanCanvas,
  GRID_SWATCHES,
  type FloorplanLayers,
  type NetFilter,
} from '../components/floorplan/FloorplanCanvas';
import {
  DEF_PAGE,
  FLOORPLAN_TOPIC,
  GRID_PAGE,
  PLAN_PAGE,
  count,
  um,
  useFloorplanDesign,
  type FloorplanPageProps,
} from '../components/floorplan/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';

const NONE: FloorplanLayers = { rows: false, taps: false, pins: false, rails: false, vertical: false, horizontal: false, vias: false };

interface StepText {
  title: string;
  body: ReactNode;
  meters: { label: string; value: string; detail?: string }[];
  summary: string;
}

interface LabStep {
  id: string;
  label: string;
  show: FloorplanLayers;
  describe: (design: FloorplanDesign, data: FloorplanDesignData) => StepText;
}

function stripesOn(design: FloorplanDesign, layer: string): number {
  return design.power.find((p) => p.layer === layer)?.stripes ?? 0;
}

/* -------------------------------------------------------------------------- */
/* The steps of the two labs                                                   */
/* -------------------------------------------------------------------------- */

const PLAN_STEPS: LabStep[] = [
  {
    id: 'die',
    label: 'Die and core',
    show: NONE,
    describe: (d) => {
      const w = d.die[2] - d.die[0];
      const h = d.die[3] - d.die[1];
      const asked =
        d.request.mode === 'utilization'
          ? `The flow was asked for a square core that the cells from synthesis would fill to ${d.request.utilizationPct.toFixed(0)} percent, and worked the size out from their total area.`
          : 'For this design the die and core were given directly, as two boxes in micrometres.';
      return {
        title: 'A box for the block, and a smaller box for cells',
        body: (
          <>
            <p>
              The outer line is the die: the area of silicon this block may occupy. The dashed line is the core,
              the part of it where standard cells may be placed. The margin between them keeps cells clear of the
              edge, where the pins will sit.
            </p>
            <p>{asked}</p>
          </>
        ),
        meters: [
          { label: 'Die', value: `${um(w)} x ${um(h)} um` },
          { label: 'Core area', value: `${um(d.coreAreaUm2, 0)} um2` },
          { label: 'Cells from synthesis', value: `${count(d.instances)}`, detail: `${um(d.instanceAreaUm2, 0)} um2 in total` },
          { label: 'Core filled', value: `${(d.effectiveUtilization * 100).toFixed(1)}%`, detail: 'Cell area divided by core area' },
        ],
        summary: `Floorplan of ${d.designName}: a die ${um(w)} by ${um(h)} micrometres, with the core area marked inside it.`,
      };
    },
  },
  {
    id: 'rows',
    label: 'Rows',
    show: { ...NONE, rows: true },
    describe: (d, data) => ({
      title: 'The core is ruled into rows',
      body: (
        <>
          <p>
            Cells are not placed freely. The core is divided into rows exactly one cell high, and each row into
            sites {data.site.widthUm} um wide. A cell occupies a whole number of sites, so every legal position is a
            slot on this grid.
          </p>
          <p>
            Every second row is drawn darker because it is flipped upside down. A flipped row puts its ground rail
            against the ground rail of the row below it, and its power rail against the one above, so neighbouring
            rows share them.
          </p>
        </>
      ),
      meters: [
        { label: 'Rows', value: count(d.rowCount), detail: `Each ${data.site.heightUm} um high` },
        { label: 'Sites per row', value: count(d.sitesPerRow), detail: `Each ${data.site.widthUm} um wide` },
        { label: 'Sites in all', value: count(d.rowCount * d.sitesPerRow) },
        { label: 'Core width', value: `${um(d.core[2] - d.core[0], 2)} um`, detail: `${count(d.sitesPerRow)} x ${data.site.widthUm}` },
      ],
      summary: `Floorplan of ${d.designName}: the core divided into ${d.rowCount} rows of ${d.sitesPerRow} sites.`,
    }),
  },
  {
    id: 'taps',
    label: 'Tap cells',
    show: { ...NONE, rows: true, taps: true },
    describe: (d, data) => {
      const tapArea = d.tapCount * data.site.widthUm * data.site.heightUm;
      return {
        title: 'The first cells placed do no logic',
        body: (
          <>
            <p>
              Each dark mark is a tap cell, one site wide. It ties the silicon under the transistors, the wells, to
              power and ground. Without a tap nearby, a well can drift in voltage and open a current path between
              power and ground that was never meant to exist, a failure called latch-up.
            </p>
            <p>
              The logic cells of this library contain no taps of their own, so the flow lays tap cells out first,
              in a checkerboard whose spacing follows from a distance of {data.tapDistanceUm.toFixed(0)} um in the
              platform's settings. They are fixed: placement has to work around them.
            </p>
          </>
        ),
        meters: [
          { label: 'Tap cells', value: count(d.tapCount) },
          { label: 'Area they take', value: `${um(tapArea, 0)} um2`, detail: `${((tapArea / d.coreAreaUm2) * 100).toFixed(1)}% of the core` },
        ],
        summary: `Floorplan of ${d.designName}: ${d.rowCount} rows with ${d.tapCount} tap cells in a staggered pattern.`,
      };
    },
  },
  {
    id: 'pins',
    label: 'Pins',
    show: { ...NONE, rows: true, taps: true, pins: true },
    describe: (d) => {
      const inputs = d.pins.filter((p) => p.direction === 'input').length;
      const onLayer = (layer: string) => d.pins.filter((p) => p.layer === layer).length;
      return {
        title: 'Pins on the edge of the die',
        body: (
          <>
            <p>
              Each square on the outline is a pin: a small piece of metal where a signal of the top module crosses
              the edge of the block. Filled squares are inputs, hollow ones outputs. Pins on the top and bottom
              edges are on met2, whose wires run vertically. Pins on the left and right are on met3, whose wires
              run horizontally.
            </p>
            <p>
              This flow chooses the positions itself, after a rough first placement, so that each pin lands near
              the cells it connects to. A block that is part of a larger chip does not get that freedom: its pins
              have to meet the wires of its neighbours, and are assigned from the level above.
            </p>
          </>
        ),
        meters: [
          { label: 'Signal pins', value: count(d.pins.length), detail: `${inputs} inputs, ${d.pins.length - inputs} outputs` },
          { label: 'By layer', value: `${onLayer('met2')} + ${onLayer('met3')}`, detail: 'met2 on top and bottom, met3 on the sides' },
        ],
        summary: `Floorplan of ${d.designName}: rows, tap cells, and ${d.pins.length} signal pins on the edges of the die.`,
      };
    },
  },
];

const GRID_STEPS: LabStep[] = [
  {
    id: 'rails',
    label: 'Rails',
    show: { ...NONE, rows: true, rails: true },
    describe: (d, data) => {
      const rule = data.recipe.find((r) => r.followPins) ?? data.recipe[0];
      return {
        title: 'A rail along every row boundary',
        body: (
          <>
            <p>
              Every standard cell has a power pin along one edge and a ground pin along the other, at the same
              height in every cell. A strip of {rule.layer} laid along each row boundary therefore touches all the
              cells on both sides of it. These strips are the rails.
            </p>
            <p>
              They alternate, VDD then VSS, which is why every second row is flipped. {d.rowCount} rows need{' '}
              {stripesOn(d, rule.layer)} rails.
            </p>
          </>
        ),
        meters: [
          { label: 'Rails', value: count(stripesOn(d, rule.layer)), detail: `On ${rule.layer}, running horizontally` },
          { label: 'Rail width', value: `${rule.widthUm} um`, detail: 'A signal wire on this layer is 0.14 um' },
        ],
        summary: `Power grid of ${d.designName}: ${stripesOn(d, rule.layer)} horizontal rails along the row boundaries, alternating VDD and VSS.`,
      };
    },
  },
  {
    id: 'vertical',
    label: 'Vertical straps',
    show: { ...NONE, rows: true, rails: true, vertical: true },
    describe: (d, data) => {
      const rule = data.recipe.find((r) => r.layer === 'met4') ?? data.recipe[1];
      return {
        title: 'Wide straps across the rails',
        body: (
          <>
            <p>
              A rail is thin, and it runs the whole width of the core. Fed from its ends alone, the cells in the
              middle would see a lower voltage than those at the edge. So wide vertical straps are laid over the
              rails, three layers up on {rule.layer}, to feed each rail at several points along its length.
            </p>
            <p>
              The recipe asks for a strap of each net every {rule.pitchUm} um, with the two nets interleaved, so a
              strap of one or the other comes every {(rule.pitchUm / 2).toFixed(2)} um.
            </p>
          </>
        ),
        meters: [
          { label: 'Vertical straps', value: count(stripesOn(d, rule.layer)), detail: `On ${rule.layer}` },
          { label: 'Strap width', value: `${rule.widthUm} um`, detail: `${(rule.widthUm / 0.48).toFixed(1)} times a rail` },
        ],
        summary: `Power grid of ${d.designName}: horizontal rails crossed by ${stripesOn(d, rule.layer)} wide vertical straps.`,
      };
    },
  },
  {
    id: 'horizontal',
    label: 'Horizontal straps',
    show: { ...NONE, rows: true, rails: true, vertical: true, horizontal: true },
    describe: (d, data) => {
      const rule = data.recipe.find((r) => r.layer === 'met5') ?? data.recipe[2];
      return {
        title: 'A second set of straps, on the top layer',
        body: (
          <>
            <p>
              The top layer, {rule.layer}, is the thickest metal in the process and the best conductor. Straps on
              it run horizontally across the vertical ones, turning the straps into a mesh.
            </p>
            <p>
              These top straps are also the power pins of the block. Whatever surrounds this block connects its
              own supply to them, and all the current the block uses comes in through here.
            </p>
          </>
        ),
        meters: [
          { label: 'Horizontal straps', value: count(stripesOn(d, rule.layer)), detail: `On ${rule.layer}` },
          { label: 'Strap width', value: `${rule.widthUm} um`, detail: `One of each net every ${rule.pitchUm} um` },
        ],
        summary: `Power grid of ${d.designName}: rails, vertical straps, and ${stripesOn(d, rule.layer)} horizontal straps on the top layer.`,
      };
    },
  },
  {
    id: 'vias',
    label: 'Connections',
    show: { ...NONE, rows: true, rails: true, vertical: true, horizontal: true, vias: true },
    describe: (d) => {
      const top = d.vias.filter((v) => v.to === 'met5').length;
      const down = d.vias.length - top;
      return {
        title: 'Vias join the layers, net by net',
        body: (
          <>
            <p>
              Metal on different layers does not touch where it crosses. Each black mark is a stack of vias
              placed where two shapes of the same net cross. A square joins a vertical strap to the top strap
              above it. A thin bar joins it to the rail beneath. Where VDD crosses VSS there is nothing, and the
              two nets stay apart.
            </p>
            <p>
              Follow the current: in through a top strap, down to a vertical strap, down again to a rail, along the
              rail, and into a cell. A rail also runs under every top strap, and it may belong to the other net, so
              show one net at a time to see that each is a complete mesh of its own.
            </p>
          </>
        ),
        meters: [
          { label: 'Strap to strap', value: count(top), detail: 'met4 up to met5' },
          { label: 'Strap to rail', value: count(down), detail: 'met4 down to met1, through met3 and met2' },
        ],
        summary: `Power grid of ${d.designName}: the complete mesh, with ${d.vias.length} via stacks joining shapes of the same net.`,
      };
    },
  },
];

/* -------------------------------------------------------------------------- */
/* One lab, used with either list of steps                                     */
/* -------------------------------------------------------------------------- */

function Swatch({ colors, children }: { colors: (string | null)[]; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ds-ink-body">
      <span className="flex gap-1" aria-hidden>
        {colors.map((color, i) => (
          <span
            key={i}
            className="h-3 w-5 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line"
            style={{ backgroundColor: color ?? undefined }}
          />
        ))}
      </span>
      {children}
    </span>
  );
}

function FloorplanLab({
  data,
  steps,
  title,
  subtitle,
  provenanceDetail,
  withNetFilter = false,
}: {
  data: FloorplanDesignData;
  steps: LabStep[];
  title: string;
  subtitle: (design: FloorplanDesign) => string;
  provenanceDetail: string;
  withNetFilter?: boolean;
}) {
  const [designId, setDesignId] = useState('gcd');
  const [index, setIndex] = useState(0);
  const [net, setNet] = useState<NetFilter>('both');
  const design = data.designs.find((d) => d.id === designId) ?? data.designs[0];
  const step = steps[index];
  const text = step.describe(design, data);

  return (
    <LabFrame title={title} subtitle={subtitle(design)} provenance="Flow Output" provenanceDetail={provenanceDetail}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <div className="flex gap-2.5">
          <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            Previous step
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-compact ds-btn-primary"
            disabled={index === steps.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            Next step
          </button>
        </div>
        <ol className="flex flex-wrap gap-1.5" aria-label="Jump to a step">
          {steps.map((s, i) => (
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
            <FloorplanCanvas design={design} siteWidthUm={data.site.widthUm} show={step.show} net={withNetFilter ? net : 'both'} summary={text.summary} />
          </div>
          {withNetFilter && (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 px-2">
              <div className="ds-segmented" role="radiogroup" aria-label="Net to show">
                {(['both', 'VDD', 'VSS'] as NetFilter[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={net === n}
                    className={`ds-segmented-item ${net === n ? 'is-active' : ''}`}
                    onClick={() => setNet(n)}
                  >
                    {n === 'both' ? 'Both nets' : `${n} only`}
                  </button>
                ))}
              </div>
              <Swatch colors={[GRID_SWATCHES.horizontalVdd, GRID_SWATCHES.verticalVdd]}>VDD, power: dark</Swatch>
              <Swatch colors={[GRID_SWATCHES.horizontalVss, GRID_SWATCHES.verticalVss]}>VSS, ground: light</Swatch>
              <span className="text-[13px] text-ds-muted">Violet marks the layer that runs vertically.</span>
            </div>
          )}
        </div>

        <div className="space-y-4 p-5" aria-live="polite">
          <div>
            <p className="font-ds-mono text-xs font-bold text-ds-muted">
              Step {index + 1} of {steps.length}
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

/* -------------------------------------------------------------------------- */
/* 01  Die, rows, and pins                                                     */
/* -------------------------------------------------------------------------- */

function UtilizationTable({ data }: { data: FloorplanDesignData }) {
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  const at = (d: FloorplanDesign, id: string) => d.steps.find((s) => s.id === id)?.utilizationPct ?? 0;
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          Share of the core covered by cells, as the flow went on
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            <th scope="col" className="px-4 py-2.5 font-bold">Asked for</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Core sized</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Floorplan done</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">After placement</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">After the clock tree</th>
            <th scope="col" className="px-5 py-2.5 font-bold">At the end</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => {
            const end = at(d, '5_2_route');
            return (
              <tr key={d.id} className="align-middle">
                <th scope="row" className="px-5 py-3">
                  <span className="block font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</span>
                  <span className="mt-0.5 block text-[13px] font-normal text-ds-muted">{d.name}</span>
                </th>
                <td className="px-4 py-3 text-[14px] text-ds-ink-body">
                  {d.request.mode === 'utilization' ? `${d.request.utilizationPct.toFixed(0)}% full` : 'A fixed die and core'}
                </td>
                <td className={num}>{(d.effectiveUtilization * 100).toFixed(0)}%</td>
                <td className={num}>{at(d, '2_3_floorplan_tapcell').toFixed(0)}%</td>
                <td className={num}>{at(d, '3_4_place_resized').toFixed(0)}%</td>
                <td className={num}>{at(d, '4_1_cts').toFixed(0)}%</td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="block h-2.5 rounded-full bg-ds-mint-deep" style={{ width: `${Math.max(4, end * 1.3)}px` }} aria-hidden />
                    <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{end.toFixed(0)}%</span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PlanFindings({ data }: { data: FloorplanDesignData }) {
  const gcd = data.designs.find((d) => d.id === 'gcd') ?? data.designs[0];
  const core = data.designs.find((d) => d.id === 'riscv32i') ?? data.designs[0];
  const end = (d: FloorplanDesign) => d.steps[d.steps.length - 1];
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Deciding the size before knowing the contents</SectionHeading>
        <p className={PROSE}>
          The share of the core covered by cells is called utilization, and it is the main number a floorplan is
          judged by. The gcd block was floorplanned to be{' '}
          {gcd.request.mode === 'utilization' ? gcd.request.utilizationPct.toFixed(0) : ''} percent full, which
          looks wasteful. Follow the same core through the rest of the flow.
        </p>
        <UtilizationTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          By the end, the cells of gcd cover {end(gcd).utilizationPct.toFixed(0)} percent of a core whose size never
          changed. Their area grew from {um(gcd.instanceAreaUm2, 0)} to {um(end(gcd).areaUm2, 0)} um2, and the
          growth began at once. Before the floorplan step had finished, the flow had swapped the adder for a
          faster and larger one and enlarged cells on the slowest paths, and the tap cells had taken their share.
          Placement then added buffers, and the clock tree added more. All of it was spent chasing a demanding
          clock. The processor core, with an easier one, grew far less: from{' '}
          {(core.effectiveUtilization * 100).toFixed(0)} to {end(core).utilizationPct.toFixed(0)} percent.
        </p>
        <p className={PROSE}>
          That is the difficulty of floorplanning. The size is fixed first, on the strength of an estimate, and
          the contents are known last. Too generous, and silicon is wasted and wires are longer than they need to
          be. Too tight, and the block fails late, in placement or routing, after days of work. Some empty space
          is needed in any case: wires need room to reach the pins of the cells. What is still empty at the end
          is filled with filler cells, which contain no logic.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What these three floorplans leave out</SectionHeading>
        <p className={PROSE}>
          The blocks in this course contain standard cells and nothing else, which makes their floorplans as simple
          as a floorplan gets. On a real block, most of the work lies in what is missing here. Memories and other
          large pre-built blocks, called macros, are positioned by hand or by a tool, each with a margin around it
          where no cell may go. Regions are blocked off for wires that pass over the block. Pin positions arrive
          from the level above and are not negotiable.
        </p>
        <p className={PROSE}>
          The flow has a step for macros between the one that draws the rows and the one that adds tap cells. For
          these designs it runs, finds nothing to place, and passes the design on unchanged.
        </p>
        <p className={PROSE}>
          <Link to={GRID_PAGE.path} className={NEXT_LINK}>
            Next: bring power to every row
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function FloorplanPlanPage({ completedChapters, onChapterCompleted }: FloorplanPageProps) {
  const { data, error } = useFloorplanDesign();
  return (
    <TopicShell
      topic={FLOORPLAN_TOPIC}
      page={PLAN_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Synthesis produced a list of cells with no positions. Before any of them can be placed, someone has to
          decide how much silicon the block gets, where on it cells may go, and where its signals cross the edge.
          That set of decisions is the floorplan, and everything in implementation is built inside it. This page
          draws the floorplans of this course's three designs, in the order the flow builds them.
        </p>
      }
    >
      {data ? (
        <>
          <FloorplanLab
            data={data}
            steps={PLAN_STEPS}
            title="A floorplan, one decision at a time"
            subtitle={(d) => `${d.designName}: ${d.name}`}
            provenanceDetail="Die, rows, and tap cells are drawn from the floorplan DEF file that this course's run of the flow wrote for each design, and the pins from the DEF written after placement, which is where this flow assigns them. The numbers are those the floorplan log printed. Positions are to scale; pins are drawn larger than they are."
          />
          <PlanFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="floorplan data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(FLOORPLAN_TOPIC.id, PLAN_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'utilization',
            prompt:
              'A block is floorplanned at 40 percent utilization. At the end of the flow a report says 74 percent. The die did not change. What happened?',
            options: [
              { id: 'a', label: 'The core shrank during placement.' },
              { id: 'b', label: 'The cells grew: later steps enlarged some and added buffers, so the same core is now fuller.' },
              { id: 'c', label: 'One of the two numbers is a mistake. Utilization is fixed at the floorplan.' },
            ],
            correctId: 'b',
            explanation:
              'The core is fixed at the floorplan. The cell area is not: timing repair, the clock tree, and buffering all add to it. Utilization is always the utilization of some step.',
          },
          {
            id: 'rows',
            prompt: 'Why is every second row of cells flipped upside down?',
            options: [
              { id: 'a', label: 'So that two neighbouring rows can share one power rail or one ground rail between them.' },
              { id: 'b', label: 'So that cells in neighbouring rows cannot be mixed up.' },
              { id: 'c', label: 'Because half of the cells in a library are drawn upside down.' },
            ],
            correctId: 'a',
            explanation:
              'Each cell has power along one edge and ground along the other. Flipping alternate rows puts like rails back to back, which halves the number of rails and is why power and ground alternate up the core.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  The power grid                                                          */
/* -------------------------------------------------------------------------- */

function LayerTable({ data }: { data: FloorplanDesignData }) {
  const num = 'px-4 py-2.5 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  const metals = data.layers.filter((l) => l.name.startsWith('met'));
  const role = (name: string) => {
    const rule = data.recipe.find((r) => r.layer === name);
    if (!rule) return 'Signals only';
    return rule.followPins ? `Rails, ${rule.widthUm} um wide` : `Straps, ${rule.widthUm} um wide`;
  };
  return (
    <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          The five metal layers of SKY130, from the technology file
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Layer</th>
            <th scope="col" className="px-4 py-2.5 font-bold">Runs</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Thickness</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Signal wire width</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Ohms per square</th>
            <th scope="col" className="px-5 py-2.5 font-bold">In the grid</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {[...metals].reverse().map((l) => (
            <tr key={l.name} className="align-middle">
              <th scope="row" className="px-5 py-2.5 font-ds-mono text-[13.5px] font-bold text-ds-ink">{l.name}</th>
              <td className="px-4 py-2.5 text-[14px] capitalize text-ds-ink-body">{l.direction}</td>
              <td className={num}>{l.thicknessUm} um</td>
              <td className={num}>{l.widthUm} um</td>
              <td className={num}>{l.ohmPerSquare}</td>
              <td className="px-5 py-2.5 text-[14px] text-ds-ink-body">{role(l.name)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GridFindings({ data }: { data: FloorplanDesignData }) {
  const gcd = data.designs.find((d) => d.id === 'gcd') ?? data.designs[0];
  const layer = (name: string) => data.layers.find((l) => l.name === name) ?? data.layers[0];
  const rule = (name: string) => data.recipe.find((r) => r.layer === name) ?? data.recipe[0];
  const coreWidth = gcd.core[2] - gcd.core[0];
  const railOhms = (layer('met1').ohmPerSquare * coreWidth) / rule('met1').widthUm;
  const strapOhms = (layer('met5').ohmPerSquare * coreWidth) / rule('met5').widthUm;
  // The farthest any point of a rail lies from a vertical strap of its own net
  const reach = Math.max(
    ...(['VDD', 'VSS'] as const).map((net) => {
      const xs = gcd.stripes
        .filter((s) => s.net === net && !s.followPin && s.x1 === s.x2)
        .map((s) => s.x1)
        .sort((a, b) => a - b);
      if (xs.length === 0) return coreWidth;
      const gaps = xs.slice(1).map((x, i) => (x - xs[i]) / 2);
      return Math.max(xs[0] - gcd.core[0], gcd.core[2] - xs[xs.length - 1], ...gaps);
    }),
  );
  const reachOhms = (layer('met1').ohmPerSquare * reach) / rule('met1').widthUm;
  const share = (name: string) => gcd.power.find((p) => p.layer === name)?.sharePct ?? 0;
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Why the grid is built in layers</SectionHeading>
        <p className={PROSE}>
          A wire has resistance, and current flowing through resistance loses voltage. The resistance of a wire is
          its sheet resistance, a property of the layer given in ohms per square, multiplied by its length and
          divided by its width. The layers of a process differ a great deal in this.
        </p>
        <LayerTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          Take a rail of gcd: {rule('met1').widthUm} um of met1 running the {um(coreWidth, 2)} um width of the core.
          From one end to the other it measures {layer('met1').ohmPerSquare} x {um(coreWidth, 2)} /{' '}
          {rule('met1').widthUm} = {railOhms.toFixed(0)} ohms. A top-layer strap of the same length is{' '}
          {strapOhms.toFixed(1)} ohms, because the metal is thicker and the strap wider.
        </p>
        <p className={PROSE}>
          So the grid is a hierarchy. Thick, wide metal at the top carries current across the block. The thin
          rails carry it only the last stretch: with the straps in place, no point on a rail of gcd is more than{' '}
          {reach.toFixed(1)} um from a strap of its own net, which is {reachOhms.toFixed(1)} ohms of rail.
          Whether the voltage that reaches each cell is good enough is checked at signoff, in the{' '}
          <Link to="/learn/power/ir-drop" className="font-semibold text-ds-mint-deep underline">
            IR drop
          </Link>{' '}
          analysis.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What the grid costs</SectionHeading>
        <p className={PROSE}>
          Metal used for power cannot carry signals. In gcd the rails cover {share('met1').toFixed(0)} percent of
          the core on met1, and the straps {share('met4').toFixed(0)} percent on met4 and{' '}
          {share('met5').toFixed(0)} percent on met5. Each connection from a strap down to a rail also needs a
          small pad on the two layers in between, which blocks signal wires there. The router of a later topic has
          to work with what is left.
        </p>
        <p className={PROSE}>
          This is a real trade. A denser grid delivers a steadier voltage and leaves fewer tracks for signals. The
          recipe is usually worked out once for a whole chip and handed to every block as a given, so block owners
          meet it as a constraint, not as a choice.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>On a larger chip</SectionHeading>
        <p className={PROSE}>
          This grid has one supply, five metal layers, and a block small enough that two or three straps reach
          everything. Modern chips have ten or more metal layers and bring power in from the top through an array
          of bumps over the whole die. They often have several supplies, regions that can be switched off through
          rows of switch cells, and capacitor cells scattered among the logic to steady the voltage. The principle
          is the one on this page: wide metal above, narrow metal below, connected net by net.
        </p>
        <p className={PROSE}>
          <Link to={DEF_PAGE.path} className={NEXT_LINK}>
            Next: read the floorplan as a file
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function FloorplanGridPage({ completedChapters, onChapterCompleted }: FloorplanPageProps) {
  const { data, error } = useFloorplanDesign();
  return (
    <TopicShell
      topic={FLOORPLAN_TOPIC}
      page={GRID_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Every cell needs a connection to power and to ground, and across a block they draw a current that thin
          wires cannot deliver without losing voltage on the way. The power grid is the metal that carries it. It
          is built at the floorplan, before any cell is placed, because it claims space on the routing layers that
          everything after it has to respect. This page builds the grid of a real block layer by layer.
        </p>
      }
    >
      {data ? (
        <>
          <FloorplanLab
            data={data}
            steps={GRID_STEPS}
            withNetFilter
            title="The power grid, from the rails up"
            subtitle={(d) => `${d.designName}: two nets, VDD and VSS, on three metal layers`}
            provenanceDetail="Every rail, strap, and via stack is drawn from the SPECIALNETS section of the floorplan DEF file that this course's run of the flow wrote for each design, to scale. Widths and spacings are those of the power grid recipe that ships with the flow for SKY130."
          />
          <GridFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="power grid data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(FLOORPLAN_TOPIC.id, GRID_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'top-metal',
            prompt: 'Why are the wide power straps put on the upper metal layers and not on met1?',
            options: [
              { id: 'a', label: 'The upper layers are thicker and so have a lower resistance per square, and wide shapes there do not get in the way of the pins of the cells.' },
              { id: 'b', label: 'Power can only flow downward through a chip.' },
              { id: 'c', label: 'The lower layers are reserved for the clock.' },
            ],
            correctId: 'a',
            explanation:
              'Resistance is what the grid fights. Thick upper metal carries current across the block with little loss, and the thin lower layers are left for rails and short signal wires near the cells.',
          },
          {
            id: 'crossing',
            prompt: 'A vertical VDD strap on met4 crosses a horizontal VSS strap on met5. What is placed at the crossing?',
            options: [
              { id: 'a', label: 'A via, as at every crossing of two straps.' },
              { id: 'b', label: 'Nothing. Vias join shapes of the same net only. A via here would short power to ground.' },
              { id: 'c', label: 'A tap cell.' },
            ],
            correctId: 'b',
            explanation:
              'Metal on two layers is insulated where it crosses. The grid is two separate meshes, one per net, interleaved on the same layers and connected only to themselves.',
          },
        ]}
      />
    </TopicShell>
  );
}
