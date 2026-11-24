import { useState } from 'react';
import type { ProcessGcd, ProcessesData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { Code } from '../components/course/format';
import {
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  StepControls,
  StepPanel,
  Swatch,
  count,
  type StepText,
} from '../components/course/LabParts';
import { LAYOUT_SWATCHES, WireMap } from '../components/processes/LayoutCompare';
import {
  PROCESS_TOPIC,
  RULES_PAGE,
  gcdOn,
  length,
  processInfo,
  useProcesses,
  type ProcessPageProps,
} from '../components/processes/shared';

/* -------------------------------------------------------------------------- */
/* 03  Why manufacturing rules multiplied                                      */
/* -------------------------------------------------------------------------- */

type WireStepId = 'sky' | 'sky-marked' | 'asap';

const WIRE_STEPS: { id: WireStepId; label: string }[] = [
  { id: 'sky', label: 'SKY130 wires' },
  { id: 'sky-marked', label: 'Against the direction' },
  { id: 'asap', label: 'ASAP7 wires' },
];

function segments(g: ProcessGcd): number {
  return g.layers.reduce((n, l) => n + l.segments, 0);
}
function wrongSegments(g: ProcessGcd): number {
  return g.layers.reduce((n, l) => n + l.wrongWaySegments, 0);
}
function wrongUm(g: ProcessGcd): number {
  return g.layers.reduce((n, l) => n + l.wrongWayUm, 0);
}
function percent(part: number, whole: number, digits = 0): string {
  return `${((part / whole) * 100).toFixed(digits)}%`;
}

function describeWireStep(data: ProcessesData, id: WireStepId): StepText {
  const sky = gcdOn(data, 'sky130');
  const asap = gcdOn(data, 'asap7');
  const used = (g: ProcessGcd) => g.layers.filter((l) => l.segments > 0);
  const skyUsed = used(sky);
  const worst = [...sky.layers].sort((a, b) => b.wrongWaySegments - a.wrongWaySegments);

  if (id === 'sky') {
    return {
      title: 'Each layer has a direction',
      body: (
        <>
          <p>
            These are the wires the router drew for <Code>gcd</Code> on SKY130. Every wiring layer has a preferred
            direction: <Code>{skyUsed[0].name}</Code> runs {skyUsed[0].direction}, <Code>{skyUsed[1].name}</Code>{' '}
            {skyUsed[1].direction}, and so on up, alternating. A wire that has to turn changes layer through a via.
          </p>
          <p>
            That is the convention from the Routing topic. On this process it is a preference. The rules also
            allow a wire to turn within its own layer.
          </p>
        </>
      ),
      meters: [
        { label: 'Wire segments', value: count(segments(sky)) },
        { label: 'Wire', value: `${count(Math.round(sky.wireUm))} um` },
        { label: 'Layers used', value: `${skyUsed.length}`, detail: `${skyUsed[0].name} to ${skyUsed[skyUsed.length - 1].name}` },
        { label: 'Vias', value: count(sky.vias), detail: `${(sky.vias / sky.nets).toFixed(1)} for each net` },
      ],
    };
  }
  if (id === 'sky-marked') {
    return {
      title: 'Where the router broke the convention',
      body: (
        <>
          <p>
            Marked in amber is every piece of wire that runs against the direction of its layer:{' '}
            {count(wrongSegments(sky))} of them. They are short. Together they are {wrongUm(sky).toFixed(0)} um,{' '}
            {percent(wrongUm(sky), sky.wireUm, 1)} of the wire.
          </p>
          <p>
            Each is a small sideways step: a wire shifting over to reach a pin, or dodging a neighbour, without
            paying for two vias and a piece of another layer. The router uses them freely because here they
            are legal and cheap.
          </p>
        </>
      ),
      meters: [
        { label: 'Against the direction', value: `${count(wrongSegments(sky))} segments`, detail: `${percent(wrongSegments(sky), segments(sky))} of all segments`, highlight: true },
        { label: 'Their length', value: `${wrongUm(sky).toFixed(0)} um`, detail: `${percent(wrongUm(sky), sky.wireUm, 1)} of the wire` },
        { label: `On ${worst[0].name}`, value: count(worst[0].wrongWaySegments), detail: `of ${count(worst[0].segments)} segments` },
        { label: `On ${worst[1].name}`, value: count(worst[1].wrongWaySegments), detail: `of ${count(worst[1].segments)} segments` },
      ],
    };
  }
  return {
    title: 'Under the 7 nm rules there are none',
    body: (
      <>
        <p>
          The same router, the same design, the ASAP7 technology file. Sideways steps are marked the same way,
          and there is nothing to mark. Not one of {count(segments(asap))} segments runs against the direction
          of its layer.
        </p>
        <p>
          The router did not become tidier. The rules of this process forbid a wire to turn within a layer, so
          every change of direction is a change of layer. That is where the extra vias on the last page came
          from.
        </p>
      </>
    ),
    meters: [
      { label: 'Against the direction', value: `${count(wrongSegments(asap))} segments`, highlight: true },
      { label: 'Wire segments', value: count(segments(asap)) },
      { label: 'Vias for each net', value: (asap.vias / asap.nets).toFixed(1), detail: `${(sky.vias / sky.nets).toFixed(1)} on SKY130` },
      { label: 'Layers used', value: `${used(asap).length}`, detail: `${used(asap)[0].name} to ${used(asap)[used(asap).length - 1].name}` },
    ],
  };
}

function WireLab({ data }: { data: ProcessesData }) {
  const [index, setIndex] = useState(0);
  const step = WIRE_STEPS[index];
  const sky = gcdOn(data, 'sky130');
  const asap = gcdOn(data, 'asap7');
  const layout = step.id === 'asap' ? asap : sky;
  const summary: Record<WireStepId, string> = {
    sky: `Every routed wire of gcd on SKY130: ${count(segments(sky))} horizontal and vertical segments covering a square layout.`,
    'sky-marked': `The same wires with ${count(wrongSegments(sky))} short segments marked, scattered across the whole layout, each running against the preferred direction of its layer.`,
    asap: `Every routed wire of gcd on ASAP7: ${count(segments(asap))} segments, none of them marked.`,
  };
  return (
    <LabFrame
      title="One router, two rule books"
      subtitle="The wires of gcd on each process, each layout filling the frame"
      provenance="Flow Output"
      provenanceDetail="Wire segments are read from the two finished layouts of the previous page. A segment counts as against the direction when it runs across the preferred direction that the technology file gives its layer. Vias and power wires are not drawn. ASAP7 is a predictive kit that no factory makes."
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={WIRE_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <WireMap layout={layout} mark={step.id !== 'sky'} summary={summary[step.id]} />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={LAYOUT_SWATCHES.wire} line>
              Wire along the direction of its layer
            </Swatch>
            {step.id !== 'sky' && (
              <Swatch color={LAYOUT_SWATCHES.wrong} line>
                Wire against it
              </Swatch>
            )}
          </div>
        </div>
        <StepPanel index={index} total={WIRE_STEPS.length} text={describeWireStep(data, step.id)} />
      </div>
    </LabFrame>
  );
}

const RULE_GROUPS: { group: string; meaning: string }[] = [
  {
    group: 'Unidirectional tracks & fixed widths',
    meaning:
      'Lower metal layers permit only straight rectangles lying exactly on track grids at a short discrete list of allowed widths. No L-turns, T-junctions, or wrong-way jogs.',
  },
  {
    group: 'Line-end & corner keep-outs',
    meaning:
      'When wire features are far smaller than the lithography wavelength, line ends pull back and corners round off. Extra end-of-line spacing and corner keep-out boxes protect nearby shapes.',
  },
  {
    group: 'Discrete named via classes',
    meaning:
      'Instead of arbitrary via sizes, advanced nodes allow only a few fixed cut classes, each with its own strict metal enclosure and via-to-via spacing tables.',
  },
  {
    group: 'Multi-patterning coloring',
    meaning:
      'Finest metal layers split neighboring tracks across two or more lithography masks ("colors"), forbidding odd-length cycles of tightly spaced wires that cannot be two-colored.',
  },
];

function RuleFindings({ data }: { data: ProcessesData }) {
  const asapInfo = processInfo(data, 'asap7');
  const low = asapInfo.tech.layers.find((l) => l.name === 'M2') ?? asapInfo.tech.layers[0];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Why modern rules push every layout onto a strict grid</SectionHeading>
        <p className={PROSE}>
          Deep-ultraviolet scanners print with 193 nm light, while lower wires on advanced nodes are around{' '}
          {length(low.widthNm)} wide (a small fraction of that wavelength), and even 13.5 nm EUV lithography faces
          tight stochastic edge-placement variation. What prints cleanly at that scale is a regular grating of
          parallel straight lines at a fixed pitch. Four rule families enforce that regularity:
        </p>
        <dl className="mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line">
          {RULE_GROUPS.map((r) => (
            <div key={r.group} className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
              <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">{r.group}</dt>
              <dd className="text-[15px] leading-relaxed text-ds-ink-body">{r.meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-14">
        <SectionHeading>How advanced rules reshape the entire flow</SectionHeading>
        <p className={PROSE}>
          Because routing becomes a discrete track-assignment puzzle, standard cells are co-designed with the router
          so every pin aligns to legal routing tracks, and placement checks pin-access legality between neighboring
          cells instead of merely checking overlap. Meanwhile, full-chip DRC rule decks grow into thousands of
          pattern checks, making physical verification one of the heaviest compute stages before tapeout.
        </p>
      </section>

      <IndustryStandards
        intro="Process rules reach design tools through a compact routing abstraction paired with foundry-specific signoff decks."
        standards={[
          {
            name: 'Tech LEF',
            format: '.lef (LEF 5.8)',
            role: 'Abstract metal stack & routing rules',
            contains: (
              <p>
                Every routing and via layer&apos;s preferred direction, track pitch, legal widths, end-of-line
                spacing, via cut classes, and multi-patterning mask counts needed by placement and routing tools to
                draw mostly DRC-clean wires.
              </p>
            ),
            writtenBy: 'Foundry PDK team',
            readBy: 'Floorplanning, placement, clock tree synthesis, routing',
          },
          {
            name: 'PDK Liberty & OASIS / GDSII',
            format: '.lib, .oas, .gds',
            role: 'Node-specific cell models & mask layers',
            contains: (
              <p>
                FinFET/GAA-characterized Liberty timing/power models (including statistical LVF variation) and exact
                layer-number mappings needed to stream out multi-colored masks.
              </p>
            ),
            writtenBy: 'Foundry PDK & standard-cell library teams',
            readBy: 'Synthesis, STA, power signoff, stream-out',
          },
        ]}
        notStandardized="Full foundry DRC, multi-patterning coloring, density, and OPC (Optical Proximity Correction) rule decks are proprietary to each foundry and verification vendor and hold far more rules than Tech LEF."
      />

      <DependsOnThis
        intro="A process kit change touches every tool in the flow from cell libraries to mask verification."
        items={[
          {
            consumer: 'Standard-cell libraries & SRAMs',
            reads: 'Fin pitch, cell row height, pin-access tracks, and coloring rules.',
            rerun: 'Every new process node requires redesigning and re-characterizing all standard cells and hard IP.',
          },
          {
            consumer: 'Place and route',
            reads: 'Tech LEF track grids, unidirectional constraints, and via classes.',
            rerun: 'Tighter rules force more vias, denser upper-layer usage, and pin-access-aware placement.',
          },
          {
            consumer: 'Physical verification & mask shop',
            reads: 'Complete foundry DRC/LVS/coloring decks and OPC recipes.',
            rerun: 'Even minor Tech LEF / PDK updates require re-running full signoff DRC before tapeout.',
          },
        ]}
      />

      <WordsYoullHear
        intro="Advanced process node terms you will hear on FinFET and Gate-All-Around chips."
        terms={[
          { term: 'FinFET & GAA (nanosheet)', meaning: '3D transistor structures wrapping the gate around three sides (FinFET) or all four sides (GAA) of the channel to suppress leakage.' },
          { term: 'Fin quantization', meaning: 'Transistor widths come only in whole numbers of fins (1, 2, 3...), eliminating continuous width sizing.' },
          { term: '1D / unidirectional routing', meaning: 'Restricting lower metal layers to straight parallel segments along one axis so sub-wavelength patterns print cleanly.' },
          { term: 'Multi-patterning (LELE / SADP)', meaning: 'Splitting one tight metal layer across two or more lithography masks ("colors") to beat single-exposure resolution limits.' },
          { term: 'EUV (13.5 nm)', meaning: 'Extreme ultraviolet lithography using 13.5 nm light to simplify multi-patterning on the finest metal and via layers.' },
          { term: 'Pin access', meaning: 'Whether a router can legally land a via onto a standard-cell pin without violating neighbor spacing or coloring rules.' },
          { term: 'OPC (Optical Proximity Correction)', meaning: 'Foundry mask pre-distortion that adds tiny serifs and assist features so diffracted light prints the intended shapes.' },
          { term: 'DTCO', said: '"Design-Technology Co-Optimization"', meaning: 'Jointly tuning process rules, cell heights, and router algorithms so a new node actually shrinks chip area and power.' },
        ]}
      />
    </>
  );
}

export function ProcessRulesPage({ completedChapters, onChapterCompleted }: ProcessPageProps) {
  const { data, error } = useProcesses();
  return (
    <TopicShell
      topic={PROCESS_TOPIC}
      page={RULES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          On mature nodes a router can bend wires freely inside a layer; on leading-edge nodes lithography limits
          force wires onto strict 1D grids with discrete widths and vias. Compare the exact same design routed
          under 130 nm and 7 nm rules below, then see how Tech LEF and foundry rule decks separate routing rules
          from full signoff.
        </p>
      }
    >
      {data ? (
        <>
          <WireLab data={data} />
          <RuleFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="process data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(PROCESS_TOPIC.id, RULES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'vias',
            prompt: 'The same router used more vias for each net on the 7 nm process. Why?',
            options: [
              { id: 'a', label: 'The 7 nm process has more wiring layers, and the router wanted to use them all.' },
              { id: 'b', label: 'A wire may not turn within its layer there, so every change of direction goes through a via to another layer.' },
              { id: 'c', label: 'Vias are free on the smaller process.' },
            ],
            correctId: 'b',
            explanation:
              'On SKY130 the router made hundreds of short sideways steps within a layer. The 7 nm rules allow only rectangles on tracks, so each of those steps becomes a via, a piece of another layer and a via back.',
          },
          {
            id: 'regular',
            prompt: 'Why do the rules of a leading process push layouts towards straight lines at one pitch?',
            options: [
              { id: 'a', label: 'Regular layouts are easier for people to read.' },
              { id: 'b', label: 'The shapes are far smaller than the wavelength of the light that prints them, and a regular pattern of lines is what prints reliably.' },
              { id: 'c', label: 'Straight lines have less capacitance.' },
            ],
            correctId: 'b',
            explanation:
              'Corners, line ends and odd widths print badly when the shapes are a fraction of the wavelength. Each of those got a rule, and what the rules leave is lines of fixed width on fixed tracks.',
          },
        ]}
      />
    </TopicShell>
  );
}
