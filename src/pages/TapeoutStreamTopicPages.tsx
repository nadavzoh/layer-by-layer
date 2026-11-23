import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { StreamWindow, TapeoutData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { IndustryStandards } from '../components/course/TopicElements';
import {
  Choice,
  INLINE_LINK,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  NEXT_LINK,
  StepControls,
  StepPanel,
  Swatch,
  count,
  type StepText,
} from '../components/course/LabParts';
import { SURFACES } from '../design-system';
import { StreamWindowMap, type StreamView } from '../components/tapeout/StreamWindowMap';
import {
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
            This {size} window shows how place and route sees the block: {win.cells.length} cell outlines arranged in
            rows, each recorded by cell type, position, and orientation. Grey boxes are filler cells.
          </p>
          <p>
            Implementation tools never need the transistors inside a cell. They work from the cell abstract: its
            bounding box, pin locations, and routing blockages.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells in this window', value: count(win.cells.length), detail: `${count(fillers)} filler`, highlight: true },
        { label: 'Cells in the whole block', value: count(gcd.placed), detail: `${count(gcd.libraryCells)} library types` },
      ],
    };
  }
  if (view === 'routed') {
    return {
      title: 'The router added wires and vias',
      body: (
        <>
          <p>
            These {count(win.shapes.router)} shapes are everything place and route drew in this window itself: power
            rails and straps, signal wires, vias between layers, and small landing pads over cell pins.
          </p>
          <p>
            A foundry still could not build a chip from this alone: not a single transistor exists in it yet.
          </p>
        </>
      ),
      meters: [
        { label: 'Router shapes here', value: count(win.shapes.router), highlight: true },
        { label: 'Router shapes in block', value: count(gcd.routerShapes), detail: `${count(gcd.wires)} wires, ${count(gcd.viaReferences)} vias` },
      ],
    };
  }
  return {
    title: 'Stream-out merges the full drawings in',
    body: (
      <>
        <p>
          Stream-out replaces every abstract box with the full polygon layout from the cell library (and any memory or
          IP blocks), adding {count(win.shapes.library)} shapes in this window across transistor, contact, and local
          wiring layers. Filter by layer group to inspect each part of the stack.
        </p>
        <p>
          The dashed outlines are only the old abstract boxes. They never appear on a mask.
        </p>
      </>
    ),
    meters: [
      { label: 'Library shapes here', value: count(win.shapes.library), highlight: true },
      { label: 'Router shapes here', value: count(win.shapes.router) },
      { label: 'Total shapes in block', value: count(gcd.shapes), detail: `${Math.round((gcd.libraryShapes / gcd.shapes) * 100)}% from library` },
      { label: 'Stream size', value: fileSize(gcd.fileBytes), detail: 'Hierarchical binary' },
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
      title="One corner of a block, before and after stream-out"
      subtitle={`SKY130 gcd block: a window of ${size}`}
      provenance="Flow Output"
      provenanceDetail="Polygons are read from a real SKY130 merged layout stream, clipped to this window, separating shapes owned by standard cells from wires and vias drawn by the router."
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

function StreamFindings() {
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Hierarchy and who drew which layer</SectionHeading>
        <p className={PROSE}>
          A finished chip holds billions of polygons, so a layout stream never copies the same gate shapes over and
          over. Every standard cell, via, and sub-block is defined once and placed by reference wherever it appears.
          That hierarchy keeps files compact and lets verification tools inspect a cell once and reuse the answer
          across millions of placements.
        </p>
        <p className={PROSE}>
          The ownership split across the vertical stack is equally clean. Cell libraries and hard macros supply all
          transistor geometry (wells, implants, diffusion, polysilicon gates, contacts, and internal local wiring).
          Place and route supplies the metal routing layers, power grid, and vias above them. Extra non-mask layers
          carry pin labels and verification markers alongside the geometry so checking tools can link polygons back
          to circuit names.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Finishing steps before tapeout</SectionHeading>
        <p className={PROSE}>
          Before a chip leaves the design team, finishing steps add shapes that carry no signal. Each metal layer is
          polished flat during fabrication, which only stays even when metal density is balanced across the die, so
          automated <strong className="text-ds-ink">dummy metal fill</strong> drops tiny unconnected metal squares
          into sparse regions. Full chips also gain a ring of I/O pads for package connections, a protective{' '}
          <strong className="text-ds-ink">seal ring</strong> around the die perimeter to stop saw cracks, and foundry
          alignment marks in the scribe lanes between dies.
        </p>
        <p className={PROSE}>
          Only after every library cell, memory, sub-block, and fill shape sits in one merged stream can{' '}
          <Link to="/learn/physical-verification/drc" className={INLINE_LINK}>
            Physical Verification
          </Link>{' '}
          run its final signoff pass. When that merged stream passes every foundry rule and matches the schematic, it
          is sent to the fab: <strong className="text-ds-ink">tapeout</strong> (named after the magnetic tapes
          layouts once shipped on).
        </p>
      </section>

      <IndustryStandards
        intro="Stream-out produces the single most important physical handoff in chip design: the hierarchical polygon stream sent to final verification and the foundry."
        standards={[
          {
            name: 'OASIS',
            format: '.oas (SEMI P39)',
            role: 'Modern default',
            contains: (
              <p>
                A compact binary format storing hierarchical cell definitions, cell placements, polygons, numeric
                layer/datatype tags, and pin or verification labels. Carries the exact same layout truth as GDSII at
                roughly an order of magnitude smaller file size, making it the default handoff for modern chips.
              </p>
            ),
            writtenBy: 'Stream-out / full-chip layout merge',
            readBy: 'Full-chip DRC and LVS, foundry mask data prep (OPC), layout viewers',
          },
          {
            name: 'GDSII',
            format: '.gds',
            role: 'Legacy standard',
            contains: (
              <p>
                The long-standing binary hierarchical polygon format holding cell definitions, placements, shapes,
                and text labels tagged by numeric layer and datatype. Still widely used in mature processes,
                standalone IP deliveries, and open-source flows.
              </p>
            ),
            writtenBy: 'Stream-out / custom layout editors',
            readBy: 'Full-chip DRC and LVS, foundry mask data prep, layout viewers',
          },
        ]}
        notStandardized="Layout streams identify layers by pairs of integers (layer and datatype) rather than human names like metal 2, so every foundry supplies a process-specific layer map to translate names into numbers. The merge scripts and merge logs that assemble block and library streams are likewise flow-specific rather than standardized."
      />

      <p className="mt-8">
        <Link to={`/learn/${TAPEOUT_TOPIC.id}/${MASKS_PAGE.slug}`} className={NEXT_LINK}>
          Next: {MASKS_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </p>
    </>
  );
}

export function TapeoutStreamPage({ completedChapters, onChapterCompleted }: TapeoutPageProps) {
  const { data, error } = useTapeout();
  return (
    <TopicShell
      topic={TAPEOUT_TOPIC}
      page={STREAM_PAGE}
      completedChapters={completedChapters}
      lead="Place and route finishes with cell placements and wires. A foundry needs every polygon on every layer. Stream-out merges the two into the single OASIS or GDSII file that leaves the design team."
    >
      {data ? (
        <>
          <StreamLab data={data} />
          <StreamFindings />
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
              { id: 'b', label: 'The wires and vias. The shapes inside the cells come from the layout stream of the library.' },
              { id: 'c', label: 'The transistors. The wires come from the library.' },
            ],
            correctId: 'b',
            explanation:
              'Place and route works with abstracts (outlines and pins). Stream-out merges in the drawn polygon layout of each cell, which is where every transistor comes from.',
          },
          {
            id: 'hierarchy',
            prompt: 'An OASIS or GDSII stream stores a cell definition once and places it by reference many times. What does that achieve?',
            options: [
              { id: 'a', label: 'Nothing. Tools must flatten every copy before reading the file.' },
              { id: 'b', label: 'It keeps files compact and lets checking tools inspect a cell once and reuse the result at every placement.' },
              { id: 'c', label: 'It makes the fabricated transistors switch faster.' },
            ],
            correctId: 'b',
            explanation:
              'Hierarchy changes nothing physically on silicon, but it keeps multi-billion-shape files manageable and lets verification tools avoid repeating identical work.',
          },
        ]}
      />
    </TopicShell>
  );
}
