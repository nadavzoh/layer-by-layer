import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ProcessGcd, ProcessInfo, ProcessesData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { Code } from '../components/course/format';
import {
  CAPTION,
  Choice,
  HEAD_ROW,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  LabPanel,
  NEXT_LINK,
  NUM,
  StepControls,
  StepPanel,
  Swatch,
  count,
  type StepText,
} from '../components/course/LabParts';
import { GateSections, SECTION_SWATCHES, type GateShape } from '../components/processes/GateSections';
import { NAND_SWATCHES, NandCompare, type NandView } from '../components/processes/NandCompare';
import { DiePair, LAYOUT_SWATCHES } from '../components/processes/LayoutCompare';
import {
  FINS_PAGE,
  PROCESS_TOPIC,
  RULES_PAGE,
  SCALING_PAGE,
  frequency,
  gcdOn,
  length,
  period,
  processInfo,
  times,
  useProcesses,
  type ProcessPageProps,
} from '../components/processes/shared';

/* -------------------------------------------------------------------------- */
/* 01  From planar transistors to fins and beyond                              */
/* -------------------------------------------------------------------------- */

const SHAPES: { id: GateShape; label: string }[] = [
  { id: 'planar', label: 'Planar' },
  { id: 'fin', label: 'Fin' },
  { id: 'sheet', label: 'Nanosheets' },
];

const SHAPE_TEXT: Record<GateShape, StepText> = {
  planar: {
    title: 'The gate lies on top',
    body: (
      <>
        <p>
          This is the transistor of the Transistors topic and of SKY130, cut across the channel so that the current
          flows into the page. The gate lies on the channel and holds its top surface.
        </p>
        <p>
          The silicon below that surface is further from the gate. The shorter the transistor is made, the more
          the drain at its far end decides what happens down there, and current slips through with the gate off.
        </p>
      </>
    ),
    meters: [
      { label: 'Gate holds the channel on', value: '1 side', highlight: true },
      { label: 'A wider transistor is', value: 'A wider strip', detail: 'Any width the rules allow' },
    ],
  },
  fin: {
    title: 'The channel stands up and the gate wraps it',
    body: (
      <>
        <p>
          The channel is a thin wall of silicon standing on the wafer, a fin, and the gate is draped over it. The
          gate holds the top and both faces, and the wall is thin enough that no part of it is far from a face.
        </p>
        <p>
          With the gate back in charge, the transistor can be made shorter and run from a lower supply. A wider
          transistor is no longer a wider strip. It is more fins side by side under one gate.
        </p>
      </>
    ),
    meters: [
      { label: 'Gate holds the channel on', value: '3 sides', highlight: true },
      { label: 'A wider transistor is', value: 'More fins', detail: 'Whole fins only' },
    ],
  },
  sheet: {
    title: 'The gate goes all the way around',
    body: (
      <>
        <p>
          The fin is replaced by thin sheets of silicon stacked above each other, with gate material above, below
          and beside each one. Nothing of the channel is left uncovered. The usual names are gate-all-around and
          nanosheet.
        </p>
        <p>
          Sheets can be drawn wider or narrower, so width is adjustable again within limits, and stacking them
          gives more current from the same footprint. The kit this topic uses has fins, so the pages that follow
          do too.
        </p>
      </>
    ),
    meters: [
      { label: 'Gate holds the channel on', value: '4 sides', highlight: true },
      { label: 'A wider transistor is', value: 'Wider sheets', detail: 'Within a small range' },
    ],
  },
};

