import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ProcessGcd, ProcessesData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import {
  CAPTION,
  HEAD_ROW,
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
import { LAYOUT_SWATCHES, WireMap } from '../components/processes/LayoutCompare';
import {
  PROCESS_TOPIC,
  RULES_PAGE,
  TECH_FILE_PAGE,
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
            These are the wires the router drew for gcd on SKY130. Every wiring layer has a preferred direction:{' '}
            {skyUsed[0].name} runs {skyUsed[0].direction}, {skyUsed[1].name} {skyUsed[1].direction}, and so on
            up, alternating. A wire that has to turn changes layer through a via.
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

const NEW_RULES: { keyword: string; name: string; says: string }[] = [
  { keyword: 'LEF58_RECTONLY', name: 'Rectangles only', says: 'Every shape on the layer is a plain rectangle. No L, no T, no step.' },
  { keyword: 'LEF58_RIGHTWAYONGRIDONLY', name: 'On track only', says: 'A wire along the direction of its layer must lie exactly on a routing track.' },
  { keyword: 'LEF58_WIDTHTABLE', name: 'Listed widths only', says: 'A wire is one of a short list of widths. Nothing between is allowed.' },
  { keyword: 'LEF58_SPACING', name: 'Line-end spacing', says: 'The end of a wire needs more room than its side, and two ends facing each other need more still.' },
  { keyword: 'LEF58_EOLKEEPOUT', name: 'Line-end keep-out', says: 'A box in front of every wire end that other shapes must stay out of.' },
  { keyword: 'LEF58_CORNERSPACING', name: 'Corner spacing', says: 'A distance measured from the corner of one shape to the next shape, apart from the usual side-to-side spacing.' },
  { keyword: 'LEF58_PITCH', name: 'Uneven track pitch', says: 'The first and last track of a row sit further out than the rest, to leave room for wide power rails.' },
  { keyword: 'LEF58_CUTCLASS', name: 'Via sizes by name', says: 'A via opening is one of a few named sizes. Each size has its own rules.' },
  { keyword: 'LEF58_ENCLOSURE', name: 'Via enclosure by size', says: 'How far the metal must reach past a via, given for each named size and differently at the end of a wire.' },
  { keyword: 'LEF58_SPACINGTABLE', name: 'Via spacing by size', says: 'How far apart two vias must be, looked up by the sizes of both.' },
];

const ELECTRICAL = ['RESISTANCE', 'CAPACITANCE', 'EDGECAPACITANCE', 'THICKNESS', 'DCCURRENTDENSITY', 'ACCURRENTDENSITY', 'ANTENNAMODEL', 'ANTENNADIFFAREARATIO', 'ANTENNADIFFSIDEAREARATIO'];

const FLOW_EFFECTS: { effect: string; text: (data: ProcessesData) => string }[] = [
  {
    effect: 'Routing becomes a grid problem',
    text: (data) => {
      const g = gcdOn(data, 'asap7');
      const used = g.layers.filter((l) => l.segments > 0);
      return `With wires held to tracks, fixed widths and no turns, the router chooses among track positions instead of drawing shapes. The lowest metal is given up entirely: the flow routes this process from ${used[0].name} upward, and a comment in the technology file says ${g.layers[0].name} may only be landed on at the pins of cells.`;
    },
  },
  {
    effect: 'Cells are designed for the router',
    text: () =>
      'A pin the router cannot reach on a track is useless, so cell pins are drawn on the routing grid and checked against the rules above before a library is released. The flow settings for this kit also tell synthesis not to use the smallest cells of the library, to ease congestion, and the small NAND of the first page is one of them.',
  },
  {
    effect: 'Placement has to think about pins',
    text: () =>
      'Two cells that are each legal can leave pins that cannot both be reached once they sit side by side. Placement on such a process checks how cells meet, and not only that they do not overlap.',
  },
  {
    effect: 'Checking takes longer',
    text: () =>
      'The physical verification of the Signoff part runs the complete rule list, of which the technology file holds only the part a router needs. More rules, more layers and far more shapes make the full check of a large chip one of the longest jobs in the flow.',
  },
];

function RuleFindings({ data }: { data: ProcessesData }) {
  const skyInfo = processInfo(data, 'sky130');
  const asapInfo = processInfo(data, 'asap7');
  const asapRules = new Map(asapInfo.tech.rules);
  const skyRules = new Map(skyInfo.tech.rules);
  const total = (rules: [string, number][]) => rules.reduce((n, r) => n + r[1], 0);
  const newTotal = NEW_RULES.reduce((n, r) => n + (asapRules.get(r.keyword) ?? 0), 0);
  const electrical = (rules: Map<string, number>) => ELECTRICAL.reduce((n, k) => n + (rules.get(k) ?? 0), 0);
  const low = asapInfo.tech.layers.find((l) => l.name === 'M2') ?? asapInfo.tech.layers[0];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Rules the older process never needed</SectionHeading>
        <p className={PROSE}>
          The technology file is where a place and route tool reads the rules of a process. The two files are
          about the same length: {count(total(skyInfo.tech.rules))} statements inside the wiring and via layers
          of SKY130, {count(total(asapInfo.tech.rules))} for ASAP7. What they spend those statements on is
          different. {count(electrical(skyRules))} of the SKY130 statements give resistance, capacitance,
          current limits and antenna ratios, which the ASAP7 file leaves to other files. Its rules about shape
          are width, spacing, area, enclosure and density. The ASAP7 file has {count(newTotal)} statements of{' '}
          {NEW_RULES.length} kinds that the SKY130 file has none of.
        </p>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <caption className={CAPTION}>Kinds of rule in the ASAP7 technology file that the SKY130 file does not have</caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-5 py-3 font-bold">Rule</th>
                <th scope="col" className="px-4 py-3 font-bold">What it says</th>
                <th scope="col" className="px-4 py-3 font-bold">Keyword in the file</th>
                <th scope="col" className="px-4 py-3 text-right font-bold">Layers</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {NEW_RULES.map((r) => (
                <tr key={r.keyword}>
                  <th scope="row" className="whitespace-nowrap px-5 py-3 align-top text-[14.5px] font-bold text-ds-ink">
                    {r.name}
                  </th>
                  <td className="px-4 py-3 align-top text-[14.5px] leading-relaxed text-ds-ink-body">{r.says}</td>
                  <td className="px-4 py-3 align-top font-ds-mono text-[12.5px] text-ds-muted">{r.keyword}</td>
                  <td className={`${NUM} align-top`}>{asapRules.get(r.keyword) ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          The first two rows are the ones the lab showed. A sideways step makes an L out of two rectangles, and
          an L is not allowed. The rest say the same thing in other ways: the process accepts straight lines of
          a few fixed widths on fixed tracks, and has an opinion about every place where a line ends.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Why the rules multiplied</SectionHeading>
        <p className={PROSE}>
          Chips are printed with light. For most layers of most chips that light has a wavelength of 193 nm.
          The lowest wires of this kit are {length(low.widthNm)} wide, a tenth of the wavelength of the light
          that would draw them. At that size a mask cannot simply carry the shape that is wanted. What prints
          reliably is the most regular pattern there is: parallel lines at one pitch. Corners round off, line
          ends pull back, and an odd width or an odd gap prints differently from its neighbours. Each of those
          became a rule.
        </p>
        <p className={PROSE}>
          The finest layers are printed in more than one pass, with the shapes of a layer divided between
          several masks, or with extreme ultraviolet light of 13.5 nm from far costlier machines. Both add
          rules of their own about which shapes may be neighbours. Variation adds the rest. A line end that
          comes out 5 nm short was nothing on a wire 140 nm wide. On one {length(low.widthNm)} wide it can
          uncover a via.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What that does to the flow</SectionHeading>
        <p className={PROSE}>
          Rules that began as advice to layout engineers now shape every stage after synthesis.
        </p>
        <dl className="mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line">
          {FLOW_EFFECTS.map((e) => (
            <div key={e.effect} className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
              <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">{e.effect}</dt>
              <dd className="text-[15px] leading-relaxed text-ds-ink-body">{e.text(data)}</dd>
            </div>
          ))}
        </dl>
        <p className={PROSE}>
          <Link to={`/learn/${PROCESS_TOPIC.id}/${TECH_FILE_PAGE.slug}`} className={NEXT_LINK}>
            Next: read one layer of each technology file <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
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
          On an older process a layout engineer could draw almost any shape that kept a minimum width and a
          minimum gap. On a leading process most shapes are forbidden. This page shows that difference in the
          wires one router drew for one design under two sets of rules, then names the new rules and what they
          did to the flow.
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

/* -------------------------------------------------------------------------- */
/* 04  Reading a technology file                                               */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function buildFiles(data: ProcessesData): AnatomyFile[] {
  const sky = processInfo(data, 'sky130');
  const asap = processInfo(data, 'asap7');
  const f = data.files;
  const met1 = sky.tech.layers.find((l) => l.name === 'met1') ?? sky.tech.layers[0];
  const m2 = asap.tech.layers.find((l) => l.name === 'M2') ?? asap.tech.layers[0];
  const wrong = gcdOn(data, 'sky130').layers.find((l) => l.name === met1.name);
  return [
    {
      id: 'sky130',
      label: 'SKY130, met1',
      fileName: f.sky130.name,
      meta: `${lines(f.sky130)}, ${sky.tech.layers.length} wiring layers. This is all the file says about ${met1.name}, the lowest metal the router uses.`,
      segments: f.sky130.segments,
      notes: {
        'sk-layer': {
          title: 'A wiring layer and its direction',
          body: (
            <p>
              {met1.name} is a layer the router may draw wires on, and it prefers them {met1.direction}. On this
              process that is a preference: {wrong ? count(wrong.wrongWaySegments) : 'many'} pieces of {met1.name}{' '}
              in gcd run the other way.
            </p>
          ),
          readBy: 'Routing',
        },
        'sk-pitch': {
          title: 'Tracks',
          body: (
            <p>
              Routing tracks are {length(met1.pitchNm)} apart, and the first lies {length(met1.pitchNm / 2)} from
              the origin. All lengths in the file are in um.
            </p>
          ),
          readBy: 'Floorplan, routing',
        },
        'sk-width': {
          title: 'Width',
          body: (
            <p>
              A wire is {length(met1.widthNm)} wide unless something asks for more. The comment is the number
              of this rule in the published rule list of the process.
            </p>
          ),
        },
        'sk-spacing': {
          title: 'Spacing',
          body: (
            <p>
              Two wires stay {length(met1.spacingNm)} apart. A wire 3 um wide or more needs twice that. This
              table and the width above are the whole of what the file says about the shape of a wire.
            </p>
          ),
          readBy: 'Routing',
        },
        'sk-area': {
          title: 'Area, thickness, holes',
          body: (
            <p>
              No piece of metal may be smaller than 0.083 um2, the layer is 0.35 um thick, and a hole
              surrounded by metal must be at least 0.14 um2.
            </p>
          ),
        },
        'sk-antenna': {
          title: 'Antenna limit',
          body: (
            <p>
              The antenna rule of the Physical Verification topic: how much metal may hang on a transistor gate
              while the layer is being made. The limit is a curve that rises with the area of any diode
              connected to the same wire.
            </p>
          ),
          readBy: 'Routing, antenna repair',
        },
        'sk-electrical': {
          title: 'Capacitance and current',
          body: (
            <p>
              Capacitance for each unit of area and of edge, used to estimate wires before extraction, and the
              largest current a wire may carry for each um of its width, which is the limit behind the
              electromigration check of the Power Integrity topic.
            </p>
          ),
          readBy: 'Timing estimates, power grid checks',
        },
        'sk-density': {
          title: 'Density',
          body: (
            <p>
              In any window 700 um on a side, moved in steps of 70 um, metal may cover at most 70% of the
              area.
            </p>
          ),
        },
        'sk-end': {
          title: 'Resistance',
          body: (
            <p>
              0.125 ohm for each square of wire. A wire as long as it is wide is one square, so a wire{' '}
              {length(met1.widthNm)} wide has {(0.125 / (met1.widthNm / 1000)).toFixed(2)} ohm for each um by
              this figure.
            </p>
          ),
          readBy: 'Timing estimates',
        },
      },
    },
    {
      id: 'asap7',
      label: 'ASAP7, M2',
      fileName: f.asap7.name,
      meta: `${lines(f.asap7)}, ${asap.tech.layers.length} wiring layers. This is ${m2.name}, the lowest metal the router uses on this kit. A predictive kit: no factory makes it.`,
      segments: f.asap7.segments,
      notes: {
        'as-layer': {
          title: 'A wiring layer and its direction',
          body: (
            <p>
              The same three lines as in the other file. Here the direction is not a preference: the last two
              statements of the layer make it a rule.
            </p>
          ),
          readBy: 'Routing',
        },
        'as-width': {
          title: 'Width and spacing',
          body: (
            <p>
              {length(m2.widthNm)} wide and {length(m2.spacingNm)} apart, written as 0.018 um. That is about an
              eighth of the width of met1 on SKY130.
            </p>
          ),
        },
        'as-area': {
          title: 'Smallest piece',
          body: (
            <p>
              The smallest piece of wire allowed is 37 nm long: 0.000666 um2 is 18 nm by 37 nm. A via landing
              on this layer brings at least that much metal with it.
            </p>
          ),
        },
        'as-pitch': {
          title: 'Tracks, with an exception',
          body: (
            <p>
              Tracks are {length(m2.pitchNm)} apart, except that the first and last track of a row of cells sit
              45 nm from their neighbours. The comment gives the reason: the power rails of the cells are wide
              wires on this same layer.
            </p>
          ),
          readBy: 'Floorplan, routing',
        },
        'as-eol': {
          title: 'Line ends',
          body: (
            <p>
              An edge shorter than 25 nm is the end of a line and has its own spacing. Side to side, wires may
              be 18 nm apart. End to end, they must be 31 nm apart.
            </p>
          ),
          readBy: 'Routing',
        },
        'as-keepout': {
          title: 'Keep-out at a line end',
          body: (
            <p>
              A box reaching 31 nm ahead of each line end and 12.5 nm to each side. The corner of another shape
              may not come inside it.
            </p>
          ),
          readBy: 'Routing',
        },
        'as-corner': {
          title: 'Corner to corner',
          body: <p>An outer corner must be 20 nm from the next shape, measured from the corner itself.</p>,
        },
        'as-table': {
          title: 'The widths there are',
          body: (
            <p>
              Six widths, from 18 nm to 378 nm in steps of 72 nm, which is two tracks. A wire of any other
              width is an error. The wide ones are for power.
            </p>
          ),
          readBy: 'Routing, power grid',
        },
        'as-way': {
          title: 'On track only',
          body: <p>A wire that runs along the direction of the layer must lie exactly on a track.</p>,
          readBy: 'Routing',
        },
        'as-rect': {
          title: 'Rectangles only',
          body: (
            <p>
              Every shape on the layer is a rectangle. With the statement above it, this is why not one wire
              in the ASAP7 layout of gcd turns within its layer.
            </p>
          ),
          readBy: 'Routing',
        },
        'as-end': {
          title: 'What is not here',
          body: (
            <p>
              The layer ends without a resistance, a capacitance, a current limit or an antenna ratio. On this
              kit those are kept in other files, read by the extraction and timing steps.
            </p>
          ),
        },
      },
    },
  ];
}

const COUNT_SCRIPT = `grep -m 1 DIEAREA results/asap7/gcd/base/6_final.def
grep "Total wire length =\\|Total number of vias" logs/asap7/gcd/base/5_2_route.log | tail -n 2`;

const RULES_SCRIPT = `grep -c "PROPERTY LEF58" platforms/asap7/lef/asap7_tech_1x_201209.lef
grep -c "PROPERTY LEF58" platforms/sky130hd/lef/sky130_fd_sc_hd.tlef
awk '/^LAYER/{l=$2} /LEF58_RECTONLY/{print l}' platforms/asap7/lef/asap7_tech_1x_201209.lef`;

export function ProcessTechFilePage({ completedChapters, onChapterCompleted }: ProcessPageProps) {
  const { data, error } = useProcesses();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  const gate = data?.cells.asap7.gateLengthNm ?? 20;
  return (
    <TopicShell
      topic={PROCESS_TOPIC}
      page={TECH_FILE_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A place and route tool knows nothing about a process until it reads the technology file. This page
          reads what two such files say about one wiring layer each: the lowest metal the router uses on
          SKY130, and the lowest it uses on ASAP7.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="One wiring layer in two technology files"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the two technology files that ship with the open-source flow. Line numbers are those of the real files. Lines not shown are counted, never paraphrased. ASAP7 is a predictive kit from Arizona State University and Arm, and no factory makes it."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <DependsOnThis
            intro="The technology file is part of the process design kit, which a foundry revises many times over the life of a process. Everything below was built against one version of it."
            items={[
              {
                consumer: 'The cell library',
                reads: 'Track pitch, widths and line-end rules, so that every pin of every cell can be reached on a track.',
                rerun: 'A library is built for one version of the rules. A rule change that touches cell pins means a new library release.',
              },
              {
                consumer: 'Floorplan',
                reads: 'Pitch and offset of every layer, to lay down the routing tracks, and the allowed widths for the power grid.',
                rerun: 'When the kit changes a pitch or a width. Rows, tracks and power straps are all drawn from these numbers.',
              },
              {
                consumer: 'Routing',
                reads: 'Every statement of every layer. The router obeys what is in the file and knows nothing else.',
                rerun: 'For any change to the file. A layout routed under old rules has to be checked again under the new ones at the least.',
              },
              {
                consumer: 'Extraction and timing',
                reads: 'Resistance and capacitance of each layer, from this file or from the extraction files that come with it.',
                rerun: 'When those figures are revised. Every delay that includes a wire changes with them.',
              },
              {
                consumer: 'Physical verification',
                reads: 'The complete rule list of the process, of which this file holds only what a router needs.',
                rerun: 'For every release of the rules. A layout that is clean for the router can still fail the complete check.',
              },
              {
                consumer: 'Tools that track runs',
                reads: 'Which version of the kit, and of each library built on it, went into each run.',
                rerun: 'A result is valid for one version. Two runs made with different versions are not comparable until that is known.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something from the last four pages."
            terms={[
              { term: 'Process node', said: '"the node", "7 nm", "advanced node"', meaning: `A generation of manufacturing process. The number is a name and not a measurement: the gates of the 7 nm kit here are ${gate} nm long.` },
              { term: 'Process design kit', said: '"PDK", "the kit"', meaning: 'The files a foundry gives designers for one process: rules, technology files, transistor models. Libraries are built on top of it.' },
              { term: 'Planar transistor', said: '"planar", "bulk"', meaning: 'A transistor whose channel lies flat in the surface of the wafer with the gate on top.' },
              { term: 'Fin transistor', said: '"FinFET", "fins"', meaning: 'A transistor whose channel is a thin upright wall of silicon with the gate over three sides. Width comes in whole fins.' },
              { term: 'Gate-all-around', said: '"GAA", "nanosheet"', meaning: 'A transistor whose channel is a stack of thin sheets, each surrounded by the gate.' },
              { term: 'Gate pitch', said: '"poly pitch", "CPP"', meaning: 'The distance from one gate line to the next. Cell widths are whole multiples of it.' },
              { term: 'Track', said: '"7.5-track library", "on grid"', meaning: 'A line on which the router may put a wire. Also the unit in which cell height is given.' },
              { term: 'Technology file', said: '"tech file", "tech LEF"', meaning: 'The file from which a place and route tool reads the layers of a process and the rules a router must obey.' },
              { term: 'Design rule', said: '"DRC rule", "ground rule"', meaning: 'One condition a layout must meet to be manufacturable, such as a smallest width or a spacing at a line end.' },
              { term: 'Preferred direction', said: '"wrong-way routing", "jog"', meaning: 'The direction wires run on a layer. A wire against it is wrong-way, and on leading processes it is forbidden on the fine layers.' },
              { term: 'End of line', said: '"EOL", "tip to tip"', meaning: 'The short edge at the end of a wire. It has its own spacing rules, stricter than those for the sides.' },
              { term: 'Multi-patterning', said: '"double patterning", "colouring"', meaning: 'Printing one layer with more than one mask because its shapes are too close to print together. Each shape is assigned to a mask.' },
              { term: 'EUV', said: '"EUV layer"', meaning: 'Extreme ultraviolet light of 13.5 nm, used to print the finest layers with fewer masks.' },
            ]}
          />

          <RunItYourself
            summary="Build gcd on ASAP7 and count the rules in both technology files."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the whole flow for gcd on ASAP7. It took about a minute here.',
                code: 'make DESIGN_CONFIG=designs/asap7/gcd/config.mk',
              },
              {
                label: 'Read the size of the finished layout and what the router used.',
                code: COUNT_SCRIPT,
              },
              {
                label: 'Count the newer kind of rule in each technology file, and list the layers that allow only rectangles.',
                code: RULES_SCRIPT,
              },
            ]}
            outro="The die area should end at ( 8889 8889 ), in units of a nanometre: 8.889 um on a side. The router should report 812 um of wire and 3239 vias. The two counts should be 54 for ASAP7 and 2 for SKY130, where both are only labels on the two well layers. The last command should print M2 to M7, one on each line."
          />
        </>
      ) : (
        <LoadingNote error={error} what="technology files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(PROCESS_TOPIC.id, TECH_FILE_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'clean',
            prompt: 'A router finishes with no violations. Is the layout ready to manufacture?',
            options: [
              { id: 'a', label: 'Yes. The router read the technology file, so every rule was obeyed.' },
              { id: 'b', label: 'Not yet. The technology file holds the rules a router needs, and physical verification checks the complete list.' },
              { id: 'c', label: 'Only if the layout uses every wiring layer.' },
            ],
            correctId: 'b',
            explanation:
              'The technology file is a subset written for routers. The complete rules of the process are checked at signoff, and a layout that is clean for the router can still fail there.',
          },
          {
            id: 'version',
            prompt: 'A foundry releases a new version of its kit with a larger line-end spacing on one layer. What is affected?',
            options: [
              { id: 'a', label: 'Nothing that has already been routed.' },
              { id: 'b', label: 'Only designs that have not started yet.' },
              { id: 'c', label: 'Any layout routed under the old rule has to be checked again, and a cell library whose pins depend on that rule may need a new release.' },
            ],
            correctId: 'c',
            explanation:
              'Routing, the library and verification were all built against one version of the rules. A result is valid for that version, which is why runs have to record the kit they used.',
          },
        ]}
      />
    </TopicShell>
  );
}
