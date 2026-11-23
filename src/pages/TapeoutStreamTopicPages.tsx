import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { StreamWindow, TapeoutData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import {
  CAPTION,
  Choice,
  HEAD_ROW,
  INLINE_LINK,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  NEXT_LINK,
  NUM,
  StepControls,
  StepPanel,
  Swatch,
  count,
  type StepText,
} from '../components/course/LabParts';
import { SURFACES } from '../design-system';
import { StreamWindowMap, type StreamView } from '../components/tapeout/StreamWindowMap';
import {
  IMPLANT_LAYERS,
  MASKS_PAGE,
  STREAM_LAYERS,
  STREAM_PAGE,
  TAPEOUT_TOPIC,
  fileSize,
  streamOf,
  useTapeout,
  type LayerGroup,
  type TapeoutPageProps,
} from '../components/tapeout/shared';

/* -------------------------------------------------------------------------- */
/* 01  From placed cells to drawn shapes                                       */
/* -------------------------------------------------------------------------- */

const STREAM_STEPS: { id: StreamView; label: string }[] = [
  { id: 'placed', label: 'Placed' },
  { id: 'routed', label: 'Routed' },
  { id: 'merged', label: 'Merged' },
];

type GroupChoice = 'all' | LayerGroup;

const GROUPS: { id: GroupChoice; label: string }[] = [
  { id: 'all', label: 'All layers' },
  { id: 'devices', label: 'Transistors' },
  { id: 'local', label: 'Contacts and local wire' },
  { id: 'metal', label: 'Metal' },
];

const ALL_GROUPS: ReadonlySet<LayerGroup> = new Set<LayerGroup>(['devices', 'local', 'metal']);

const isPlug = (name: string) => /^(licon1|mcon|via\d?)$/.test(name);

/** The layers that the drawing shows at this moment, with contacts and vias under one name. */
function legend(win: StreamWindow, view: StreamView, groups: ReadonlySet<LayerGroup>): { label: string; fill: string }[] {
  const out: { label: string; fill: string }[] = [];
  for (const style of STREAM_LAYERS) {
    const layer = win.layers.find((l) => l.name === style.name);
    if (!layer) continue;
    const shown = view === 'routed' ? layer.router.length > 0 : groups.has(style.group);
    const label = isPlug(style.name) ? 'Contacts and vias' : style.name === 'tap' ? 'Diffusion' : style.label;
    if (shown && !out.some((o) => o.label === label)) out.push({ label, fill: style.fill });
  }
  return out;
}

function describeStreamStep(data: TapeoutData, view: StreamView): StepText {
  const gcd = streamOf(data, 'gcd');
  const win = data.window;
  const fillers = win.cells.filter((c) => c.filler).length;
  const size = `${(win.sizeNm[0] / 1000).toFixed(1)} by ${(win.sizeNm[1] / 1000).toFixed(1)} um`;
  if (view === 'placed') {
    return {
      title: 'Place and route knows boxes',
      body: (
        <>
          <p>
            This is a window of gcd, {size}, as the layout file of place and route describes it. It holds{' '}
            {win.cells.length} cells, and each is one line in that file: a name, a kind of library cell and a
            position. The grey ones are filler.
          </p>
          <p>
            The tool never looked inside a cell. It worked from the outline and the positions of the pins, which
            is all that the library tells it.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells in this window', value: count(win.cells.length), detail: `${count(fillers)} of them filler`, highlight: true },
        { label: 'Cells in all of gcd', value: count(gcd.placed), detail: `${count(gcd.libraryCells)} kinds` },
      ],
    };
  }
  if (view === 'routed') {
    return {
      title: 'The router added wires and vias',
      body: (
        <>
          <p>
            These {count(win.shapes.router)} shapes are everything that place and route drew in this window
            itself: the supply rails and straps, the signal wires, the vias between layers, and the small pads
            where a via lands on the pin of a cell.
          </p>
          <p>
            A factory could build nothing from this. There is not one transistor in it.
          </p>
        </>
      ),
      meters: [
        { label: 'Shapes from the router here', value: count(win.shapes.router), highlight: true },
        { label: 'In all of gcd', value: count(gcd.routerShapes), detail: `${count(gcd.wires)} wires, ${count(gcd.viaReferences)} vias` },
      ],
    };
  }
  return {
    title: 'Stream-out puts the drawings in',
    body: (
      <>
        <p>
          Stream-out swaps each box for the drawing of that cell, taken from the layout file that comes with the
          library. That adds {count(win.shapes.library)} shapes in this window, on the layers that make the
          transistors and the wires inside the cells. Choose a group of layers to see what each holds.
        </p>
        <p>
          The dashed lines are the old outlines. They are on no layer, and the factory never sees them.
        </p>
      </>
    ),
    meters: [
      { label: 'Shapes from the library here', value: count(win.shapes.library), highlight: true },
      { label: 'From the router here', value: count(win.shapes.router) },
      { label: 'Shapes in all of gcd', value: count(gcd.shapes), detail: `${Math.round((gcd.libraryShapes / gcd.shapes) * 100)}% from the library` },
      { label: 'The file', value: fileSize(gcd.fileBytes), detail: 'One layout stream' },
    ],
  };
}

function StreamLab({ data }: { data: TapeoutData }) {
  const [index, setIndex] = useState(0);
  const [group, setGroup] = useState<GroupChoice>('all');
  const view = STREAM_STEPS[index].id;
  const groups: ReadonlySet<LayerGroup> = group === 'all' ? ALL_GROUPS : new Set<LayerGroup>([group]);
  const win = data.window;
  const size = `${(win.sizeNm[0] / 1000).toFixed(1)} by ${(win.sizeNm[1] / 1000).toFixed(1)} um`;
  const summary =
    view === 'placed'
      ? `A window of gcd, ${size}, drawn as ${win.cells.length} rectangles in three rows: the outlines of the placed cells, the wider ones with the name of their library cell.`
      : view === 'routed'
        ? `The same window with the ${count(win.shapes.router)} shapes the router drew over the cell outlines: horizontal and vertical wires and the vias between them.`
        : `The same window after stream-out, showing ${group === 'all' ? 'every layer' : GROUPS.find((g) => g.id === group)?.label.toLowerCase()}: the shapes inside every cell and the wires above them.`;
  return (
    <LabFrame
      title="One corner of gcd, before and after stream-out"
      subtitle={`gcd on SKY130: a window of ${size}`}
      provenance="Flow Output"
      provenanceDetail="Every shape is read from the layout stream that the open-source flow wrote for gcd, clipped to this window. Shapes that sit inside a library cell count as the library's. Wires, vias and everything else at the top level of the stream count as the router's. The outlines are the area each cell takes up in its row."
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={STREAM_STEPS} index={index} onChange={setIndex} />
        {view === 'merged' && <Choice label="Layers" options={GROUPS} value={group} onChange={setGroup} className="ml-auto" />}
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <StreamWindowMap window={win} view={view} groups={groups} summary={summary} />
          </div>
          <div className={LAB_LEGEND}>
            {view === 'placed' ? (
              <>
                <Swatch color={SURFACES.draft}>Placed cell</Swatch>
                <Swatch color={SURFACES.grid2d}>Filler cell</Swatch>
              </>
            ) : (
              legend(win, view, groups).map((l) => (
                <Swatch key={l.label} color={l.fill}>
                  {l.label}
                </Swatch>
              ))
            )}
          </div>
        </div>
        <StepPanel index={index} total={STREAM_STEPS.length} text={describeStreamStep(data, view)} />
      </div>
    </LabFrame>
  );
}

/** The rows of the layer table, bottom to top. Layers that tell the same story share a row. */
const LAYER_ROWS: { label: string; names: string[]; what: string }[] = [
  { label: 'Wells and implants', names: ['nwell', ...IMPLANT_LAYERS], what: 'Where each kind of doping goes, and which transistors get which threshold' },
  { label: 'Diffusion', names: ['diff', 'tap'], what: 'Doped silicon: the sources and drains of the transistors, and the ties to the wells' },
  { label: 'Polysilicon', names: ['poly'], what: 'The gates of the transistors' },
  { label: 'Contacts', names: ['licon1'], what: 'Plugs from diffusion and polysilicon up to the local wire' },
  { label: 'Local interconnect', names: ['li1'], what: 'Short wires inside a cell, and the pins of the cell' },
  { label: 'Metal contacts', names: ['mcon'], what: 'Plugs from the local wire up to metal 1' },
  { label: 'Metal 1', names: ['met1'], what: 'The supply rails of the cells, and the first routing layer' },
  { label: 'Via 1', names: ['via'], what: 'Plugs between metal 1 and metal 2' },
  { label: 'Metal 2', names: ['met2'], what: 'Routing' },
  { label: 'Higher vias', names: ['via2', 'via3', 'via4'], what: 'Plugs between the metal layers above' },
  { label: 'Higher metals', names: ['met3', 'met4', 'met5'], what: 'Routing and the supply grid' },
];

function StreamFindings({ data }: { data: TapeoutData }) {
  const gcd = streamOf(data, 'gcd');
  const core = streamOf(data, 'core');
  const drawing = (name: string) => gcd.layers.find((l) => l.name === name && l.purpose === 'drawing');
  const rows = LAYER_ROWS.map((row) => {
    const layers = row.names.flatMap((name) => drawing(name) ?? []);
    return { ...row, library: layers.reduce((s, l) => s + l.library, 0), router: layers.reduce((s, l) => s + l.router, 0) };
  });
  const others = gcd.layers.length - LAYER_ROWS.reduce((s, row) => s + row.names.filter((name) => drawing(name)).length, 0);
  const filled = data.fill.layers.filter((l) => l.shapes > 0);
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Stored once, placed many times</SectionHeading>
        <p className={PROSE}>
          The stream of gcd defines {gcd.cellsDefined} cells: {gcd.libraryCells} from the library, {gcd.viaCells}{' '}
          kinds of via, and gcd itself. gcd is then a list: {count(gcd.placed)} placements of library cells,{' '}
          {count(gcd.viaReferences)} vias and {count(gcd.wires)} wires. The drawing of {gcd.mostPlaced.cell}, the
          most used logic cell, is {gcd.mostPlaced.shapes} shapes. It is stored once and placed{' '}
          {gcd.mostPlaced.count} times.
        </p>
        <p className={PROSE}>
          That keeps the file at {fileSize(gcd.fileBytes)} for {count(gcd.shapes)} shapes. The processor core
          needs {fileSize(core.fileBytes)} for {(core.shapes / 1e6).toFixed(1)} million. A large chip has
          billions of shapes, and the tools that read its stream lean on the same structure: work a cell out
          once, and reuse the answer wherever the cell is placed.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Who drew which layer</SectionHeading>
        <p className={PROSE}>
          Counted over all of gcd, the split is clean. Everything that makes a transistor comes out of the
          library, drawn once by the people who designed the cells. Place and route owns everything above
          metal 1 and shares metal 1 itself. Its shapes on the two layers below that are the bottoms of the
          vias it drops onto the pins of cells.
        </p>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <caption className={CAPTION}>Shapes in the layout stream of gcd, by layer, bottom to top</caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-4 py-3">
                  Layer
                </th>
                <th scope="col" className="px-4 py-3">
                  What it is
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  From the library
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  From the router
                </th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {rows.map((row) => (
                <LayerRow key={row.label} label={row.label} name={row.names.join(', ')} what={row.what} library={row.library} router={row.router} />
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          The stream has {others} more layers that make no mask: the outlines of pins, the boundary of the
          design, markers that tell a checking tool what kind of area it is looking at. They travel with the
          layout as notes.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What is added on the way out</SectionHeading>
        <p className={PROSE}>
          Each metal layer is polished flat before the next one goes on, and polishing only comes out even
          where metal is spread evenly. So the last step before stream-out fills the empty stretches with
          small squares of metal that connect to nothing. Built once more with that step switched on, gcd
          gains {count(data.fill.total)} of them on {filled[0]?.name} to {filled[filled.length - 1]?.name}, and
          its stream grows from {fileSize(gcd.fileBytes)} to {fileSize(data.fill.fileBytes)}.
        </p>
        <p className={PROSE}>
          A complete chip gets more than these two blocks have. It needs a ring of pads for its package to
          connect to and a seal ring around the edge to keep cracks from the saw out of the circuit, and the
          factory puts its own alignment marks and test structures in the lanes between dies. The flow has a
          slot for a seal ring, which the last page of this topic finds in its merge script.
        </p>
        <p className={PROSE}>
          Then the checks of{' '}
          <Link to="/learn/physical-verification/drc" className={INLINE_LINK}>
            Physical Verification
          </Link>{' '}
          run one last time, on the merged stream, because only now is every shape in one place. When they
          pass, the file goes to the factory. That is tapeout. The word is older than the file: layouts once
          left on reels of magnetic tape.
        </p>
        <p className="mt-8">
          <Link to={`/learn/${TAPEOUT_TOPIC.id}/${MASKS_PAGE.slug}`} className={NEXT_LINK}>
            Next: {MASKS_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

function LayerRow({ label, name, what, library, router }: { label: string; name: string; what: string; library: number; router: number }) {
  return (
    <tr>
      <th scope="row" className="px-4 py-3 align-top">
        <span className="block text-[14px] font-semibold text-ds-ink">{label}</span>
        <span className="block font-ds-mono text-xs text-ds-muted">{name}</span>
      </th>
      <td className="px-4 py-3 align-top text-[14px] text-ds-ink-body">{what}</td>
      <td className={NUM}>{library ? count(library) : '0'}</td>
      <td className={NUM}>{router ? count(router) : '0'}</td>
    </tr>
  );
}

export function TapeoutStreamPage({ completedChapters, onChapterCompleted }: TapeoutPageProps) {
  const { data, error } = useTapeout();
  return (
    <TopicShell
      topic={TAPEOUT_TOPIC}
      page={STREAM_PAGE}
      completedChapters={completedChapters}
      lead="Place and route ends with a list of cells and wires. A factory needs every shape on every layer. Stream-out puts the two together into the one file that leaves the design team."
    >
      {data ? (
        <>
          <StreamLab data={data} />
          <StreamFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="the layout data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TAPEOUT_TOPIC.id, STREAM_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'who-drew',
            prompt: 'Which shapes in the final layout stream did place and route draw itself?',
            options: [
              { id: 'a', label: 'All of them.' },
              { id: 'b', label: 'The wires and vias. The shapes inside the cells come from the layout file of the library.' },
              { id: 'c', label: 'The transistors. The wires come from the library.' },
            ],
            correctId: 'b',
            explanation:
              'Place and route works with outlines and pins. Stream-out merges in the drawing of each cell, which is where every transistor in the file comes from.',
          },
          {
            id: 'hierarchy',
            prompt: 'A stream stores the drawing of a cell once and places it many times. What does a tool that reads the stream gain from that?',
            options: [
              { id: 'a', label: 'Nothing. It has to flatten the file before it can do anything.' },
              { id: 'b', label: 'It can read and check the drawing once and reuse the result at every placement.' },
              { id: 'c', label: 'The chip runs faster.' },
            ],
            correctId: 'b',
            explanation:
              'The structure only describes the layout, so it changes nothing on silicon. It keeps files small and lets tools avoid repeating the same work for every copy of a cell.',
          },
        ]}
      />
    </TopicShell>
  );
}