function GateLab() {
  const [shape, setShape] = useState<GateShape>('planar');
  return (
    <LabFrame
      title="How much of the channel the gate holds"
      subtitle="Three ways to build one transistor, each cut across the channel"
      provenance="Educational Model"
      provenanceDetail="A diagram. Shapes and proportions are schematic, and no dimension in it is measured or to scale. The thick outline marks the surface of the channel that the gate covers."
    >
      <div className={LAB_TOOLBAR}>
        <Choice label="Transistor shape" options={SHAPES} value={shape} onChange={setShape} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <GateSections
              selected={shape}
              summary="Three cross-sections side by side. Planar: a gate lying on a flat channel. Fin: a gate draped over a thin upright channel, covering its top and both faces. Nanosheets: three thin channels stacked inside a gate that surrounds each of them."
            />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={SECTION_SWATCHES.gate}>Gate</Swatch>
            <Swatch color={SECTION_SWATCHES.channel}>Channel</Swatch>
            <Swatch color={SECTION_SWATCHES.contact} line>
              Surface the gate holds
            </Swatch>
            <Swatch color={SECTION_SWATCHES.oxide}>Insulator</Swatch>
            <Swatch color={SECTION_SWATCHES.silicon}>Silicon wafer</Swatch>
          </div>
        </div>
        <LabPanel kicker={`Shape ${SHAPES.findIndex((s) => s.id === shape) + 1} of ${SHAPES.length}`} text={SHAPE_TEXT[shape]} />
      </div>
    </LabFrame>
  );
}

const NAND_STEPS: { id: NandView; label: string }[] = [
  { id: 'scale', label: 'Same scale' },
  { id: 'enlarged', label: 'Fins and gates' },
  { id: 'widths', label: 'Widths' },
];

function describeNandStep(data: ProcessesData, view: NandView): StepText {
  const p = data.cells.sky130;
  const f = data.cells.asap7;
  const pArea = p.widthUm * p.heightUm;
  const fArea = f.widthUm * f.heightUm;
  const pmos = p.devices.find((d) => d.type === 'pmos') ?? p.devices[0];
  const nmos = p.devices.find((d) => d.type === 'nmos') ?? p.devices[0];
  const most = [...f.library.finsPerStrip].sort((a, b) => b[1] - a[1])[0];

  if (view === 'scale') {
    return {
      title: 'One gate, two processes',
      body: (
        <>
          <p>
            Both cells are a two-input NAND, the gate of the Logic Gates topic. On the left is the SKY130 cell.
            On the right, to the same scale, is the cell of ASAP7, a 7 nm kit published by Arizona State
            University and Arm for teaching and research.
          </p>
          <p>
            No factory makes ASAP7. Its rules are a model of a 7 nm process, written so that tools and courses
            have something to run on. The kits of real processes of this size are confidential, which is why a
            predictive one exists.
          </p>
        </>
      ),
      meters: [
        { label: 'SKY130 cell', value: `${pArea.toFixed(2)} um2`, detail: `${p.widthUm} by ${p.heightUm} um` },
        { label: 'ASAP7 cell', value: `${fArea.toFixed(3)} um2`, detail: `${f.widthUm} by ${f.heightUm} um` },
        { label: 'Area', value: `${times(pArea, fArea)} times smaller`, highlight: true },
        { label: 'Gate length', value: `${f.gateLengthNm} nm`, detail: `${Math.round(pmos.lengthUm * 1000)} nm in SKY130` },
      ],
    };
  }
  if (view === 'enlarged') {
    return {
      title: 'Fins and gates on a grid',
      body: (
        <>
          <p>
            Enlarged ten times, the small cell shows how it is built. The horizontal lines are fins,{' '}
            {f.finPitchNm} nm apart and {f.finWidthNm} nm wide. They are solid where there is active silicon and
            were cut away everywhere else. The vertical bars are gates, {f.gatePitchNm} nm apart, running the
            full height of the cell.
          </p>
          <p>
            A transistor is wherever a gate crosses fins. The two outer gates cross none. Gates are printed as
            an even row of identical lines, so a cell cannot leave a position empty, and every cell is a whole
            number of gate positions wide.
          </p>
        </>
      ),
      meters: [
        { label: 'Fin pitch', value: `${f.finPitchNm} nm`, detail: `${f.layers.fin.length} fin positions in the cell` },
        { label: 'Gate pitch', value: `${f.gatePitchNm} nm`, highlight: true },
        { label: 'Cell width', value: `${Math.round((f.widthUm * 1000) / f.gatePitchNm)} gate pitches`, detail: `${f.realGates.length} of the ${f.layers.gate.length} gates make transistors` },
        { label: 'Cell height', value: `${Math.round(f.heightUm * 1000)} nm`, detail: `${f.layers.fin.length} fin pitches` },
      ],
    };
  }
  return {
    title: 'Width comes in whole fins',
    body: (
      <>
        <p>
          In the SKY130 cell the designer drew the upper transistors {pmos.widthUm.toFixed(2)} um wide and the
          lower ones {nmos.widthUm.toFixed(2)} um. Any width the rules allow was available. In the ASAP7 cell
          the lower strip holds {f.strips[0].fins} fins and the upper strip {f.strips[1].fins}. There is nothing
          between two fins and three.
        </p>
        <p>
          The same holds across both libraries. The transistors of the SKY130 library come in{' '}
          {p.library.widthsUm.length} widths. Every strip of transistors in the ASAP7 library has{' '}
          {f.library.finsPerStrip.map((s) => s[0]).join(', ').replace(/, (\d+)$/, ' or $1')} fins.
        </p>
      </>
    ),
    meters: [
      { label: 'Widths in the SKY130 library', value: `${p.library.widthsUm.length}`, detail: `${count(p.library.transistors)} transistors in ${count(p.library.cells)} cells` },
      { label: 'Sizes in the ASAP7 library', value: `${f.library.finsPerStrip.length}`, detail: `${count(f.library.strips)} strips in ${count(f.library.cells)} cells`, highlight: true },
      { label: 'Most common', value: `${most[0]} fins`, detail: `${count(most[1])} of ${count(f.library.strips)} strips` },
      { label: 'Active width of 3 fins', value: `${Math.round((f.strips[0].box[3] - f.strips[0].box[1]) * 1000)} nm`, detail: 'Drawn height of the strip' },
    ],
  };
}

