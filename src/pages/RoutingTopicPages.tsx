import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { RoutingDesign, RoutingDesignData, RoutingGridLayer } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { TileCanvas, TILE_SWATCHES, loadOpacity, type TileView } from '../components/routing/TileCanvas';
import { NetCanvas, NET_SWATCHES, type NetView } from '../components/routing/NetCanvas';
import { INK, SURFACES, TYPOGRAPHY } from '../design-system';
import {
  DETAILED_PAGE,
  FILES_PAGE,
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
const NUM = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
const HEAD_ROW = 'border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted';
const CAPTION = 'border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink';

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
              The global router lays a grid over the die: here {cols} by {rows} tiles, {d.grid.stepUm} um on a side.
              It does not care where exactly a wire will sit inside a tile. It only counts.
            </p>
            <p>
              What it counts are tracks. On a metal layer, wires run along evenly spaced lines, and each layer runs
              one way. On {layer.name} that is {across}, with a track every {layer.pitchUm} um, so about {usual} of
              them cross from one tile into the next.
              {d.grid.stepUm * (600 / (d.die[2] - d.die[0])) >= 40
                ? ' The number in each tile is that count. Tiles on the edge of the die are larger and have more.'
                : ' At this size the counts are not drawn.'}
            </p>
          </>
        ),
        meters: [
          { label: 'Tiles', value: `${cols} x ${rows}`, detail: `${d.grid.stepUm} um on a side` },
          { label: `Direction of ${layer.name}`, value: layer.direction === 'horizontal' ? 'Horizontal' : 'Vertical' },
          { label: `Tracks per tile on ${layer.name}`, value: `${usual}`, detail: `One every ${layer.pitchUm} um` },
          { label: `Wire width on ${layer.name}`, value: `${layer.widthUm} um`, detail: `At least ${layer.spacingUm} um from its neighbour` },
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
              For each net the router chooses a chain of tiles that joins its pins, and the layers to use in each
              tile. No wire is drawn yet. The marked tiles are the corridor of net {d.net.name}, which joins{' '}
              {d.net.pins.length} pins, shown as dots. The next page follows this net until it is metal.
            </p>
            <p>
              The same was done for all {count(d.global.nets)} nets of the block. The one with the most pins has{' '}
              {d.global.maxDegree}, and {d.global.clockNets} of them belong to the clock tree.
            </p>
          </>
        ),
        meters: [
          { label: 'Nets given a corridor', value: count(d.global.nets) },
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
              With every corridor chosen, the router knows how many tracks are spoken for at each crossing from one
              tile to the next. Darker is fuller. On {layer.name}, {pct(stats.takenPct)} of the tracks are taken,
              and the fullest crossing is at {pct(stats.fullestPct)}.
              {stats.full > 0 && ` ${plural(stats.full, 'crossing has', 'crossings have')} no room left and ${stats.full === 1 ? 'is' : 'are'} marked in amber.`}
            </p>
            <p>
              {report.demand === 0
                ? `No signal net uses ${layer.name} in this run. What is taken here was taken before routing began: the power straps of the Floorplan topic, and a reserve of a fifth of every layer that this flow tells the router to keep free.`
                : `Not all of that is signal wires. Power rails and straps were there first, and this flow tells the router to keep a fifth of every layer free as a reserve. By the router's own report, the nets ask for ${pct(report.usagePct, 1)} of what was left on ${layer.name}.`}{' '}
              A crossing asked for more tracks than it has is called overflow. This run ended with{' '}
              {d.global.total.overflow === 0 ? 'none' : count(d.global.total.overflow)}.
            </p>
          </>
        ),
        meters: [
          { label: `Tracks taken on ${layer.name}`, value: pct(stats.takenPct), detail: 'Power, the reserve and signal nets' },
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
      provenanceDetail="The tiles, the tracks that cross them, how many are taken, and the corridor of the net are read from the database this course's run of the flow wrote after global routing. The share that signal nets ask for and the overflow are from the global router's final report in the flow's log."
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
                <span className="text-[13px] text-ds-muted">The grid ignores the cells. It is laid over the whole die.</span>
              </>
            )}
          </div>
        </div>
        <StepPanel index={index} total={TILE_STEPS.length} text={text} />
      </div>
    </LabFrame>
  );
}

