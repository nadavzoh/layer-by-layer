import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { HierarchyData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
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
import { BLOCK_SWATCHES, BlockCanvas, type BlockViewId } from '../components/hierarchy/BlockCanvas';
import { MEMORY_SWATCHES, MemoryScale, PerBitBars, type PerBitRow } from '../components/hierarchy/MemoryCanvas';
import {
  BLOCKS_PAGE,
  BUDGETS_PAGE,
  HIERARCHY_TOPIC,
  MACROS_PAGE,
  duration,
  fileSize,
  mm2,
  times,
  um,
  useHierarchy,
  type HierarchyPageProps,
} from '../components/hierarchy/shared';

/* -------------------------------------------------------------------------- */
/* 01  Why big chips are split into blocks                                     */
/* -------------------------------------------------------------------------- */

const BLOCK_STEPS: { id: BlockViewId; label: string }[] = [
  { id: 'inside', label: 'Inside' },
  { id: 'abstract', label: 'Outline and pins' },
  { id: 'timing', label: 'Timing at the pins' },
];

function describeBlockStep(data: HierarchyData, view: BlockViewId): StepText {
  const b = data.block;
  const full = b.bytes.layout + b.bytes.netlist + b.bytes.parasitics;
  const inputs = b.pins.filter((p) => p.dir === 'in').length;
  const m = b.model;

  if (view === 'inside') {
    return {
      title: 'The block as its own team sees it',
      body: (
        <>
          <p>
            This is the RISC-V core from the earlier topics, finished: every cell in its row, every net routed. The
            team that builds a block works at this level of detail, and so did every page of this course until now.
          </p>
          <p>
            Three files hold it: the netlist, the layout, and the resistance and capacitance of every wire. A team
            that only wants to place this block beside others needs almost none of what is in them.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells', value: count(b.inside.cells), detail: `${count(b.inside.flops)} of them flip-flops` },
        { label: 'Nets', value: count(b.inside.nets) },
        { label: 'Places timing is checked', value: count(b.inside.endpoints) },
        { label: 'Netlist, layout, parasitics', value: fileSize(full), detail: 'Three files', highlight: true },
      ],
    };
  }
  if (view === 'abstract') {
    return {
      title: 'What the level above places and routes to',
      body: (
        <>
          <p>
            To place the block and connect it, the level above needs its outline, the position and layer of each
            pin, and the areas where it may not route. That is the abstract. The cells and wires are gone. In their
            place is one blocked area on each layer the block uses.
          </p>
          <p>
            This block uses every metal layer of the process, so no top-level wire can cross it. The grey bars are
            its power straps on {b.power[0].layer}, kept so that the power grid of the level above can connect to
            them.
          </p>
        </>
      ),
      meters: [
        { label: 'Signal pins', value: count(b.pins.length), detail: `${inputs} inputs, ${b.pins.length - inputs} outputs` },
        { label: 'Outline', value: `${um(b.sizeUm[0], 0)} square` },
        { label: 'Layers blocked', value: `${b.blockedLayers.length}`, detail: `${b.blockedLayers[0]} to ${b.blockedLayers[b.blockedLayers.length - 1]}` },
        { label: 'Abstract', value: fileSize(b.bytes.abstract), detail: `${times(b.bytes.layout, b.bytes.abstract)} times smaller than the layout file`, highlight: true },
      ],
    };
  }
  return {
    title: 'What the level above times against',
    body: (
      <>
        <p>
          A path that crosses a pin is half inside the block and half outside. To check it, the level above needs
          to know when each input is needed and when each output is ready, measured against the clock at the
          block's clock pin. The timing model is a table of exactly that, one entry per pin.
        </p>
        <p>
          The {count(b.inside.flops)} flip-flops and every path between them are not in it. Those were checked by
          the block's own team. One number stands out: the model asks for {m.inputs[0].pin}{' '}
          {m.inputs[0].setupNs.toFixed(2)} ns before the clock edge, on a design with a{' '}
          {data.budgets.designs[0].periodNs} ns clock. Page 3 follows that up.
        </p>
      </>
    ),
    meters: [
      { label: 'Entries in the model', value: count(m.arcs.total), detail: `${count(m.arcs.through)} of them straight through` },
      { label: 'Earliest-needed input', value: `${m.inputs[0].setupNs.toFixed(2)} ns`, detail: `${m.inputs[0].pin}, before the clock edge`, highlight: true },
      { label: 'Latest output', value: `${m.outputs[0].delayNs.toFixed(2)} ns`, detail: `${m.outputs[0].pin}, after the clock edge` },
      { label: 'Timing model', value: fileSize(b.bytes.model) },
    ],
  };
}

function BlockLab({ data }: { data: HierarchyData }) {
  const [index, setIndex] = useState(0);
  const step = BLOCK_STEPS[index];
  const b = data.block;
  const summary: Record<BlockViewId, string> = {
    inside: `Layout of ${b.name}: ${count(b.inside.cells)} cells in rows inside a square outline with pins on its edges.`,
    abstract: `The same outline with the cells removed: ${b.pins.length} pins on the edges, power straps, and the inside marked as blocked for routing.`,
    timing: `The outline with one flip-flop symbol inside and four kinds of arrow: input pin to flip-flop, flip-flop to output pin, input pin straight to output pin, and clock pin to flip-flop.`,
  };
  return (
    <LabFrame
      title="One block, seen from inside and from outside"
      subtitle={`${b.name}, the processor core of this course, treated as a block of a larger chip`}
      provenance="Flow Output"
      provenanceDetail="The layout is the one this course's run of the flow finished. The abstract and the timing model were written from it by the open-source place and route tool, and every count and file size here is read from those files. The arrows in the third step are a diagram of the kinds of entry in the model, not of real paths."
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={BLOCK_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <BlockCanvas block={b} view={step.id} summary={summary[step.id]} />
          </div>
          <div className={LAB_LEGEND}>
            {step.id === 'inside' && <Swatch color={BLOCK_SWATCHES.cell}>Cell</Swatch>}
            <Swatch color={BLOCK_SWATCHES.input} line>
              Input pin
            </Swatch>
            <Swatch color={BLOCK_SWATCHES.output} line>
              Output pin
            </Swatch>
            {step.id === 'abstract' && <Swatch color={BLOCK_SWATCHES.power}>Power strap</Swatch>}
          </div>
        </div>
        <StepPanel index={index} total={BLOCK_STEPS.length} text={describeBlockStep(data, step.id)} />
      </div>
    </LabFrame>
  );
}

const SPLIT_REASONS: { reason: string; text: string }[] = [
  {
    reason: 'Run time and memory',
    text: 'Placement, routing and timing all slow down faster than the design grows. A block is sized so that a run of the flow takes hours or days, not weeks.',
  },
  {
    reason: 'People',
    text: 'Each block has a team that owns it. The teams work at the same time, against boundaries agreed at the start, and do not wait for each other.',
  },
  {
    reason: 'Reuse',
    text: 'A block that appears several times, such as each core of a multi-core processor, is built once and placed several times. Every copy uses the same layout.',
  },
  {
    reason: 'Containment',
    text: 'A late change inside a block stays inside it, as long as the pins and the timing at the pins do not move. Only that block is checked again.',
  },
];

const SPLIT_COSTS: { cost: string; text: string }[] = [
  {
    cost: 'Nothing is optimized across a boundary',
    text: 'A tool working on one block cannot move a cell into the block next door or resize a gate on the other side of a pin. A path that crosses a boundary is cut in two, and each half is optimized without sight of the other.',
  },
  {
    cost: 'Pins are fixed early',
    text: 'Pin positions are part of the agreement between the teams, so they are chosen before either side has a layout. A badly placed pin costs wire on both sides for the rest of the project.',
  },
  {
    cost: 'Abstracts are cautious',
    text: 'The abstract above blocks the whole area on every layer the block uses, including gaps a wire could have passed through. Simple and safe is preferred to exact.',
  },
  {
    cost: 'Models go stale',
    text: 'Every change inside a block that moves the timing at a pin calls for a new model, and for the level above to be timed again. A top-level run made with last week\'s model checks last week\'s block.',
  },
];

function BlockFindings({ data }: { data: HierarchyData }) {
  const small = data.runtime[1];
  const large = data.runtime[data.runtime.length - 1];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Why chips are split</SectionHeading>
        <p className={PROSE}>
          Every design in this course went through the flow in one piece. The table shows what that took on the
          machine the course was built on. From {small.name} to {large.name} the design grew{' '}
          {Math.round(large.cells / small.cells)} times and the run {Math.round(large.flowSeconds / small.flowSeconds)}{' '}
          times, most of it in routing. A large chip holds billions of transistors. No tool places and
          routes that in one run, and no project could wait for it if one did.
        </p>
        <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <caption className={CAPTION}>One run of the flow, three sizes of design</caption>
            <thead>
              <tr className={HEAD_ROW}>
                <th scope="col" className="px-5 py-3 font-bold">Design</th>
                {['Cells', 'Whole flow', 'Routing alone', 'Peak memory'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 text-right font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {data.runtime.map((r) => (
                <tr key={r.design}>
                  <th scope="row" className="px-5 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">
                    {r.name}
                  </th>
                  <td className={NUM}>{count(r.cells)}</td>
                  <td className={NUM}>{duration(r.flowSeconds)}</td>
                  <td className={NUM}>{duration(r.routeSeconds)}</td>
                  <td className={NUM}>{count(r.peakMemoryMb)} MB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          So a chip is cut into blocks, each small enough to build the way these designs were built, and then
          assembled from their abstracts. The level that does the assembling is called the top level, and it may
          itself be a block of something larger. Run time is the first reason for the split. There are three more.
        </p>
        <dl className="mt-6 grid max-w-5xl grid-cols-1 gap-4 md:grid-cols-2">
          {SPLIT_REASONS.map((r) => (
            <div key={r.reason} className="ds-sheet p-5">
              <dt className="text-[16px] font-bold text-ds-ink">{r.reason}</dt>
              <dd className="mt-1.5 text-[15px] leading-relaxed text-ds-ink-body">{r.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-14">
        <SectionHeading>What the split costs</SectionHeading>
        <p className={PROSE}>
          A boundary is a wall that the tools cannot see through. Everything that makes a block easy to hand over
          also hides something from one side or the other.
        </p>
        <dl className="mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line">
          {SPLIT_COSTS.map((c) => (
            <div key={c.cost} className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
              <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">{c.cost}</dt>
              <dd className="text-[15px] leading-relaxed text-ds-ink-body">{c.text}</dd>
            </div>
          ))}
        </dl>
        <p className={PROSE}>
          For this reason the last timing runs before a chip is released often put the real netlist and wires of
          each block back in place of its model, at least for the paths that cross a boundary. The model is what
          makes daily work possible. It is not the last word.
        </p>
        <p className={PROSE}>
          <Link to={`/learn/${HIERARCHY_TOPIC.id}/${MACROS_PAGE.slug}`} className={NEXT_LINK}>
            Next: blocks that arrive already built, memories above all <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function HierarchyBlocksPage({ completedChapters, onChapterCompleted }: HierarchyPageProps) {
  const { data, error } = useHierarchy();
  return (
    <TopicShell
      topic={HIERARCHY_TOPIC}
      page={BLOCKS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Every design so far was built in one piece: one netlist, one placement, one run of the router. No large
          chip is built that way. It is cut into blocks, each built by its own team, and assembled from simplified
          views of them. This page takes a finished design and shows what is left of it when it becomes a block.
        </p>
      }
    >
      {data ? (
        <>
          <BlockLab data={data} />
          <BlockFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="block data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(HIERARCHY_TOPIC.id, BLOCKS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'abstract',
            prompt: 'A top-level team places a finished block and routes wires to it. Which description of the block do they load?',
            options: [
              { id: 'a', label: 'Its complete layout, so that the router can see every wire inside.' },
              { id: 'b', label: 'Its abstract: the outline, the pins with their layers, and the areas blocked for routing.' },
              { id: 'c', label: 'Its RTL, which is placed and routed again together with the rest of the chip.' },
            ],
            correctId: 'b',
            explanation:
              'The abstract is all that placement and routing at the level above need, and it is a small fraction of the size of the layout. What is inside the block was finished and checked by its own team.',
          },
          {
            id: 'stale',
            prompt: 'A block team swaps a few cells on a path that ends at an output pin. The pins do not move. What does the top level need?',
            options: [
              { id: 'a', label: 'Nothing. The abstract is unchanged, so the block looks the same from outside.' },
              { id: 'b', label: 'A new timing model, because the time at which that output is ready has changed.' },
              { id: 'c', label: 'A new floorplan, because the block now has a different outline.' },
            ],
            correctId: 'b',
            explanation:
              'The abstract describes shape and pins and is indeed unchanged. The timing model describes when each pin is needed or ready, and that did change. Paths at the top level that start from this output have to be timed again.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  Memories and other pre-built blocks                                     */
/* -------------------------------------------------------------------------- */

type MemoryStepId = 'macro' | 'flops' | 'perbit';

const MEMORY_STEPS: { id: MemoryStepId; label: string }[] = [
  { id: 'macro', label: 'The macro' },
  { id: 'flops', label: 'From flip-flops' },
  { id: 'perbit', label: 'Area per bit' },
];

function comparedMacro(data: HierarchyData) {
  return data.memory.macros.find((m) => m.name === data.memory.compare.macro) ?? data.memory.macros[0];
}

function describeMemoryStep(data: HierarchyData, id: MemoryStepId): StepText {
  const mem = data.memory;
  const macro = comparedMacro(data);
  const f = mem.compare.flops;
  const [refW, refH] = mem.reference.sizeUm;
  const smallest = mem.macros[0];
  const largest = mem.macros[mem.macros.length - 1];

  if (id === 'macro') {
    return {
      title: 'A memory that arrives finished',
      body: (
        <>
          <p>
            This memory holds {macro.words} words of {macro.wordBits} bits, two kilobytes. It was not placed and
            routed by a flow. A generator called a memory compiler drew it, transistor by transistor, from a few
            lines of configuration: word size, word count, number of ports. The design that uses it sees one
            very large cell.
          </p>
          <p>
            Two kilobytes take {times(macro.areaUm2, refW * refH)} times the area of the whole {mem.reference.name}{' '}
            core. On many chips memory takes more area than anything else, which is why it gets a generator of
            its own.
          </p>
        </>
      ),
      meters: [
        { label: 'Bits stored', value: count(macro.bits), detail: `${macro.words} words of ${macro.wordBits}` },
        { label: 'Size', value: `${macro.widthUm.toFixed(0)} x ${macro.heightUm.toFixed(0)} um` },
        { label: 'Area', value: mm2(macro.areaUm2), highlight: true },
        { label: 'Pins', value: count(macro.pins), detail: 'Two ports, one of them read only' },
      ],
    };
  }
  if (id === 'flops') {
    return {
      title: 'The same memory, left to synthesis',
      body: (
        <>
          <p>
            Written as an array in RTL and given to synthesis, the same memory becomes one flip-flop per bit, a
            tree of multiplexers to pick the word being read, and the logic that picks the word being written.
            The cells alone cover {times(f.areaUm2, macro.areaUm2)} times the area of the macro.
          </p>
          <p>
            Cells cannot be packed solid, since the wires between them need room. In rows filled to{' '}
            {mem.compare.utilizationPct}%, as the {mem.reference.name} core was placed, this version would need
            the dashed square. That figure is an estimate. This version was synthesized and never placed.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells', value: count(f.cells), detail: `${count(f.flops.cells)} flip-flops, ${count(f.muxes.cells)} multiplexers` },
        { label: 'Time in synthesis', value: duration(f.synthSeconds) },
        { label: 'Cell area', value: mm2(f.areaUm2), detail: `${times(f.areaUm2, macro.areaUm2)} times the macro`, highlight: true },
        { label: `In rows ${mem.compare.utilizationPct}% full`, value: mm2(mem.compare.flopFootprintUm2), detail: `${times(mem.compare.flopFootprintUm2, macro.areaUm2)} times the macro. An estimate` },
      ],
    };
  }
  return {
    title: 'Bigger memories are cheaper per bit',
    body: (
      <>
        <p>
          Four macros from the same generator, from {count(smallest.bits)} to {count(largest.bits)} bits. The area
          for each bit falls from {smallest.um2PerBit.toFixed(1)} to {largest.um2PerBit.toFixed(1)} um2 as the
          memory grows, because the circuits around the array of bits are shared by more of them.
        </p>
        <p>
          The same effect in reverse explains why very small memories are left as flip-flops: below some size
          the circuits around the array cost more than they save. These open-source macros are also far from
          the densest a process can offer. Commercial memory compilers do considerably better.
        </p>
      </>
    ),
    meters: [
      { label: 'Smallest macro', value: `${smallest.um2PerBit.toFixed(1)} um2 a bit`, detail: `${count(smallest.bits)} bits` },
      { label: 'Largest macro', value: `${largest.um2PerBit.toFixed(1)} um2 a bit`, detail: `${count(largest.bits)} bits`, highlight: true },
      { label: 'Flip-flops, cells alone', value: `${(f.areaUm2 / macro.bits).toFixed(1)} um2 a bit` },
      { label: 'One flip-flop cell', value: `${(f.flops.areaUm2 / f.flops.cells).toFixed(1)} um2`, detail: 'Before any logic to reach it' },
    ],
  };
}

function MemoryLab({ data }: { data: HierarchyData }) {
  const [index, setIndex] = useState(0);
  const step = MEMORY_STEPS[index];
  const mem = data.memory;
  const macro = comparedMacro(data);
  const f = mem.compare.flops;
  const rows: PerBitRow[] = [
    ...mem.macros.map((m) => ({
      label: `Macro, ${m.words} words of ${m.wordBits} bits`,
      detail: `${count(m.bits)} bits in ${mm2(m.areaUm2)}`,
      um2PerBit: m.um2PerBit,
    })),
    {
      label: 'Flip-flops, cells alone',
      detail: `${count(macro.bits)} bits in ${mm2(f.areaUm2)}`,
      um2PerBit: f.areaUm2 / macro.bits,
      gapBefore: true,
    },
    {
      label: `Flip-flops, rows ${mem.compare.utilizationPct}% full`,
      detail: `${count(macro.bits)} bits in ${mm2(mem.compare.flopFootprintUm2)}, estimated`,
      um2PerBit: mem.compare.flopFootprintUm2 / macro.bits,
    },
  ];
  const scaleSummary =
    step.id === 'macro'
      ? `A memory macro of ${macro.widthUm.toFixed(0)} by ${macro.heightUm.toFixed(0)} um drawn to scale above the ${mem.reference.name} core, which is a third of its area.`
      : `The memory macro and the ${mem.reference.name} core beside two squares for the flip-flop version: its cell area, ${times(f.areaUm2, macro.areaUm2)} times the macro, inside the area it would need when placed, ${times(mem.compare.flopFootprintUm2, macro.areaUm2)} times the macro.`;
  return (
    <LabFrame
      title="The same memory, two ways"
      subtitle={`${macro.words} words of ${macro.wordBits} bits in SKY130, as a generated macro and as flip-flops`}
      provenance="Flow Output"
      provenanceDetail="The macros were generated by OpenRAM, an open-source memory compiler, and ship with the open-source flow. Their sizes are read from their abstracts. The flip-flop version was written for this course with the same ports and synthesized with the flow's own script. Its cell counts and cell area are from the synthesized netlist. It was not placed, so its footprint is its cell area divided by the utilization the processor core was placed at, an estimate."
    >
      <div className={LAB_TOOLBAR}>
        <StepControls steps={MEMORY_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="overflow-x-auto">
            {step.id === 'perbit' ? (
              <PerBitBars rows={rows} summary={`Bar chart of area per stored bit: ${rows.map((r) => `${r.label} ${r.um2PerBit.toFixed(1)} um2`).join('; ')}.`} />
            ) : (
              <MemoryScale memory={mem} showFlops={step.id === 'flops'} summary={scaleSummary} />
            )}
          </div>
          {step.id !== 'perbit' && (
            <div className={LAB_LEGEND}>
              <Swatch color={MEMORY_SWATCHES.macro}>Memory macro</Swatch>
              <Swatch color={MEMORY_SWATCHES.reference}>Processor core, as placed</Swatch>
              {step.id === 'flops' && <Swatch color={MEMORY_SWATCHES.cells}>Flip-flop version, cells</Swatch>}
              {step.id === 'flops' && (
                <Swatch color={MEMORY_SWATCHES.reference} dashed>
                  Flip-flop version, placed (estimate)
                </Swatch>
              )}
            </div>
          )}
        </div>
        <StepPanel index={index} total={MEMORY_STEPS.length} text={describeMemoryStep(data, step.id)} />
      </div>
    </LabFrame>
  );
}

function macroViews(data: HierarchyData): { view: string; file: string; bytes: number; reader: string }[] {
  const b = comparedMacro(data).bytes;
  return [
    { view: 'Abstract', file: 'LEF', bytes: b.lef, reader: 'Floorplanning, placement and routing: the outline, the pins, the blocked areas.' },
    { view: 'Timing and power', file: 'Liberty', bytes: b.lib, reader: 'Synthesis and every timing run: when each pin is needed or ready, and what the macro draws.' },
    { view: 'Behaviour', file: 'Verilog', bytes: b.v, reader: 'Simulation: a few lines that act like the memory, with no transistors in them.' },
    { view: 'Transistor netlist', file: 'SPICE', bytes: b.sp, reader: 'The check that the final layout matches the circuit, and circuit simulation.' },
    { view: 'Full layout', file: 'GDSII', bytes: b.gds, reader: 'The very end: merged into the layout sent to manufacturing, and read by physical verification.' },
  ];
}

const MACRO_DEMANDS: { demand: string; text: string }[] = [
  {
    demand: 'A fixed shape',
    text: 'A block of cells can be made taller or wider to fit. A macro cannot. Floorplanning starts with the macros for this reason: they are placed first, usually along the edges, and the cells get the room that is left.',
  },
  {
    demand: 'Pins where the generator put them',
    text: 'Every wire to the macro has to reach one edge of it. A macro turned the wrong way sends all its wires around itself.',
  },
  {
    demand: 'Room around it',
    text: 'A margin is kept clear of cells around each macro, and channels are left between neighbouring macros, so that the router can reach the pins and the power grid can connect.',
  },
  {
    demand: 'Its own timing',
    text: 'A memory has a clock pin and is timed like a very large flip-flop: addresses and data must arrive before the clock edge, and the word that was read appears some time after it.',
  },
];

function MemoryFindings({ data }: { data: HierarchyData }) {
  const macro = comparedMacro(data);
  const free = ['met1', 'met2', 'met3', 'met4', 'met5'].filter((l) => !macro.blockedLayers.includes(l));
  const t = data.memory.timing;
  return (
    <>
      <section className="mt-14">
        <SectionHeading>What is inside</SectionHeading>
        <p className={PROSE}>
          Most of a memory is an array of bit cells, one per bit, each made of six to eight transistors where a
          flip-flop needs several times as many. A bit cell is drawn by hand and breaks layout rules that
          ordinary cells must keep, with the foundry's approval, because it will be repeated millions of times.
          Around the array sit the circuits that the bits share: a decoder that turns an address into one
          selected row, amplifiers that sense the small signal a bit cell produces, drivers that overwrite a
          cell, and a control block that times the sequence.
        </p>
        <p className={PROSE}>
          None of this is built from standard cells, and none of it goes through synthesis, placement or
          routing. A flow that meets a large memory in the RTL is expected to swap in a macro. The open-source
          flow used in this course stops with an error when synthesis would turn more than 4,096 bits of
          memory into flip-flops, and had to be told to continue for the comparison above.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What arrives with a macro</SectionHeading>
        <p className={PROSE}>
          A macro is a set of files, one for each tool that has to deal with it. These are the files of the{' '}
          {macro.words} by {macro.wordBits} memory above. Each is a view of the same thing, and they are only
          useful if they agree.
        </p>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <caption className="sr-only">The five files of a memory macro, their sizes and which step reads each</caption>
            <thead>
              <tr className={`${HEAD_ROW} bg-ds-draft`}>
                <th scope="col" className="px-5 py-3 font-bold">View</th>
                <th scope="col" className="px-5 py-3 font-bold">Format</th>
                <th scope="col" className="px-4 py-3 text-right font-bold">Size</th>
                <th scope="col" className="px-5 py-3 font-bold">Read by</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {macroViews(data).map((v) => (
                <tr key={v.file} className="align-top">
                  <th scope="row" className="w-[20%] px-5 py-4 text-[15px] font-bold leading-snug text-ds-ink">
                    {v.view}
                  </th>
                  <td className="w-[12%] px-5 py-4 font-ds-mono text-[13.5px] text-ds-ink">{v.file}</td>
                  <td className={`${NUM} w-[12%] !py-4`}>{fileSize(v.bytes)}</td>
                  <td className="px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">{v.reader}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          The abstract is the largest file here, which is the opposite of the previous page. This generator
          lists every wire inside the macro as its own blocked rectangle, {count(macro.blockedShapes)} of them,
          where the abstract of the processor core merged them into one per layer. Both are legal. Tools that
          read abstracts have to cope with either.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What a macro asks of the layout around it</SectionHeading>
        <dl className="mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line">
          {MACRO_DEMANDS.map((d) => (
            <div key={d.demand} className="grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]">
              <dt className="text-[15.5px] font-bold leading-snug text-ds-ink">{d.demand}</dt>
              <dd className="text-[15px] leading-relaxed text-ds-ink-body">{d.text}</dd>
            </div>
          ))}
        </dl>
        <p className={PROSE}>
          The timing file of this macro asks for its inputs {t.setupNs.toFixed(3)} ns before the clock edge and
          promises the word that was read between {t.outputNs[0].toFixed(2)} and {t.outputNs[1].toFixed(2)} ns
          after the {t.outputEdge} edge. Its abstract blocks {macro.blockedLayers[0]} to{' '}
          {macro.blockedLayers[macro.blockedLayers.length - 1]} and leaves {free.join(' and ')} free, so
          top-level wires and the power grid can pass over it.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Other blocks that arrive built</SectionHeading>
        <p className={PROSE}>
          Memories are the most numerous macros. The others are mostly analog: the circuit that generates the
          clock, the cells that drive the pins of the package, converters between analog and digital signals.
          They are designed at transistor level by other teams or bought from other companies, and they come
          with the same set of views.
        </p>
        <p className={PROSE}>
          A purchased design is called IP, for intellectual property. Hard IP arrives as a finished layout, like
          the memory above, and works in one process only. Soft IP arrives as RTL and goes through the buyer's
          own flow like any other block. A processor core can be bought either way.
        </p>
        <p className={PROSE}>
          <Link to={`/learn/${HIERARCHY_TOPIC.id}/${BUDGETS_PAGE.slug}`} className={NEXT_LINK}>
            Next: how two teams share one clock period across a boundary <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function HierarchyMacrosPage({ completedChapters, onChapterCompleted }: HierarchyPageProps) {
  const { data, error } = useHierarchy();
  return (
    <TopicShell
      topic={HIERARCHY_TOPIC}
      page={MACROS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Some blocks are never placed and routed by the project that uses them. They arrive finished, and the
          flow treats each one as a single very large cell with an outline, pins and a timing model. Memories
          are by far the most common. This page builds one memory twice to show why they are made this way.
        </p>
      }
    >
      {data ? (
        <>
          <MemoryLab data={data} />
          <MemoryFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="memory data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(HIERARCHY_TOPIC.id, MACROS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'why-macro',
            prompt: 'Why is a memory of a few thousand bits delivered as a macro and not synthesized from flip-flops?',
            options: [
              { id: 'a', label: 'Synthesis cannot describe a memory with flip-flops.' },
              { id: 'b', label: 'A bit cell is far smaller than a flip-flop, and the circuits to reach the bits are shared by the whole array.' },
              { id: 'c', label: 'A macro needs no timing check, which saves effort at signoff.' },
            ],
            correctId: 'b',
            explanation:
              'Synthesis can build the memory from flip-flops, and the lab did. It came out at about twice the area in cells alone, and by estimate about four times once placed. A macro is timed like everything else, through its timing file.',
          },
          {
            id: 'views',
            prompt: 'A memory is regenerated with a different word count, but only the new timing file reaches the team. What goes wrong first?',
            options: [
              { id: 'a', label: 'Nothing, since timing is the only view that matters before tapeout.' },
              { id: 'b', label: 'Placement and routing still use the old abstract, with the old outline and pin positions.' },
              { id: 'c', label: 'The flow regenerates the missing views from the timing file.' },
            ],
            correctId: 'b',
            explanation:
              'Each tool reads its own view, and no tool derives one from another. A macro whose views come from different generations is a common and avoidable source of late surprises.',
          },
        ]}
      />
    </TopicShell>
  );
}