function NandLab({ data }: { data: ProcessesData }) {
  const [index, setIndex] = useState(0);
  const step = NAND_STEPS[index];
  const p = data.cells.sky130;
  const f = data.cells.asap7;
  const summary: Record<NandView, string> = {
    scale: `Two NAND cells drawn to one scale. The SKY130 cell is ${p.widthUm} by ${p.heightUm} um. The ASAP7 cell beside it is ${f.widthUm} by ${f.heightUm} um, a small rectangle about a tenth as tall.`,
    enlarged: `The SKY130 cell beside the ASAP7 cell enlarged ten times. The ASAP7 cell shows ${f.layers.fin.length} horizontal fin lines and ${f.layers.gate.length} vertical gate lines, with two strips of active silicon.`,
    widths: `The same two cells with transistor widths marked: ${p.devices[0].widthUm} um and ${p.devices[p.devices.length - 1].widthUm} um in SKY130, ${f.strips[1].fins} fins and ${f.strips[0].fins} fins in ASAP7.`,
  };
  return (
    <LabFrame
      title="One NAND gate in two processes"
      subtitle={`${p.name} and ${f.name}`}
      provenance="Flow Output"
      provenanceDetail="Both cells are drawn from the layout files of their public cell libraries: wells, active silicon, gates and fins only, with contacts and metal left out. Dimensions and counts are read from those files and from the libraries' transistor netlists. ASAP7 is a predictive kit: its layouts follow its own rules, and no factory makes them."
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={NAND_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <NandCompare planar={p} fin={f} view={step.id} summary={summary[step.id]} />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={NAND_SWATCHES.silicon}>Active silicon</Swatch>
            <Swatch color={NAND_SWATCHES.gate}>Gate</Swatch>
            <Swatch color={NAND_SWATCHES.well}>N-well</Swatch>
            {step.id !== 'scale' && (
              <Swatch color={NAND_SWATCHES.fin} line>
                Fin
              </Swatch>
            )}
          </div>
        </div>
        <StepPanel index={index} total={NAND_STEPS.length} text={describeNandStep(data, step.id)} />
      </div>
    </LabFrame>
  );
}

/** How often each size of transistor is used across a library. */
function SizeBars({ title, unit, rows }: { title: string; unit: string; rows: { label: string; n: number }[] }) {
  const max = Math.max(...rows.map((r) => r.n));
  return (
    <div className="ds-sheet overflow-hidden">
      <h3 className={CAPTION}>{title}</h3>
      <ul className="px-5 py-3" aria-label={title}>
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[72px_minmax(0,1fr)_56px] items-center gap-3 py-[3px]">
            <span className="font-ds-mono text-[13px] font-bold text-ds-ink">
              {r.label} <span className="font-normal text-ds-muted">{unit}</span>
            </span>
            <span className="h-2.5 rounded-[2px] bg-ds-draft" aria-hidden>
              <span className="block h-full rounded-[2px] bg-ds-mint-deep" style={{ width: `${Math.max(0.5, (r.n / max) * 100)}%` }} />
            </span>
            <span className="text-right font-ds-mono text-[13px] tabular-nums text-ds-ink-body">{count(r.n)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FinFindings({ data }: { data: ProcessesData }) {
  const p = data.cells.sky130;
  const f = data.cells.asap7;
  const sky = gcdOn(data, 'sky130');
  const asap = gcdOn(data, 'asap7');
  const m2 = processInfo(data, 'asap7').tech.layers.find((l) => l.name === 'M2');
  const tracks = m2 ? (f.heightUm * 1000) / m2.pitchNm : 0;
  const widths = [...p.library.widthsUm].sort((a, b) => a[0] - b[0]);
  const changes: { change: string; text: string }[] = [
    {
      change: 'Strength comes in steps',
      text: `A cell designer balancing a gate once widened a transistor by a few percent. Now the choice is ${f.library.finsPerStrip.map((s) => s[0]).join(', ')} fins, and a stronger cell is made by placing more transistors side by side. Libraries grow longer lists of drive strengths to make up for it.`,
    },
    {
      change: 'Everything sits on a grid',
      text: `Gates fall every ${f.gatePitchNm} nm and fins every ${f.finPitchNm} nm, and nothing may be drawn between. Cell widths are counted in gate pitches, which is why the placement site of this library is ${Math.round(f.siteWidthUm * 1000)} nm wide.`,
    },
    {
      change: 'Cell height is counted in tracks',
      text: `The ASAP7 cell is ${Math.round(f.heightUm * 1000)} nm tall, which is ${tracks.toFixed(1)} times the pitch of the lowest routed wires. Libraries are named by that number, and a shorter library means fewer fins per transistor and fewer wires over each cell.`,
    },
    {
      change: 'The supply voltage fell',
      text: `SKY130 logic runs from ${sky.corner.voltageV} V. The typical ASAP7 library is characterized at ${asap.corner.voltageV} V. A gate that holds its channel firmly can switch it with less voltage, and switching energy falls with the square of the voltage.`,
    },
  ];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Why the transistor was stood on its edge</SectionHeading>
        <p className={PROSE}>
          A transistor is a switch, and a switch is only useful if it can be turned off. In a planar transistor
          the gate controls the channel from above. For decades each new process made the channel shorter, which
          made transistors faster and smaller. Below a few tens of nanometres that stopped working: the two ends
          of the channel were so close together that the drain could pull current through the silicon under the
          surface, out of reach of the gate.
        </p>
        <p className={PROSE}>
          That current is leakage. It flows whether the circuit is doing anything or not, and on a chip with
          billions of transistors it adds up to real power. The answer was to change the shape so that the gate
          is close to all of the channel. A fin does that from three sides. It is harder to manufacture than a
          flat transistor, and every process at the leading edge has used it or its successor since the early
          2010s.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What fins change for a designer</SectionHeading>
        <p className={PROSE}>
          Few engineers ever draw a fin. The change reaches everyone else through the cell library, and through
          what the library can no longer offer.
        </p>
        <div className="mt-6 grid max-w-5xl grid-cols-1 items-start gap-5 md:grid-cols-2">
          <SizeBars
            title={`SKY130: ${count(p.library.transistors)} transistors, ${widths.length} widths`}
            unit="um"
            rows={widths.map(([w, n]) => ({ label: w.toFixed(2), n }))}
          />
          <SizeBars
            title={`ASAP7: ${count(f.library.strips)} strips of transistors, ${f.library.finsPerStrip.length} sizes`}
            unit={'fins'}
            rows={f.library.finsPerStrip.map(([fins, n]) => ({ label: `${fins}`, n }))}
          />
        </div>
        <p className="prose-measure mt-3 text-[14px] leading-relaxed text-ds-muted">
          Counted across every cell of each library. For SKY130, each transistor in the library's transistor
          netlist. For ASAP7, each strip of active silicon in the library's layouts, by the fins inside it.
        </p>
        <dl className="mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line">
          {changes.map((c) => (
            <div key={c.change} className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
              <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">{c.change}</dt>
              <dd className="text-[15px] leading-relaxed text-ds-ink-body">{c.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-14">
        <SectionHeading>After fins</SectionHeading>
        <p className={PROSE}>
          Fins ran out of room in their turn. To keep shrinking the cell, libraries went from three fins per
          transistor to two and then towards one, and a one-fin transistor has nothing left to give up. The
          newest processes replace the fin with stacked sheets that the gate surrounds completely. For a user of
          the flow the vocabulary shifts again, from fin counts to sheet widths, and the direction stays the
          same: fewer choices, drawn on a stricter grid, with more of the design decided by the process.
        </p>
        <p className={PROSE}>
          <Link to={`/learn/${PROCESS_TOPIC.id}/${SCALING_PAGE.slug}`} className={NEXT_LINK}>
            Next: one design through the flow at 130 nm and at 7 nm <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function ProcessFinsPage({ completedChapters, onChapterCompleted }: ProcessPageProps) {
  const { data, error } = useProcesses();
  return (
    <TopicShell
      topic={PROCESS_TOPIC}
      page={FINS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Everything so far was built on SKY130, a 130 nm process whose transistors lie flat. The chips in
          today's phones and servers are made on processes many generations newer, with transistors of a
          different shape. This page shows the new shape, and what it took away from the people who design cells.
        </p>
      }
    >
      <GateLab />
      {data ? (
        <>
          <div className="mt-10">
            <NandLab data={data} />
          </div>
          <FinFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="process data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(PROCESS_TOPIC.id, FINS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'why-fin',
            prompt: 'What problem does standing the channel up as a fin solve?',
            options: [
              { id: 'a', label: 'It makes the wires between transistors shorter.' },
              { id: 'b', label: 'It puts the gate on three sides of the channel, so the gate can still turn a very short transistor off.' },
              { id: 'c', label: 'It lets a transistor be drawn at any width.' },
            ],
            correctId: 'b',
            explanation:
              'In a very short planar transistor the drain reaches silicon the gate cannot control, and current leaks with the gate off. Wrapping the gate around a thin channel brings all of it back under the gate.',
          },
          {
            id: 'quantized',
            prompt: 'A cell designer wants a transistor a little stronger than a two-fin one. What are the options?',
            options: [
              { id: 'a', label: 'Draw it 2.3 fins wide.' },
              { id: 'b', label: 'Go to three fins, or add another transistor beside it.' },
              { id: 'c', label: 'Make the gate longer.' },
            ],
            correctId: 'b',
            explanation:
              'Width comes in whole fins. Strength moves in steps, by adding a fin or by placing more transistors side by side, which is one reason libraries offer so many drive strengths of each gate.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  The same design at 130 nm and at 7 nm                                   */
/* -------------------------------------------------------------------------- */

const DIE_STEPS: { id: string; label: string }[] = [
  { id: 'scale', label: 'Same scale' },
  { id: 'enlarged', label: 'Enlarged' },
];

function describeDieStep(sky: ProcessGcd, asap: ProcessGcd, sameScale: boolean): StepText {
  if (sameScale) {
    return {
      title: 'One design, built twice',
      body: (
        <>
          <p>
            <Code>gcd</Code>, the small design from Specification and RTL, went through the same open-source flow
            twice: once with the SKY130 library and technology file, once with those of ASAP7. The RTL and the tools
            are the same in both runs.
          </p>
          <p>
            Both finished layouts are drawn to one scale. The ASAP7 layout is the small square at the lower
            left of its frame.
          </p>
        </>
      ),
      meters: [
        { label: 'SKY130 die', value: `${count(Math.round(sky.dieAreaUm2))} um2`, detail: `${sky.dieUm[0].toFixed(1)} um square` },
        { label: 'ASAP7 die', value: `${asap.dieAreaUm2.toFixed(0)} um2`, detail: `${asap.dieUm[0].toFixed(1)} um square` },
        { label: 'Area', value: `${times(sky.dieAreaUm2, asap.dieAreaUm2)} times smaller`, highlight: true },
        { label: 'Side', value: `${times(sky.dieUm[0], asap.dieUm[0])} times shorter` },
      ],
    };
  }
  return {
    title: 'The same kind of layout',
    body: (
      <>
        <p>
          Enlarged, the small layout is the same kind of thing as the large one: rows of cells with room left
          for wires. Synthesis chose from a different library in each run, so the counts differ a little.
        </p>
        <p>
          Nothing about the flow changed between the two. The stages, the file formats and the reports are the
          ones from the earlier topics. What changed is every number in them.
        </p>
      </>
    ),
    meters: [
      { label: 'Cells, SKY130', value: count(sky.cells), detail: `${count(sky.nets)} nets` },
      { label: 'Cells, ASAP7', value: count(asap.cells), detail: `${count(asap.nets)} nets` },
      { label: 'Area of the cells, SKY130', value: `${count(sky.cellAreaUm2)} um2` },
      { label: 'Area of the cells, ASAP7', value: `${count(asap.cellAreaUm2)} um2`, highlight: true },
    ],
  };
}

function DieLab({ data }: { data: ProcessesData }) {
  const [index, setIndex] = useState(0);
  const sky = gcdOn(data, 'sky130');
  const asap = gcdOn(data, 'asap7');
  const sameScale = index === 0;
  return (
    <LabFrame
      title="gcd at 130 nm and at 7 nm"
      subtitle="The same RTL through the same flow, on two processes"
      provenance="Flow Output"
      provenanceDetail="Both layouts were finished by the open-source flow with the configuration it ships for each process, and both were then timed by the open-source timer with the typical library of their process at 25 C, so that the two are measured alike. Cell positions are read from the finished layouts, with filler cells left out. ASAP7 is a predictive kit that no factory makes."
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={DIE_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <DiePair
              left={sky}
              right={asap}
              sameScale={sameScale}
              names={['SKY130', 'ASAP7']}
              summary={
                sameScale
                  ? `Two square layouts to one scale. SKY130 is ${sky.dieUm[0].toFixed(1)} um across. ASAP7 is ${asap.dieUm[0].toFixed(1)} um across, about a ninth of the side.`
                  : `The two layouts each filling its own frame. Both are rows of cells: ${count(sky.cells)} in SKY130 and ${count(asap.cells)} in ASAP7.`
              }
            />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={LAYOUT_SWATCHES.cell}>Cell</Swatch>
          </div>
        </div>
        <StepPanel index={index} total={DIE_STEPS.length} text={describeDieStep(sky, asap, sameScale)} />
      </div>
    </LabFrame>
  );
}

function LayerTable({ info, layout }: { info: ProcessInfo; layout: ProcessGcd }) {
  return (
    <div className="ds-sheet overflow-x-auto">
      <table className="w-full min-w-[440px] border-collapse text-left">
        <caption className={CAPTION}>{`${info.name}: ${info.tech.layers.length} wiring layers`}</caption>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" className="px-5 py-3 font-bold">Layer</th>
            {['Pitch', 'Width', 'Ohm per um', 'Wire in gcd'].map((h) => (
              <th key={h} scope="col" className="px-4 py-3 text-right font-bold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {info.tech.layers.map((l) => {
            const used = layout.layers.find((x) => x.name === l.name)?.wireUm ?? 0;
            return (
              <tr key={l.name}>
                <th scope="row" className="px-5 py-2.5 font-ds-mono text-[13.5px] font-bold text-ds-ink">
                  {l.name}
                </th>
                <td className={NUM}>{length(l.pitchNm)}</td>
                <td className={NUM}>{length(l.widthNm)}</td>
                <td className={NUM}>{l.ohmPerUm.toFixed(2)}</td>
                <td className={NUM}>{used > 0 ? `${count(Math.round(used))} um` : 'none'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ScalingFindings({ data }: { data: ProcessesData }) {
  const sky = gcdOn(data, 'sky130');
  const asap = gcdOn(data, 'asap7');
  const skyInfo = processInfo(data, 'sky130');
  const asapInfo = processInfo(data, 'asap7');
  const energy = (g: ProcessGcd) => g.powerMw * g.clockNs; // mW x ns = pJ
  const perArea = (g: ProcessGcd) => g.leakageNw / g.dieAreaUm2;
  const lowest = (g: ProcessGcd, info: ProcessInfo) => info.tech.layers.find((l) => (g.layers.find((x) => x.name === l.name)?.wireUm ?? 0) > 0) ?? info.tech.layers[0];
  const skyLow = lowest(sky, skyInfo);
  const asapLow = lowest(asap, asapInfo);
  const skyNet = sky.wireUm / sky.nets;
  const asapNet = asap.wireUm / asap.nets;
  const rows: { what: string; sky: string; asap: string; change: string }[] = [
    { what: 'Supply voltage', sky: `${sky.corner.voltageV} V`, asap: `${asap.corner.voltageV} V`, change: `${times(sky.corner.voltageV, asap.corner.voltageV)} times lower` },
    { what: 'Die area', sky: `${count(Math.round(sky.dieAreaUm2))} um2`, asap: `${asap.dieAreaUm2.toFixed(0)} um2`, change: `${times(sky.dieAreaUm2, asap.dieAreaUm2)} times smaller` },
    {
      what: 'Fastest clock the layout meets',
      sky: `${period(sky.minPeriodNs)} (${frequency(sky.fmaxMhz)})`,
      asap: `${period(asap.minPeriodNs)} (${frequency(asap.fmaxMhz)})`,
      change: `${times(sky.minPeriodNs, asap.minPeriodNs)} times faster`,
    },
    { what: 'Energy per clock cycle', sky: `${energy(sky).toFixed(1)} pJ`, asap: `${energy(asap).toFixed(2)} pJ`, change: `${times(energy(sky), energy(asap))} times less` },
    { what: 'Leakage power', sky: `${sky.leakageNw.toFixed(2)} nW`, asap: `${asap.leakageNw.toFixed(1)} nW`, change: `${times(asap.leakageNw, sky.leakageNw)} times more` },
    { what: 'Wire', sky: `${count(Math.round(sky.wireUm))} um`, asap: `${count(Math.round(asap.wireUm))} um`, change: `${times(sky.wireUm, asap.wireUm)} times less` },
    { what: 'Vias', sky: count(sky.vias), asap: count(asap.vias), change: `${times(asap.vias, sky.vias)} times more` },
  ];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>What the smaller process bought</SectionHeading>
        <p className={PROSE}>
          Three things are expected of a newer process: more logic in the same area, a faster clock, and less
          energy for the same work. The two runs show all three, and by how much.
        </p>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <caption className={CAPTION}>gcd on two processes, both timed with a typical library at 25 C</caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-5 py-3 font-bold">Measure</th>
                {['SKY130', 'ASAP7', 'ASAP7 against SKY130'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 text-right font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {rows.map((r) => (
                <tr key={r.what}>
                  <th scope="row" className="px-5 py-3 text-[14.5px] font-bold text-ds-ink">
                    {r.what}
                  </th>
                  <td className={NUM}>{r.sky}</td>
                  <td className={NUM}>{r.asap}</td>
                  <td className={NUM}>{r.change}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          Energy per cycle is the power the timer reports at the clock each run was given, multiplied by that
          clock period. Most of the gain comes from the supply: switching a wire costs energy in proportion to
          its capacitance and to the square of the voltage, and here the voltage fell{' '}
          {times(sky.corner.voltageV, asap.corner.voltageV)} times while every wire and every gate got smaller.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What did not shrink</SectionHeading>
        <p className={PROSE}>
          Two rows of the table go the wrong way, and a third hides a cost. Each of them is behind a topic of
          its own in chip design.
        </p>
        <dl className="mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line">
          <div className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
            <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">Leakage</dt>
            <dd className="text-[15px] leading-relaxed text-ds-ink-body">
              The small layout leaks {times(asap.leakageNw, sky.leakageNw)} times more in total, from{' '}
              {times(sky.dieAreaUm2, asap.dieAreaUm2)} times less area. Per um2 that is about{' '}
              {count(Math.round(perArea(asap) / perArea(sky) / 100) * 100)} times more. On this design, with the
              clock running, it is still a tiny part of the power. It flows whether the clock runs or not,
              though, so it decides how long an idle chip lasts on a battery. The Low Power topic is largely
              about it.
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
            <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">Wire resistance</dt>
            <dd className="text-[15px] leading-relaxed text-ds-ink-body">
              A wire {length(asapLow.widthNm)} wide has very little metal in it. On {asapLow.name} the flow
              counts {asapLow.ohmPerUm.toFixed(1)} ohm for each um, against {skyLow.ohmPerUm.toFixed(2)} ohm on{' '}
              {skyLow.name} of SKY130. The average net fell from {skyNet.toFixed(1)} um of wire to{' '}
              {asapNet.toFixed(1)} um, and its resistance still rose, from about{' '}
              {Math.round(skyNet * skyLow.ohmPerUm)} ohm to about {Math.round(asapNet * asapLow.ohmPerUm)} ohm.
              Transistors got faster and wires got slower, so more of every path's delay is wire.
            </dd>
          </div>
          <div className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
            <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">Vias</dt>
            <dd className="text-[15px] leading-relaxed text-ds-ink-body">
              Fewer nets, {times(sky.wireUm, asap.wireUm)} times less wire, and more vias: {(asap.vias / asap.nets).toFixed(1)} for each net
              against {(sky.vias / sky.nets).toFixed(1)}. The router was not being careless. The rules of the
              smaller process forced it to change layer far more often, and the next page shows which rules.
            </dd>
          </div>
        </dl>
        <div className="mt-6 grid max-w-5xl grid-cols-1 items-start gap-5 lg:grid-cols-2">
          <LayerTable info={skyInfo} layout={sky} />
          <LayerTable info={asapInfo} layout={asap} />
        </div>
        <p className="prose-measure mt-3 text-[14px] leading-relaxed text-ds-muted">
          Pitch is the distance from one routing track to the next. Resistance is the figure the flow uses to
          estimate a wire before it is routed. Upper layers are wider and resist less in both processes, which
          is why long wires are sent up.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>How far to trust the comparison</SectionHeading>
        <p className={PROSE}>
          Read the ratios as sizes of effect, not as measurements of two factories. ASAP7 is a model of a
          process. The two libraries were drawn by different people with different aims, the flow ships
          different settings for each, and neither layout meets the clock its run was given (
          {period(sky.clockNs)} and {period(asap.clockNs)}), which is why the table gives the fastest clock each
          does meet. Processes in production have also moved several generations past 7 nm. The directions hold
          all the same: far smaller, several times faster, far less energy for each operation, more leakage,
          and wires that have become the hard part.
        </p>
        <p className={PROSE}>
          <Link to={`/learn/${PROCESS_TOPIC.id}/${RULES_PAGE.slug}`} className={NEXT_LINK}>
            Next: the rules that came with the smaller process <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function ProcessScalingPage({ completedChapters, onChapterCompleted }: ProcessPageProps) {
  const { data, error } = useProcesses();
  return (
    <TopicShell
      topic={PROCESS_TOPIC}
      page={SCALING_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A newer process is sold on three promises: smaller, faster, and less power. This page puts one small
          design through the flow on a 130 nm process and on a 7 nm one, and reads off what each promise came
          to, along with the two things that got worse.
        </p>
      }
    >
      {data ? (
        <>
          <DieLab data={data} />
          <ScalingFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="process data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(PROCESS_TOPIC.id, SCALING_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'energy',
            prompt: 'The 7 nm layout uses far less energy for each clock cycle. What contributes most?',
            options: [
              { id: 'a', label: 'It has fewer cells.' },
              { id: 'b', label: 'The supply voltage is much lower and everything being switched is smaller.' },
              { id: 'c', label: 'It leaks less.' },
            ],
            correctId: 'b',
            explanation:
              'Switching energy goes with capacitance and with the square of the supply voltage. Both fell. The cell count barely changed, and leakage went up, not down.',
          },
          {
            id: 'wires',
            prompt: 'Wires in the 7 nm layout are far shorter. Why are they still a growing part of the delay?',
            options: [
              { id: 'a', label: 'Their resistance for each um rose by more than their length fell, while transistors got faster.' },
              { id: 'b', label: 'The router made mistakes on the smaller process.' },
              { id: 'c', label: 'Short wires have more capacitance than long ones.' },
            ],
            correctId: 'a',
            explanation:
              'A wire a few tens of nanometres wide has very little metal in it. The average net here is several times shorter and still has more resistance, and the gates driving it are several times faster than before.',
          },
        ]}
      />
    </TopicShell>
  );
}
