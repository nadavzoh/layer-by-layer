import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { RoutingDesign, RoutingDesignData, RoutingGridLayer } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { Code } from '../components/course/format';
import { TileCanvas, TILE_SWATCHES, loadOpacity, type TileView } from '../components/routing/TileCanvas';
import { NetCanvas, NET_SWATCHES, type NetView } from '../components/routing/NetCanvas';
import { INK, SURFACES, TYPOGRAPHY } from '../design-system';
import {
  DETAILED_PAGE,
  GLOBAL_PAGE,
  ROUTING_TOPIC,
  byId,
  count,
  crossings,
  layerStats,
  pct,
  um,
  useRoutingDesign,
  type RoutingPageProps,
} from '../components/routing/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';
const INLINE_LINK = 'font-semibold text-ds-mint-deep underline';

function minutes(seconds: number): string {
  return seconds < 90 ? `${Math.round(seconds)} seconds` : `${(seconds / 60).toFixed(1)} minutes`;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}

function DesignPicker({ data, designId, onChange }: { data: RoutingDesignData; designId: string; onChange: (id: string) => void }) {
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

function StepControls<T extends string>({
  steps,
  index,
  onChange,
}: {
  steps: { id: T; label: string }[];
  index: number;
  onChange: (index: number) => void;
}) {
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

function Swatch({ color, opacity = 1, shape = 'bar', children }: { color: string; opacity?: number; shape?: 'bar' | 'round' | 'square'; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ds-ink-body">
      <span
        className={`shrink-0 border-[1.5px] border-ds-ink-line ${shape === 'round' ? 'h-3.5 w-3.5 rounded-full' : shape === 'square' ? 'h-3.5 w-3.5 rounded-[2px]' : 'h-3 w-5 rounded-[3px]'}`}
        style={{ backgroundColor: color, opacity }}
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
  summary: string;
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

/* -------------------------------------------------------------------------- */
/* 01  Global routing and congestion                                           */
/* -------------------------------------------------------------------------- */

/** The number of tracks most crossings of a layer have. Tiles on the edge of the die are larger and have more. */
function usualCapacity(design: RoutingDesign, layer: RoutingGridLayer): number {
  const seen = new Map<number, number>();
  for (const t of crossings(design, layer)) seen.set(t.capacity, (seen.get(t.capacity) ?? 0) + 1);
  return [...seen.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

function corridorTiles(design: RoutingDesign): number {
  const { grid, net, die } = design;
  const xs = [...grid.xs, die[2]];
  const ys = [...grid.ys, die[3]];
  let n = 0;
  for (let j = 0; j + 1 < ys.length; j++) {
    for (let i = 0; i + 1 < xs.length; i++) {
      if (net.guides.some((g) => xs[i] >= g.box[0] - 0.01 && xs[i + 1] <= g.box[2] + 0.01 && ys[j] >= g.box[1] - 0.01 && ys[j + 1] <= g.box[3] + 0.01)) n += 1;
    }
  }
  return n;
}

function guideLayers(design: RoutingDesign): string[] {
  return [...new Set(design.net.guides.map((g) => g.layer))].sort();
}

const TILE_STEPS: { id: TileView; label: string; describe: (d: RoutingDesign, layer: RoutingGridLayer) => StepText }[] = [
  {
    id: 'grid',
    label: 'Tiles',
    describe: (d, layer) => {
      const cols = d.grid.xs.length;
      const rows = d.grid.ys.length;
      const usual = usualCapacity(d, layer);
      const across = layer.direction === 'horizontal' ? 'left to right' : 'bottom to top';
      return {
        title: 'Tiles, and the tracks that cross them',
        body: (
          <>
            <p>
              The global router lays a coarse grid over the die: here {cols} by {rows} tiles, {d.grid.stepUm} um on a
              side. It does not place exact wires yet. It only counts wiring capacity.
            </p>
            <p>
              Wires run along evenly spaced lines called tracks, and each metal layer runs one preferred way. On{' '}
              <Code>{layer.name}</Code> that is {across}, with a track every {layer.pitchUm} um, so about {usual}{' '}
              tracks cross from one tile into the next.
            </p>
          </>
        ),
        meters: [
          { label: 'Tiles', value: `${cols} x ${rows}`, detail: `${d.grid.stepUm} um on a side` },
          { label: `Direction of ${layer.name}`, value: layer.direction === 'horizontal' ? 'Horizontal' : 'Vertical' },
          { label: `Tracks per tile on ${layer.name}`, value: `${usual}`, detail: `One every ${layer.pitchUm} um` },
          { label: `Wire width on ${layer.name}`, value: `${layer.widthUm} um`, detail: `At least ${layer.spacingUm} um apart` },
        ],
        summary: `The die of ${d.designName} divided into ${cols} by ${rows} tiles of ${d.grid.stepUm} micrometres. About ${usual} tracks of ${layer.name} cross from each tile into the next.`,
      };
    },
  },
  {
    id: 'net',
    label: 'A corridor',
    describe: (d) => {
      const tiles = corridorTiles(d);
      return {
        title: 'Every net gets a corridor',
        body: (
          <>
            <p>
              For each net, the global router picks a chain of tiles that links its pins and chooses which metal layers
              the net may use in each tile. No metal is drawn yet.
            </p>
            <p>
              The highlighted tiles are the corridor for one signal net joining {d.net.pins.length} pins (shown as
              dots). The next page follows this same net down to exact wires and vias.
            </p>
          </>
        ),
        meters: [
          { label: 'Nets planned', value: count(d.global.nets) },
          { label: 'Tiles in this corridor', value: `${tiles}`, detail: `For ${d.net.pins.length} pins` },
          { label: 'Layers in this corridor', value: guideLayers(d).join(', ') },
          { label: 'Most pins on one net', value: `${d.global.maxDegree}` },
        ],
        summary: `The corridor the global router chose for net ${d.net.name} of ${d.designName}: ${tiles} tiles joining ${d.net.pins.length} pins.`,
      };
    },
  },
  {
    id: 'load',
    label: 'How full',
    describe: (d, layer) => {
      const stats = layerStats(d, layer);
      const report = d.global.congestion.find((c) => c.layer === layer.name) ?? d.global.congestion[0];
      return {
        title: 'Counting what is taken',
        body: (
          <>
            <p>
              Once every net has a corridor, the router totals how many tracks are claimed at each tile border. Darker
              means fuller. On <Code>{layer.name}</Code>, {pct(stats.takenPct)} of the tracks are claimed, and the
              fullest crossing sits at {pct(stats.fullestPct)}.
              {stats.full > 0 && ` ${plural(stats.full, 'crossing has', 'crossings have')} no room left and ${stats.full === 1 ? 'is' : 'are'} marked in amber.`}
            </p>
            <p>
              {report.demand === 0 ? (
                <>
                  No signal net climbs to <Code>{layer.name}</Code> on this small block: what is taken here belongs to
                  power straps and a headroom reserve kept free for detailed routing.
                </>
              ) : (
                <>
                  Power rails, straps, and a headroom reserve already claim part of each layer, and signal nets ask for{' '}
                  {pct(report.usagePct, 1)} of the free tracks on <Code>{layer.name}</Code>.
                </>
              )}{' '}
              Any crossing asked for more tracks than it holds is overflow. This plan finished with{' '}
              {d.global.total.overflow === 0 ? 'zero overflow' : `${count(d.global.total.overflow)} overflow`}.
            </p>
          </>
        ),
        meters: [
          { label: `Tracks taken on ${layer.name}`, value: pct(stats.takenPct), detail: 'Power, reserve, and signals' },
          { label: 'Fullest crossing', value: pct(stats.fullestPct) },
          { label: 'Full crossings', value: count(stats.full), detail: `Of ${count(stats.tiles)}` },
          { label: 'Overflow, all layers', value: count(d.global.total.overflow), highlight: d.global.total.overflow === 0 },
        ],
        summary: `How full each tile crossing of ${d.designName} is on ${layer.name} after global routing: ${stats.takenPct.toFixed(0)} percent of the tracks are taken, ${stats.full} crossings are full and none is over capacity.`,
      };
    },
  },
];

function TileLab({ data }: { data: RoutingDesignData }) {
  const [designId, setDesignId] = useState('gcd');
  const [layerName, setLayerName] = useState('met1');
  const [index, setIndex] = useState(0);
  const design = byId(data, designId);
  const layer = design.grid.layers.find((l) => l.name === layerName) ?? design.grid.layers[0];
  const step = TILE_STEPS[index];
  const text = step.describe(design, layer);

  return (
    <LabFrame
      title="The die as the global router sees it"
      subtitle={`${design.designName}: ${design.name}`}
      provenance="Flow Output"
      provenanceDetail="Tile capacities, track usage, and net corridors are read from real SKY130 global routing output for each example design."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <StepControls steps={TILE_STEPS} index={index} onChange={setIndex} />
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="mb-3 flex flex-wrap items-center gap-3 px-2">
            <span id="tile-layer-label" className="text-[13px] font-semibold text-ds-ink">
              Metal layer
            </span>
            <div className="ds-segmented" role="radiogroup" aria-labelledby="tile-layer-label">
              {design.grid.layers.map((l) => (
                <button
                  key={l.name}
                  type="button"
                  role="radio"
                  aria-checked={l.name === layer.name}
                  disabled={step.id === 'net'}
                  className={`ds-segmented-item ${l.name === layer.name ? 'is-active' : ''} disabled:opacity-50`}
                  onClick={() => setLayerName(l.name)}
                >
                  {l.name}
                </button>
              ))}
            </div>
            {step.id === 'net' && <span className="text-[13px] text-ds-muted">A corridor spans several layers at once.</span>}
          </div>
          <div className="flex justify-center overflow-x-auto">
            <TileCanvas design={design} layerName={layer.name} view={step.id} summary={text.summary} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            {step.id === 'load' ? (
              <>
                <Swatch color={TILE_SWATCHES.taken} opacity={loadOpacity(0.25)}>
                  A quarter taken
                </Swatch>
                <Swatch color={TILE_SWATCHES.taken} opacity={loadOpacity(0.75)}>
                  Three quarters
                </Swatch>
                <Swatch color={TILE_SWATCHES.full}>No room left</Swatch>
                <span className="text-[13px] text-ds-muted">
                  The last tile along the layer's direction has no next tile to cross into, so it stays empty.
                </span>
              </>
            ) : step.id === 'net' ? (
              <>
                <Swatch color={TILE_SWATCHES.corridor}>A tile of the corridor</Swatch>
                <Swatch color={INK.primary} shape="round">
                  A pin of the net
                </Swatch>
              </>
            ) : (
              <>
                <Swatch color={TILE_SWATCHES.cell} opacity={0.5}>
                  A placed cell
                </Swatch>
                <span className="text-[13px] text-ds-muted">The grid ignores individual cells and spans the whole die.</span>
              </>
            )}
          </div>
        </div>
        <StepPanel index={index} total={TILE_STEPS.length} text={text} />
      </div>
    </LabFrame>
  );
}

function GlobalFindings() {
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Why plan before drawing</SectionHeading>
        <p className={PROSE}>
          Drawing every wire legally is the slowest stage of physical implementation, taking hours on large blocks.
          Global routing plans tile-level corridors in a small fraction of that time and answers two urgent questions
          before exact metal is attempted: whether enough tracks exist to wire the block, and roughly how long and
          resistive each net will be so timing can be repaired while changes are still cheap.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Lower layers, upper layers, and congestion</SectionHeading>
        <p className={PROSE}>
          Every standard-cell pin sits at the bottom of the metal stack, and climbing a layer costs a via and blocks
          tracks on the way up. Short local connections therefore stay on the fine, densely pitched lower layers,
          while long cross-block nets and power straps climb to thicker upper layers whose wider wires carry less
          resistance (measured in{' '}
          <Link to="/learn/extraction/wire-delay" className={INLINE_LINK}>
            Parasitic Extraction
          </Link>
          ).
        </p>
        <p className={PROSE}>
          When nets ask for more tracks than a tile crossing has, that area is congested and shows overflow. The
          global router first tries detours around full tiles at the price of longer wires. When detours are not
          enough, routing itself cannot invent tracks: the fix moves upstream to lower{' '}
          <Link to="/learn/placement/spreading" className={INLINE_LINK}>
            placement
          </Link>{' '}
          density, widen routing channels, or adjust the floorplan. That is why a congestion map is one of the first
          views an engineer inspects on any hard block.
        </p>
        <p className="mt-8">
          <Link to={DETAILED_PAGE.path} className={NEXT_LINK}>
            Next: from a corridor to real wires
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function RoutingGlobalPage({ completedChapters, onChapterCompleted }: RoutingPageProps) {
  const { data, error } = useRoutingDesign();
  return (
    <TopicShell
      topic={ROUTING_TOPIC}
      page={GLOBAL_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          After placement and clock tree synthesis, every cell has its spot, and every net is still only a list of pins
          to join. Routing turns those connections into metal in two passes: first a fast tile-level plan that checks
          whether room exists, then exact metal tracks and vias.
        </p>
      }
    >
      {data ? (
        <>
          <TileLab data={data} />
          <GlobalFindings />
        </>
      ) : (
        <LoadingNote error={error} what="routing data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(ROUTING_TOPIC.id, GLOBAL_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'corridor',
            prompt: 'Global routing has given a net its corridor of tiles. What is still undecided?',
            options: [
              { id: 'a', label: 'Which pins the net connects.' },
              { id: 'b', label: 'The exact track of every wire and the position of every via.' },
              { id: 'c', label: 'Where the cells of the net are placed.' },
            ],
            correctId: 'b',
            explanation:
              'The pins come from the netlist and the cell positions from placement. Global routing fixes the rough path and layers; exact wires and vias belong to detailed routing.',
          },
          {
            id: 'overflow',
            prompt: 'After global routing, one corner of a block shows overflow that detours could not remove. What is the direct remedy?',
            options: [
              { id: 'a', label: 'Run detailed routing. It will find room that the global router missed.' },
              { id: 'b', label: 'Give that area more room: spread its cells, lower the density, or change the floorplan.' },
              { id: 'c', label: 'Relax the clock period.' },
            ],
            correctId: 'b',
            explanation:
              'Overflow means more wires are asked for than tracks exist. The detailed router works inside the same tracks, so demand has to be spread out upstream.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  Detailed routing and vias                                               */
/* -------------------------------------------------------------------------- */

const NET_STEPS: { id: NetView; label: string; describe: (d: RoutingDesign) => StepText }[] = [
  {
    id: 'corridor',
    label: 'The corridor',
    describe: (d) => {
      const driver = d.net.pins.find((p) => p.driver) ?? d.net.pins[0];
      const tiles = corridorTiles(d);
      return {
        title: 'What the global router handed over',
        body: (
          <>
            <p>
              This net carries the output of one <Code>{driver.cell}</Code> gate to {d.net.pins.length - 1} inputs.
              Its corridor covers {tiles} tiles, and each tile names the layers the net may use there.
            </p>
            <p>
              The grey rectangles are the cell pins sitting on the local wiring layer inside each cell. Detailed
              routing has to reach every pin without touching neighboring nets.
            </p>
          </>
        ),
        meters: [
          { label: 'Pins to join', value: `${d.net.pins.length}`, detail: `One ${driver.cell} drives the rest` },
          { label: 'Tiles in the corridor', value: `${tiles}` },
          { label: 'Layers allowed', value: guideLayers(d).join(', ') },
          { label: 'View width', value: um(d.net.box[2] - d.net.box[0]), detail: `Of a die ${um(d.die[2] - d.die[0])} wide` },
        ],
        summary: `The corridor of net ${d.net.name} of ${d.designName}: ${tiles} tiles around ${d.net.pins.length} pins, each tile labelled with the layers the net may use.`,
      };
    },
  },
  {
    id: 'wires',
    label: 'Wires',
    describe: (d) => {
      const m1 = d.net.lengthByLayer.met1 ?? 0;
      const m2 = d.net.lengthByLayer.met2 ?? 0;
      const met1 = d.grid.layers[0];
      return {
        title: 'Wires, each on a track',
        body: (
          <>
            <p>
              Inside the corridor, the detailed router snaps wires onto tracks: horizontal segments on{' '}
              <Code>met1</Code> and vertical segments on <Code>met2</Code>, stepping onto neighboring tracks where
              needed to clear pins and other nets.
            </p>
            <p>
              Where a <Code>met1</Code> wire and a <Code>met2</Code> wire cross in this view, they do not touch.
              Insulator sits between metal layers, so the net is still disconnected until vias drop in.
            </p>
          </>
        ),
        meters: [
          { label: 'Wire in this net', value: um(d.net.lengthUm, 2) },
          { label: 'Wire segments', value: `${d.net.wires.length}` },
          { label: 'On met1, horizontal', value: um(m1, 2) },
          { label: 'On met2, vertical', value: um(m2, 2), detail: `Both ${met1.widthUm} um wide` },
        ],
        summary: `The wires of net ${d.net.name}: ${m1.toFixed(2)} micrometres on met1 and ${m2.toFixed(2)} micrometres on met2, lying on the tracks of those layers inside the corridor.`,
      };
    },
  },
  {
    id: 'vias',
    label: 'Vias',
    describe: (d) => {
      const contacts = d.net.vias.filter((v) => v.from === 'li1').length;
      const changes = d.net.vias.length - contacts;
      return {
        title: 'Vias join the layers',
        body: (
          <>
            <p>
              A via is a vertical plug of metal through the insulator between two adjacent layers. Circles lift each
              pin up to <Code>met1</Code>, and crossed squares connect <Code>met1</Code> to <Code>met2</Code>{' '}
              wherever the net turns from horizontal to vertical.
            </p>
            <p>
              Vias add electrical resistance and manufacturing risk, so routers minimize unnecessary layer changes.
              This single net uses {d.net.vias.length} vias; the whole block uses {count(d.detailed.vias)}.
            </p>
          </>
        ),
        meters: [
          { label: 'Pin to met1', value: `${contacts}`, detail: 'One for each pin' },
          { label: 'met1 to met2', value: `${changes}`, detail: 'Layer changes' },
          { label: 'Vias in this net', value: `${d.net.vias.length}` },
          { label: 'Vias in the block', value: count(d.detailed.vias) },
        ],
        summary: `Net ${d.net.name} with its ${d.net.vias.length} vias: ${contacts} from a pin up to met1 and ${changes} between met1 and met2.`,
      };
    },
  },
];

function NetLab({ data }: { data: RoutingDesignData }) {
  const [designId, setDesignId] = useState('gcd');
  const [index, setIndex] = useState(0);
  const design = byId(data, designId);
  const step = NET_STEPS[index];
  const text = step.describe(design);

  return (
    <LabFrame
      title="One net, from corridor to metal"
      subtitle={`${design.designName}: one routed signal net`}
      provenance="Flow Output"
      provenanceDetail="The corridor comes from global routing and the exact wires, vias, cell outlines, and tracks come from real SKY130 detailed routing output."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <StepControls steps={NET_STEPS} index={index} onChange={setIndex} />
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="flex justify-center overflow-x-auto">
            <NetCanvas design={design} view={step.id} summary={text.summary} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            <Swatch color={NET_SWATCHES.pin}>A pin, on li1</Swatch>
            {step.id === 'corridor' ? (
              <Swatch color={NET_SWATCHES.corridor}>A tile of the corridor</Swatch>
            ) : (
              <>
                <Swatch color={NET_SWATCHES.met1}>met1</Swatch>
                <Swatch color={NET_SWATCHES.met2}>met2</Swatch>
              </>
            )}
            {step.id === 'vias' && (
              <>
                <Swatch color={SURFACES.sheet} shape="round">
                  Pin to met1
                </Swatch>
                <Swatch color={SURFACES.sheet} shape="square">
                  met1 to met2
                </Swatch>
              </>
            )}
            <span className="text-[13px] text-ds-muted">Dashed lines are tile borders. Pale outlines are cells.</span>
          </div>
        </div>
        <StepPanel index={index} total={NET_STEPS.length} text={text} />
      </div>
    </LabFrame>
  );
}

const CHART_TEXT = { fontFamily: TYPOGRAPHY.mono, fontSize: 12, fill: INK.muted } as const;

/** Violations left after each round of detailed routing. */
function RoundsChart({ design }: { design: RoutingDesign }) {
  const W = 760;
  const H = 250;
  const L = 24;
  const R = 24;
  const T = 34;
  const B = 56;
  const GAP = 44;
  const rounds = design.detailed.runs.flatMap((run, r) => run.iterations.map((it, i) => ({ ...it, run: r, round: i + 1 })));
  const most = Math.max(...rounds.map((r) => r.violations), 1);
  const slot = Math.min(84, (W - L - R - GAP * (design.detailed.runs.length - 1)) / rounds.length);
  const bar = Math.min(48, slot * 0.62);
  const x = (n: number) => L + n * slot + rounds[n].run * GAP + slot / 2;
  const y = (v: number) => T + (1 - v / most) * (H - T - B);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full min-w-[620px]"
      role="img"
      aria-label={`Violations left after each round of detailed routing of ${design.designName}: ${rounds.map((r) => r.violations).join(', ')}.`}
    >
      <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke={INK.separator} strokeWidth={1.5} />
      {rounds.map((r, n) => (
        <g key={n}>
          <rect x={x(n) - bar / 2} y={y(r.violations)} width={bar} height={y(0) - y(r.violations)} fill={INK.separator} />
          <text x={x(n)} y={y(r.violations) - 8} textAnchor="middle" {...CHART_TEXT} fontWeight={700} fill={INK.primary}>
            {count(r.violations)}
          </text>
          <text x={x(n)} y={y(0) + 18} textAnchor="middle" {...CHART_TEXT}>
            {r.round}
          </text>
        </g>
      ))}
      {design.detailed.runs.map((run, r) => {
        const first = rounds.findIndex((it) => it.run === r);
        const last = first + run.iterations.length - 1;
        return (
          <text key={r} x={(x(first) + x(last)) / 2} y={H - 8} textAnchor="middle" {...CHART_TEXT} fontWeight={700}>
            {design.detailed.runs.length === 1 ? 'round' : r === 0 ? 'round, first pass' : 'round, after antenna repair'}
          </text>
        );
      })}
    </svg>
  );
}

function RoundsPanel({ data }: { data: RoutingDesignData }) {
  const [designId, setDesignId] = useState('riscv32i');
  const design = byId(data, designId);
  const first = design.detailed.runs[0].iterations[0];
  const rounds = design.detailed.runs.reduce((s, run) => s + run.iterations.length, 0);
  return (
    <div className="ds-sheet mt-6 max-w-5xl">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3">
        <h3 className="text-[14px] font-semibold text-ds-ink">Violations left after each round of rip-up and reroute</h3>
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>
      <div className="overflow-x-auto px-4 pt-3">
        <RoundsChart design={design} />
      </div>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 border-t-[1.5px] border-ds-line px-5 py-4 text-[14px] sm:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold text-ds-muted">After round 1</dt>
          <dd className="mt-1 font-ds-mono text-[13px] font-bold text-ds-ink">
            {first.kinds.length > 0 ? `${count(first.violations)} violations` : 'Clean'}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-ds-muted">Rounds until clean</dt>
          <dd className="mt-1 font-ds-mono text-[13px] font-bold text-ds-ink">{rounds}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-ds-muted">First pass runtime</dt>
          <dd className="mt-1 font-ds-mono text-[13px] font-bold text-ds-ink">{minutes(design.detailed.seconds)}</dd>
        </div>
      </dl>
    </div>
  );
}

function DetailedFindings({ data }: { data: RoutingDesignData }) {
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Rip-up and reroute</SectionHeading>
        <p className={PROSE}>
          No router gets thousands of nets legal on the first pass. It routes every net inside its corridor, checks
          the metal against the spacing and width rules it knows, and counts what broke: shorts (two nets touching)
          and spacing violations (shapes closer than the process can print). It then rips up the offending nets and
          routes them again, widening its search each round until the count hits zero.
        </p>
        <RoundsPanel data={data} />
        <p className={`${PROSE} !mt-5`}>
          Zero violations here means the router is satisfied with its own abstract rule set. Full foundry signoff in{' '}
          <Link to="/learn/physical-verification/drc" className={INLINE_LINK}>
            Physical Verification
          </Link>{' '}
          still checks the complete foundry rule deck on every polygon afterward.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Antennas and real-wire timing</SectionHeading>
        <p className={PROSE}>
          Along the way, routers watch for long exposed wires attached to transistor gates that could collect plasma
          charge during fabrication (the{' '}
          <Link to="/learn/physical-verification/antenna" className={INLINE_LINK}>
            antenna effect
          </Link>
          ), fixing them with short hops to a higher layer (jumpers) or small protection diodes. Once detailed
          routing finishes, real metal replaces all earlier wire estimates: the layout moves to{' '}
          <Link to="/learn/extraction/rc-network" className={INLINE_LINK}>
            Parasitic Extraction
          </Link>{' '}
          and signoff timing.
        </p>
      </section>

      <IndustryStandards
        intro="Routing updates the physical layout snapshot shared across implementation and signoff, while keeping its internal planning files tool-specific."
        standards={[
          {
            name: 'DEF',
            format: '.def',
            role: 'Interchange snapshot',
            contains: (
              <p>
                An ASCII description of the finished block layout: die outline, track grids, placed cells, power
                straps, and every net's routed wire segments and via locations. Used whenever a routed layout crosses
                between tools or teams.
              </p>
            ),
            writtenBy: 'Place and route',
            readBy: 'Parasitic extraction, physical verification, stream-out, layout viewers',
          },
          {
            name: 'OpenAccess / Binary DB',
            format: 'Binary database',
            role: 'In-flow working store',
            contains: (
              <p>
                Inside a commercial implementation flow, placement, clock tree synthesis, routing, and post-route
                optimization share a fast binary database (OpenAccess or a vendor-native database) holding the same
                netlist, placements, and routes without exporting text files at every step.
              </p>
            ),
            writtenBy: 'Each physical implementation stage',
            readBy: 'Subsequent physical implementation and optimization stages',
          },
        ]}
        notStandardized="Global routing guides, router progress logs, and detailed violation summaries have no universal file format. Every router prints its own syntax, though engineers check the same two gates everywhere: zero global overflow and zero detailed routing violations."
      />

      <DependsOnThis
        intro="The routed layout is what every signoff check measures. Once routing finishes, changing even one wire changes the circuit being signed off."
        items={[
          {
            consumer: 'Parasitic extraction',
            reads: 'Every wire segment and via: its layer, length, width, and nearby neighbor wires.',
            rerun: 'Any rerouted net changes its own resistance and capacitance plus its neighbors, so extraction reruns.',
          },
          {
            consumer: 'Timing & signal integrity',
            reads: 'Extracted wire parasitics and coupling capacitance from the real routed metal.',
            rerun: 'Timing closed on estimates must be confirmed on real wires, and crosstalk exists only once neighbors are routed.',
          },
          {
            consumer: 'Power & reliability',
            reads: 'Final wire widths and via counts carrying signal and power currents.',
            rerun: 'Electromigration and voltage-drop limits are checked on final metal geometry.',
          },
          {
            consumer: 'Physical verification',
            reads: 'All drawn shapes checked against the complete foundry rule deck and compared to the netlist.',
            rerun: 'Every layout edit reruns full DRC and LVS checks; router-clean is necessary, not final.',
          },
          {
            consumer: 'Late fixes (ECO)',
            reads: 'Existing routes so a small netlist patch disturbs as few wires as possible.',
            rerun: 'Only affected nets are ripped up and rerouted, followed by targeted re-extraction and signoff.',
          },
        ]}
      />

      <WordsYoullHear
        intro="The routing vocabulary you will hear whenever a block is closing physical implementation."
        terms={[
          { term: 'Global routing', said: '"global route", "GR"', meaning: 'The first pass: assigns each net a tile-and-layer corridor and checks whether enough tracks exist.' },
          { term: 'Detailed routing', said: '"detail route", "DR"', meaning: 'The second pass: places exact metal wires and vias inside corridors while obeying design rules.' },
          { term: 'GCell', said: '"gee-cell", "routing tile"', meaning: 'One coarse tile in the global routing grid laid over the die.' },
          { term: 'Track and pitch', said: '"metal pitch"', meaning: 'Tracks are evenly spaced grid lines for wires; pitch is the center-to-center distance between adjacent tracks.' },
          { term: 'Preferred direction', meaning: 'The default wiring orientation of a metal layer, alternating horizontal and vertical layer by layer.' },
          { term: 'Via', said: '"cut", "via stack"', meaning: 'A vertical metal plug connecting two adjacent layers. Climbing several layers takes a stack of vias.' },
          { term: 'Congestion and overflow', said: '"congested", "hot spot"', meaning: 'Congestion is high track demand in an area; overflow means demand exceeds available tracks.' },
          { term: 'Rip-up and reroute', meaning: 'Removing wires that cause rule violations and routing them again, round after round, until clean.' },
          { term: 'Short and open', meaning: 'A short is two different nets touching; an open is one net left broken in pieces.' },
          { term: 'Routing clean', said: '"DR clean", "it routed"', meaning: 'Detailed routing finished with zero violations under the router rule set.' },
        ]}
      />
    </>
  );
}

export function RoutingDetailedPage({ completedChapters, onChapterCompleted }: RoutingPageProps) {
  const { data, error } = useRoutingDesign();
  return (
    <TopicShell
      topic={ROUTING_TOPIC}
      page={DETAILED_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Detailed routing turns every corridor into exact metal wires on tracks and vias between layers, resolving
          shorts and spacing violations across every net at once.
        </p>
      }
    >
      {data ? (
        <>
          <NetLab data={data} />
          <DetailedFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="routing data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(ROUTING_TOPIC.id, DETAILED_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'crossing',
            prompt: (
              <>
                A <Code>met1</Code> wire and a <Code>met2</Code> wire of the same net cross in the layout, and there
                is no via at the crossing. Are they connected there?
              </>
            ),
            options: [
              { id: 'a', label: 'Yes. Wires of the same net always connect where they meet.' },
              { id: 'b', label: 'No. The two layers are separated by insulator and connect only through a via.' },
              { id: 'c', label: 'Only if both wires are wide enough.' },
            ],
            correctId: 'b',
            explanation:
              'Metal layers are stacked with insulator between them. That lets horizontal and vertical wires cross freely, and means every layer change requires a via.',
          },
          {
            id: 'rounds',
            prompt: 'Detailed routing shows 92 violations after round 1 and 0 after round 4. What happened in between?',
            options: [
              { id: 'a', label: 'The rules were relaxed until the layout passed.' },
              { id: 'b', label: 'The nets involved in violations were ripped up and routed again, round after round.' },
              { id: 'c', label: 'The cells were placed again from scratch.' },
            ],
            correctId: 'b',
            explanation:
              'The rules stay fixed and placed cells stay put. Only the conflicting wires are ripped up and tried again until zero violations remain.',
          },
        ]}
      />
    </TopicShell>
  );
}