function LayerUseTable({ data }: { data: RoutingDesignData }) {
  const layers = data.designs[0].global.congestion.map((c) => c.layer);
  const direction = (name: string) => data.designs[0].grid.layers.find((l) => l.name === name);
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-left">
        <caption className={CAPTION}>
          Share of each layer's free tracks that the signal nets ask for, from the global router's final report in each log
        </caption>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" className="px-5 py-2.5 font-bold">Layer</th>
            <th scope="col" className="px-4 py-2.5 font-bold">Runs</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Track every</th>
            {data.designs.map((d) => (
              <th key={d.id} scope="col" className="px-5 py-2.5 font-bold">
                {d.designName}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {layers.map((name) => (
            <tr key={name}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{name}</th>
              <td className="px-4 py-3 text-[14px] text-ds-ink-body">{direction(name)?.direction === 'horizontal' ? 'Across' : 'Up and down'}</td>
              <td className={NUM}>{um(direction(name)?.pitchUm ?? 0, 2)}</td>
              {data.designs.map((d) => {
                const row = d.global.congestion.find((c) => c.layer === name);
                const share = row?.usagePct ?? 0;
                return (
                  <td key={d.id} className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="block h-2.5 rounded-full bg-ds-mint-deep" style={{ width: `${Math.max(share > 0 ? 2 : 0, share * 1.6)}px` }} aria-hidden />
                      <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{pct(share, 1)}</span>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GlobalFindings({ data }: { data: RoutingDesignData }) {
  const gcd = byId(data, 'gcd');
  const core = byId(data, 'riscv32i');
  const met1 = core.grid.layers[0];
  const met5 = core.grid.layers[core.grid.layers.length - 1];
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Why plan before drawing</SectionHeading>
        <p className={PROSE}>
          Exact routing is slow. For the processor core of this course the whole flow ran for {minutes(core.runtime.totalS)},
          and {minutes(core.runtime.detailedS)} of that was the detailed routing of the next page. The plan in tiles took{' '}
          {minutes(core.runtime.globalS)}, repairs included, and it already answers the two questions that matter at
          this point: is there room for every net, and how long will the wires be.
        </p>
        <p className={PROSE}>
          The second answer feeds timing. Until now, wire delay was estimated from the placement alone. With a
          corridor, every net has a length and a set of layers, and the flow repairs timing once more on those
          better numbers. In gcd that added {plural(gcd.global.repair.buffers, 'buffer')}, and fitting the changed
          cells back into the rows took {count(gcd.global.repair.moves)} moves. The router then updated only the
          corridors of the nets that were touched.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Where the wires go</SectionHeading>
        <LayerUseTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          The two lowest routing layers carry nearly everything. Every pin sits at the bottom of the stack, and
          each layer up costs a via and the room around it, so a short net has no reason to climb. The top layer
          is not used by signals at all in these runs: {met5.name} has a track only every {met5.pitchUm} um, against{' '}
          {met1.pitchUm} um on {met1.name}, and it shares them with the power straps.
        </p>
        <p className={PROSE}>
          On a large chip the upper layers fill up as well. Their wires are thick and have little resistance,
          which is what a long net needs. The{' '}
          <Link to="/learn/extraction/wire-delay" className={INLINE_LINK}>
            Parasitic Extraction
          </Link>{' '}
          topic measures that difference layer by layer.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>When there is no room</SectionHeading>
        <p className={PROSE}>
          An area where nets want more tracks than exist is congested. The router's first answer is a detour: it
          sends some nets around the full tiles, at the price of longer wires. The processor core needed{' '}
          {core.global.extraIterations} extra rounds of this before its report showed no overflow. The two small
          designs needed none.
        </p>
        <p className={PROSE}>
          When detours are not enough, routing cannot fix the problem, because its cause is earlier: cells packed
          too tightly, or too many pins in one corner. The remedies are a lower{' '}
          <Link to="/learn/placement/spreading" className={INLINE_LINK}>
            placement
          </Link>{' '}
          density, more area, or a different floorplan. This is why congestion is looked at as early as possible,
          and why a congestion map is one of the first things an engineer opens when a block will not route.
        </p>
        <p className={PROSE}>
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
          After the clock tree, every cell has its place, and every net is still only a list of pins that must be
          joined. Routing turns the nets into metal, and it does so in two passes. This page is the first: a rough
          plan that decides which part of the die and which layers each net will use, and finds out early whether
          there is room for all of them.
        </p>
      }
    >
      {data ? (
        <>
          <TileLab data={data} />
          <GlobalFindings data={data} />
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
              'The pins come from the netlist and the cell positions from placement. Global routing fixes the rough path and the layers. The exact metal is the work of detailed routing.',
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
              'Overflow means more wires are asked for than tracks exist. The detailed router works inside the same tracks, so it cannot create room. The demand has to be spread out upstream.',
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
              Net {d.net.name} carries the output of a {driver.cell} cell to {d.net.pins.length - 1} inputs. Its
              corridor is {tiles} tiles, and each tile names the layers the net may use there.
            </p>
            <p>
              The grey shapes are the pins. Pins of standard cells are small pieces of li1, the lowest wiring layer,
              inside the cell. That is why li1 is listed in every tile that holds a pin and nowhere else: the router
              does not route on li1, it only climbs out of it.
            </p>
          </>
        ),
        meters: [
          { label: 'Pins to join', value: `${d.net.pins.length}`, detail: `One ${driver.cell} drives the rest` },
          { label: 'Tiles in the corridor', value: `${tiles}` },
          { label: 'Layers allowed', value: guideLayers(d).join(', ') },
          { label: 'View', value: um(d.net.box[2] - d.net.box[0]), detail: `Of a die ${um(d.die[2] - d.die[0])} wide` },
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
              Inside the corridor the detailed router picks tracks. The faint lines are the tracks of met1, running
              across, and of met2, running up and down. Each wire of the net lies on one of them: {um(m1, 2)} of met1
              and {um(m2, 2)} of met2. A few short pieces of met1 step sideways from one track to the next.
            </p>
            <p>
              Where a met1 wire and a met2 wire cross in this drawing, they do not touch. They are on different
              layers with insulator between them. As drawn, the net is not yet connected.
            </p>
          </>
        ),
        meters: [
          { label: 'Wire in this net', value: um(d.net.lengthUm, 2) },
          { label: 'Pieces of wire', value: `${d.net.wires.length}` },
          { label: 'On met1, across', value: um(m1, 2) },
          { label: 'On met2, up and down', value: um(m2, 2), detail: `Both ${met1.widthUm} um wide` },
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
              A via is a small plug of metal through the insulator between two layers. The circles lift each pin
              from li1 up to met1. The crossed squares join met1 to met2. Follow the signal from the driver: up out
              of its pin, along met1, up to met2 to travel the other way, and down again to reach each input.
            </p>
            <p>
              Vias are not free. Each one adds resistance, and each is one more small shape that must come out
              right in manufacturing, so routers count them and try to use few. This net needs {d.net.vias.length}.
              The whole block has {count(d.detailed.vias)}.
            </p>
          </>
        ),
        meters: [
          { label: 'Pin to met1', value: `${contacts}`, detail: 'One for each pin' },
          { label: 'met1 to met2', value: `${changes}`, detail: 'Each a change of direction' },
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
      subtitle={`${design.designName}: net ${design.net.name}`}
      provenance="Flow Output"
      provenanceDetail="The corridor is read from the database this course's run of the flow wrote after global routing. The wires and vias are the ones listed for this net in the DEF the flow wrote after detailed routing, and the pins and cell outlines are from the routed database. The tracks are those declared in that DEF."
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

/** Violations left after each round of detailed routing, as the log counts them. */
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
            {design.detailed.runs.length === 1 ? 'round' : r === 0 ? 'round, first run' : 'round, after antenna repair'}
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
        <h3 className="text-[14px] font-semibold text-ds-ink">Violations left after each round, from the detailed routing log</h3>
        <DesignPicker data={data} designId={designId} onChange={setDesignId} />
      </div>
      <div className="overflow-x-auto px-4 pt-3">
        <RoundsChart design={design} />
      </div>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-3 border-t-[1.5px] border-ds-line px-5 py-4 text-[14px] sm:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold text-ds-muted">After the first round</dt>
          <dd className="mt-1 font-ds-mono text-[13px] font-bold text-ds-ink">
            {first.kinds.length > 0 ? [...first.kinds].sort((a, b) => b.count - a.count).map((k) => `${k.kind} ${count(k.count)}`).join(', ') : 'Nothing'}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-ds-muted">Rounds until clean</dt>
          <dd className="mt-1 font-ds-mono text-[13px] font-bold text-ds-ink">{rounds}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold text-ds-muted">Time for the first run</dt>
          <dd className="mt-1 font-ds-mono text-[13px] font-bold text-ds-ink">{minutes(design.detailed.seconds)}</dd>
        </div>
      </dl>
    </div>
  );
}

function MetalTable({ data }: { data: RoutingDesignData }) {
  const layers = data.designs[0].detailed.byLayer.map((l) => l.layer);
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-left">
        <caption className={CAPTION}>The finished routing, from the last lines of each detailed routing log. Lengths in um.</caption>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Nets</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Wire</th>
            {layers.map((l) => (
              <th key={l} scope="col" className="px-4 py-2.5 text-right font-bold">
                {l}
              </th>
            ))}
            <th scope="col" className="border-l-[1.5px] border-ds-line px-4 py-2.5 text-right font-bold">Vias</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">From a pin</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => (
            <tr key={d.id}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
              <td className={NUM}>{count(d.detailed.nets)}</td>
              <td className={`${NUM} font-bold`}>{count(d.detailed.wirelengthUm)}</td>
              {d.detailed.byLayer.map((l) => (
                <td key={l.layer} className={NUM}>
                  {count(l.um)}
                </td>
              ))}
              <td className={`${NUM} border-l-[1.5px] border-ds-line font-bold`}>{count(d.detailed.vias)}</td>
              <td className={NUM}>{count(d.detailed.viasByLayer.find((v) => v.from === 'li1')?.count ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SlackTable({ data }: { data: RoutingDesignData }) {
  const stages = data.designs[0].timing;
  const wires = ['Wires guessed from the placement', 'Wires as corridors', 'Real wires, extracted'];
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-left">
        <caption className={CAPTION}>Worst setup slack at the end of three steps, from the flow's metrics files</caption>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            {stages.map((s, i) => (
              <th key={s.id} scope="col" className="px-4 py-2.5 text-right font-bold">
                {s.label}
                <span className="mt-0.5 block font-ds-sans text-xs font-medium normal-case tracking-normal">{wires[i]}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {data.designs.map((d) => (
            <tr key={d.id}>
              <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</th>
              {d.timing.map((s) => (
                <td key={s.id} className={NUM}>{`${s.setupSlackNs >= 0 ? '+' : ''}${s.setupSlackNs.toFixed(3)} ns`}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DetailedFindings({ data }: { data: RoutingDesignData }) {
  const gcd = byId(data, 'gcd');
  const core = byId(data, 'riscv32i');
  const gcdRounds = gcd.detailed.runs[0].iterations.map((it) => it.violations);
  const coreFirst = core.detailed.runs[0].iterations[0];
  const shorts = coreFirst.kinds.find((k) => k.kind === 'Short')?.count ?? 0;
  const pinVias = gcd.detailed.viasByLayer.find((v) => v.from === 'li1')?.count ?? 0;
  const side = gcd.die[2] - gcd.die[0];
  const above = Math.round((100 * (gcd.detailed.wirelengthUm - gcd.placementEstimateUm)) / gcd.placementEstimateUm);
  const drift = Math.max(
    ...data.designs.flatMap((d) => d.timing.slice(1).map((s, i) => Math.abs(s.setupSlackNs - d.timing[i].setupSlackNs))),
  );
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Many rounds, not one pass</SectionHeading>
        <p className={PROSE}>
          The router does not get a whole block right at once. It routes every net inside its corridor, then checks
          the result against the rules of the process and counts what breaks them. Two wires of different nets that
          touch are a short. Two shapes closer together than the process can print are a spacing violation. It then
          rips up the nets involved and routes them again, with a little more freedom each round.
        </p>
        <RoundsPanel data={data} />
        <p className={`${PROSE} !mt-5`}>
          The first attempt at the processor core left {count(coreFirst.violations)} violations, {count(shorts)} of
          them shorts. gcd went {gcdRounds.join(', ')}: the count can rise between rounds, because moving one wire
          out of the way can push it into another. The run is done when the count is zero, and the report the
          router writes for what remains is an empty file.
        </p>
        <p className={PROSE}>
          Zero here is necessary, not final. The router checks the rules written for routers in the technology
          LEF. The{' '}
          <Link to="/learn/physical-verification/drc" className={INLINE_LINK}>
            Physical Verification
          </Link>{' '}
          topic runs the complete rule deck of the process on the finished layout.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What the finished routing is made of</SectionHeading>
        <MetalTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          gcd ends with {count(gcd.detailed.wirelengthUm)} um of wire, about {Math.round(gcd.detailed.wirelengthUm / side)} times
          the side of its die, and {count(gcd.detailed.vias)} vias. More than half of the vias, {count(pinVias)},
          only lift a pin from li1 to met1. The wire is {above} percent longer than the flow estimated at the end
          of placement, partly because the clock tree and the repairs added nets after that estimate was made.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Antennas, repaired on the way</SectionHeading>
        <p className={PROSE}>
          While a chip is being made, a long wire that is already joined to a transistor gate, and to nothing else
          yet, can collect charge and damage that gate. This is the antenna effect, and the{' '}
          <Link to="/learn/physical-verification/antenna" className={INLINE_LINK}>
            Physical Verification
          </Link>{' '}
          topic explains it. The routers check for it as they go.
        </p>
        <p className={PROSE}>
          In the processor core, global routing found {core.global.antenna.found} such nets. It repaired{' '}
          {core.global.antenna.jumpers} with jumpers, short hops to a higher layer that cut a long wire in two, and{' '}
          {core.global.antenna.diodes} with a diode, a small cell that gives the charge a safe way out. After
          detailed routing {core.detailed.antenna.found} more appeared. The flow added {core.detailed.antenna.diodes}{' '}
          diodes and routed the affected nets again, which is the second group of rounds in the chart above. The two
          small designs had none.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Timing, with real wires</SectionHeading>
        <p className={PROSE}>
          Each of the last steps replaced a guess about the wires with something closer to the truth: positions
          only, then corridors, then real metal, measured by{' '}
          <Link to="/learn/extraction/rc-network" className={INLINE_LINK}>
            extraction
          </Link>
          .
        </p>
        <SlackTable data={data} />
        <p className={`${PROSE} !mt-5`}>
          The slack of gcd and riscv is negative from the start: their clock constraints are tighter than this run
          achieves. What matters here is how little the numbers move, at most {Math.round(drift * 1000)} ps from one
          column to the next. That is what the estimates are for. A large jump at this point would mean that every
          repair so far had been aimed at the wrong paths.
        </p>
        <p className={PROSE}>
          <Link to={FILES_PAGE.path} className={NEXT_LINK}>
            Next: read the routed layout in the flow's files
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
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
          The detailed router turns every corridor into wires: which track, from where to where, and where to
          change layer. Its result has to obey the spacing and width rules of the process for all nets at once.
          This page follows one net of each design down to its metal, then looks at how the router gets a whole
          block clean.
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
            prompt: 'A met1 wire and a met2 wire of the same net cross in the layout, and there is no via at the crossing. Are they connected there?',
            options: [
              { id: 'a', label: 'Yes. Wires of the same net always connect where they meet.' },
              { id: 'b', label: 'No. The two layers are separated by insulator and connect only through a via.' },
              { id: 'c', label: 'Only if both wires are wide enough.' },
            ],
            correctId: 'b',
            explanation:
              'Layers are stacked with insulator between them. That is what lets thousands of horizontal and vertical wires cross freely, and it is why every change of direction usually costs a via.',
          },
          {
            id: 'rounds',
            prompt: 'A detailed routing log shows 92 violations after the first round and 0 after the fourth. What happened in between?',
            options: [
              { id: 'a', label: 'The rules were relaxed until the layout passed.' },
              { id: 'b', label: 'The nets involved in violations were ripped up and routed again, round after round.' },
              { id: 'c', label: 'The cells were placed again from scratch.' },
            ],
            correctId: 'b',
            explanation:
              'The rules do not change and the cells stay where they are. Only the offending wires are removed and tried again, until nothing breaks a rule.',
          },
        ]}
      />
    </TopicShell>
  );
}
