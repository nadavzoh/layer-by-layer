import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { AdderVariant, SynthesisDesignData, SynthesisStage, SynthesisStageId } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import {
  MAPPING_PAGE,
  NETLIST_PAGE,
  STAGES_PAGE,
  SYNTHESIS_TOPIC,
  cellKind,
  shortCell,
  um2,
  useSynthesisDesign,
  type CellKind,
  type SynthesisPageProps,
} from '../components/synthesis/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';

/* -------------------------------------------------------------------------- */
/* 01  From code to gates, in five steps                                       */
/* -------------------------------------------------------------------------- */

const STAGE_LABELS: Record<SynthesisStageId, string> = {
  elaborated: 'Read',
  word: 'Operators merged',
  gates: 'Generic gates',
  adders: 'Adders and flip-flops',
  mapped: 'Mapped',
};

/** Which lines of the tool's output to point at in each stage. An instance is marked through its closing bracket. */
const STAGE_MARKS: Record<SynthesisStageId, RegExp> = {
  elaborated: /^\s+assign .* \+ /,
  word: /^\s+\\\$alu/,
  gates: /^\s+assign sum_ext\[\d\] = .* \^ /,
  adders: /^\s+sky130_fd_sc_hd__(fa|ha)_1 /,
  mapped: /^\s+sky130_fd_sc_hd__(?!fa_|ha_|dfrtp_)/,
};

const KIND_TITLES: Record<CellKind, string> = {
  word: 'Word-level operators',
  generic: 'Generic gates',
  library: 'SKY130 library cells',
};

const KIND_NOUNS: Record<CellKind, string> = {
  word: 'word-level operators',
  generic: 'generic gates',
  library: 'library cells',
};

const CELL_NOTES: Record<string, string> = {
  $adff: 'Register with reset, one or more bits wide',
  $add: 'Adder',
  $alu: 'Adder with a carry input',
  $xor: 'XOR of two values, bit by bit',
  $or: 'OR of two values, bit by bit',
  $mux: 'Selector between two values',
  $_DFF_PN0_: 'One-bit flip-flop, reset to 0 while its reset pin is low',
  $_AND_: 'AND gate',
  $_OR_: 'OR gate',
  $_XOR_: 'XOR gate',
  $_MUX_: 'Two-way selector',
  $_NOT_: 'Inverter',
  dfrtp_1: 'Flip-flop with reset',
  fa_1: 'Full adder: adds three bits',
  ha_1: 'Half adder: adds two bits',
  a21o_1: '(A1 AND A2) OR B1',
  a21oi_1: 'NOT ((A1 AND A2) OR B1)',
  a21oi_2: 'The same function as a21oi_1, with twice the drive',
  inv_1: 'Inverter',
  nand2_1: 'NAND',
  nand2b_1: 'NAND with one input inverted',
  nor3b_1: 'Three-input NOR with one input inverted',
  xnor2_1: 'XNOR',
  xor2_1: 'XOR',
};

function countWhere(stage: SynthesisStage, test: (type: string) => boolean): number {
  return stage.cells.filter((c) => test(c.type)).reduce((sum, c) => sum + c.count, 0);
}

function countOf(stage: SynthesisStage, type: string): number {
  return countWhere(stage, (t) => shortCell(t) === type);
}

const isMappedLogic = (type: string) => cellKind(type) === 'library' && !/^(fa|ha|dfrtp)_/.test(shortCell(type));

function describeStage(stage: SynthesisStage): { title: string; body: ReactNode; look: string } {
  const generic = countWhere(stage, (t) => cellKind(t) === 'generic' && !t.includes('DFF'));
  switch (stage.id) {
    case 'elaborated':
      return {
        title: 'The Verilog, read as hardware',
        body: (
          <>
            <p>
              The tool has parsed the source and worked out what each statement asks for. The design is now{' '}
              {stage.total} parts, most of them several bits wide: {countOf(stage, '$adff')} registers,{' '}
              {countOf(stage, '$add')} adders, and the handful of operators that make up the rest of the logic.
            </p>
            <p>
              No gate has been chosen and no library has been consulted. This form would be the same for any
              manufacturing process.
            </p>
          </>
        ),
        look: 'The marked lines are the a + b + op of the source, read as two additions with one feeding the other.',
      };
    case 'word':
      return {
        title: 'Simplified while still arithmetic',
        body: (
          <>
            <p>
              Before thinking about gates, the tool looks for savings among whole operators, where they are easiest
              to see. It found one. Adding a single bit to a sum is what the carry input of an adder is for, so the
              two adders became one unit with op_r wired to its carry input.
            </p>
            <p>
              The design is down to {stage.total} parts, and the second adder will never be built.
            </p>
          </>
        ),
        look: 'The marked unit, written $alu, is the merged adder. A and B are the two registers, and CI is the carry input.',
      };
    case 'gates':
      return {
        title: 'Every operator becomes one-bit gates',
        body: (
          <>
            <p>
              Each operator is replaced by a known recipe of one-bit gates: AND, OR, XOR, and two-way selectors,{' '}
              {generic} gates in all. The registers are split into {countOf(stage, '$_DFF_PN0_')} one-bit flip-flops.
            </p>
            <p>
              These gates are still abstract. They have no size, no delay, and no manufacturer. Tools call them
              generic or technology-independent gates.
            </p>
          </>
        ),
        look: 'The marked lines are the sum, now one XOR gate per bit. The carries are separate gates elsewhere in the file.',
      };
    case 'adders':
      return {
        title: 'Adders and flip-flops are matched first',
        body: (
          <>
            <p>
              Two kinds of structure go to the library ahead of everything else. The tool searches the gates for
              groups that produce a sum and a carry, and swaps each for one of the library's adder cells:{' '}
              {countOf(stage, 'fa_1')} full adders and {countOf(stage, 'ha_1')} half adders.
            </p>
            <p>
              Each flip-flop is matched to a library flip-flop with the same behaviour, here dfrtp_1: rising clock
              edge, reset while a pin is low. {generic} generic gates are left.
            </p>
          </>
        ),
        look: 'The marked instances are the first real cells, each named with the sky130_fd_sc_hd__ prefix of the library from the previous topic.',
      };
    default:
      return {
        title: 'The remaining logic is mapped',
        body: (
          <>
            <p>
              The last generic gates are handed to the mapper, which rebuilds them out of library cells. It used{' '}
              {countWhere(stage, isMappedLogic)} cells of {stage.cells.filter((c) => isMappedLogic(c.type)).length}{' '}
              types. Several do the work of two or three generic gates at once: a21o_1 is an AND feeding an OR, in
              one cell.
            </p>
            <p>
              This is the netlist: {stage.total} instances of SKY130 cells, the wires between them, and nothing
              else.
            </p>
          </>
        ),
        look: 'The marked instances are the cells the mapper chose, simply numbered. The flip-flops further down kept names built from the registers in the source.',
      };
  }
}

/** Line indices to mark: every line matching the pattern, and for an instance, on to its closing bracket. */
function markedLines(lines: string[], pattern: RegExp): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < lines.length; i++) {
    if (!pattern.test(lines[i])) continue;
    out.add(i);
    if (!lines[i].trimEnd().endsWith('(')) continue;
    while (i + 1 < lines.length && !/^\s*\);/.test(lines[i])) {
      i += 1;
      out.add(i);
    }
  }
  return out;
}

function StageLab({ design }: { design: SynthesisDesignData }) {
  const { stages, flowCheck } = design;
  const [index, setIndex] = useState(0);
  const stage = stages[index];
  const lines = useMemo(() => stage.verilog.replace(/\n$/, '').split('\n'), [stage]);
  const marked = useMemo(() => markedLines(lines, STAGE_MARKS[stage.id]), [lines, stage.id]);
  const text = describeStage(stage);
  const kinds: CellKind[] = ['word', 'generic', 'library'];

  // Bring the first marked line into view inside the pane, without moving the page.
  const paneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    const first = pane.querySelector<HTMLElement>('[data-marked="true"]');
    pane.scrollTop = first ? Math.max(0, first.offsetTop - 96) : 0;
  }, [stage.id]);

  return (
    <LabFrame
      title="Synthesis, paused five times"
      subtitle={`micro_pipe on its way from Verilog to ${flowCheck.cells} SKY130 cells`}
      provenance="Flow Output"
      provenanceDetail={`The flow runs synthesis in one go and keeps only the result. For this page its recipe, the same passes in the same order, was run again with ${design.tool.replace(/\+.*$/, '')} on the flow's own starting file, pausing between passes to write the design out. The last pause was checked against the flow's report cell type by cell type: ${flowCheck.cells} cells, ${flowCheck.areaUm2.toFixed(3)} um2. The text in the pane is the tool's own output at each pause, with source-location attributes left out.`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <div className="flex gap-2.5">
          <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            Previous step
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-compact ds-btn-primary"
            disabled={index === stages.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            Next step
          </button>
        </div>
        <ol className="flex flex-wrap gap-1.5" aria-label="Jump to a step">
          {stages.map((s, i) => (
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
                <span className="font-ds-mono font-bold">{i + 1}</span> {STAGE_LABELS[s.id]}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col border-b-[1.5px] border-ds-line xl:border-b-0 xl:border-r-[1.5px]">
          <p className="border-b-[1.5px] border-ds-line px-5 py-2.5 text-[13.5px] leading-snug text-ds-muted">
            <span className="font-semibold text-ds-ink">The design at this step, </span>
            written out by the tool as Verilog, {lines.length} lines. {text.look}
          </p>
          <div
            ref={paneRef}
            className="relative max-h-[560px] overflow-auto py-3 xl:max-h-none xl:min-h-[460px] xl:flex-1 xl:basis-0"
            tabIndex={0}
            role="group"
            aria-label={`micro_pipe after step ${index + 1}, ${STAGE_LABELS[stage.id]}`}
          >
            <div className="min-w-max font-ds-mono text-[12.5px] leading-[1.65]">
              {lines.map((line, i) => (
                <div key={i} data-marked={marked.has(i)} className={`flex px-2 ${marked.has(i) ? 'bg-ds-mint-tint' : ''}`}>
                  <span className="w-[52px] shrink-0 select-none pr-3 text-right text-ds-muted" aria-hidden>
                    {i + 1}
                  </span>
                  <code className="whitespace-pre text-ds-ink">{line || ' '}</code>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4 bg-ds-draft p-5" aria-live="polite">
          <div>
            <p className="font-ds-mono text-xs font-bold text-ds-muted">
              Step {index + 1} of {stages.length}
            </p>
            <h3 className="mt-1.5 font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{text.title}</h3>
            <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-ds-ink-body">{text.body}</div>
          </div>

          <Meter
            onSheet
            label="Parts in the design"
            value={stage.total}
            detail={kinds
              .map((k) => ({ k, n: countWhere(stage, (t) => cellKind(t) === k) }))
              .filter((x) => x.n > 0)
              .map((x) => `${x.n} ${KIND_NOUNS[x.k]}`)
              .join(', ')}
          />

          {kinds.map((kind) => {
            const rows = stage.cells.filter((c) => cellKind(c.type) === kind);
            if (rows.length === 0) return null;
            return (
              <div key={kind} className="overflow-hidden rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet">
                <table className="w-full border-collapse text-left">
                  <caption className="border-b-[1.5px] border-ds-line px-3.5 py-2 text-left text-[13.5px] font-semibold text-ds-ink">
                    {KIND_TITLES[kind]}
                  </caption>
                  <tbody className="divide-y-[1.5px] divide-ds-line">
                    {rows.map((c) => (
                      <tr key={c.type} className="align-baseline">
                        <td className="w-[44px] py-1.5 pl-3.5 text-right font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">
                          {c.count}
                        </td>
                        <th scope="row" className="whitespace-nowrap px-3 py-1.5 font-ds-mono text-[13px] font-bold text-ds-ink">
                          {shortCell(c.type)}
                        </th>
                        <td className="py-1.5 pr-3.5 text-[13px] leading-snug text-ds-muted">
                          {CELL_NOTES[shortCell(c.type)] ?? ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </div>
    </LabFrame>
  );
}

function StageFindings({ design }: { design: SynthesisDesignData }) {
  const core = design.designs.find((d) => d.id === 'riscv32i');
  return (
    <>
      <section className="mt-12">
        <SectionHeading>A compiler whose target is a cell library</SectionHeading>
        <p className={PROSE}>
          The five steps are the three parts of any compiler. A front end reads the language and builds an internal
          form of the design; hardware engineers call that elaboration. A middle part simplifies that form without
          regard to the target. A back end then expresses what is left using only what the target offers. For
          software the target is a processor's instruction set. Here it is the cell library of one manufacturing
          process, described by the Liberty file from the previous topic.
        </p>
        <p className={PROSE}>
          Two things differ from software. The output is not a sequence to be executed but a structure to be built,
          so the cost of a choice is counted in area, delay, and power, all three at once. And the output is tied
          to one library: moving a design to another manufacturing process means synthesizing it again from the
          RTL.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Logic that changes no output is not built</SectionHeading>
        <p className={PROSE}>
          The merged adder in step 2 is one case of a general rule. Synthesis is free to change anything between the
          registers, as long as every register and output receives the same values as before. It folds constants,
          shares repeated expressions, and removes whatever nothing reads.
        </p>
        <p className={PROSE}>
          The previous topic met two examples. The processor core declares a 32-bit register named epc whose output
          goes nowhere, and the gcd design describes two latches whose stored values are never used. Neither exists
          in its netlist.
          {core && (
            <>
              {' '}
              The core's netlist has {core.flops.toLocaleString('en-US')} flip-flops, and none of them belongs to
              epc.
            </>
          )}{' '}
          The practical consequence: a name you can find in the RTL is not guaranteed to exist in the netlist.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What keeps its name</SectionHeading>
        <p className={PROSE}>
          In step 5, the flip-flop that holds bit 0 of the register a_r is an instance named a_r[0]$_DFF_PN0_: the
          name from the source, with a suffix the tool added. The logic cells are named _16_ to _34_. That split is
          deliberate and universal. Registers are the fixed points of a design. Timing reports name paths by the
          registers at their two ends, constraints refer to registers, and the equivalence check of the next topic
          pairs registers by name. The logic between them was re-derived by the tool, and its names mean nothing.
        </p>
        <p className={PROSE}>
          Module boundaries are a second kind of name. For this design and for the processor core, the flow
          flattens: it dissolves every module into one, so that optimization can work across what used to be
          boundaries. A flattened netlist has no blocks to navigate, only cells. Large designs keep some hierarchy
          on purpose, so that a block can be found, measured, and replaced.
        </p>
        <p className={PROSE}>
          <Link to={MAPPING_PAGE.path} className={NEXT_LINK}>
            Next: how the mapper chooses among hundreds of cells
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function SynthesisStagesPage({ completedChapters, onChapterCompleted }: SynthesisPageProps) {
  const { data: design, error } = useSynthesisDesign();
  return (
    <TopicShell
      topic={SYNTHESIS_TOPIC}
      page={STAGES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Synthesis turns RTL into a netlist: a list of cells from one particular library, and the wires between
          them. It is a compiler in the full sense, and like a compiler it works in passes, each one rewriting the
          whole design in a slightly more concrete form. This page stops the synthesis of the smallest design in
          this course at five points and shows what the tool is holding at each.
        </p>
      }
    >
      {design ? (
        <>
          <StageLab design={design} />
          <StageFindings design={design} />
        </>
      ) : (
        <LoadingNote error={error} what="synthesis checkpoints" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(SYNTHESIS_TOPIC.id, STAGES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'generic-gates',
            prompt:
              'Halfway through synthesis a design consists of AND, OR, and XOR gates that have no area and no delay. What are they?',
            options: [
              { id: 'a', label: 'Generic gates: an intermediate form that does not yet depend on any cell library. Real cells are chosen in a later step.' },
              { id: 'b', label: 'The smallest cells of the library, whose area and delay are too small to report.' },
              { id: 'c', label: 'An error. Every gate in a design has an area and a delay.' },
            ],
            correctId: 'a',
            explanation:
              'Synthesis first reduces the design to technology-independent gates, then maps those to cells of the chosen library. Only library cells have an area and a delay.',
          },
          {
            id: 'names',
            prompt:
              'A script looks up two names in a synthesized netlist: a register called state_r and a wire called tmp_sum, both taken from the RTL. Which lookup is more likely to fail?',
            options: [
              { id: 'a', label: 'The register. Synthesis renames every flip-flop.' },
              { id: 'b', label: 'The wire. Logic between registers is rebuilt by the tool, and the wires inside it get new names or vanish. Register names are normally kept.' },
              { id: 'c', label: 'Neither. A netlist keeps every name from the RTL.' },
            ],
            correctId: 'b',
            explanation:
              'Registers keep names derived from the source, which is what lets timing reports and equivalence checks refer to them. A register can still disappear if nothing reads it.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  Mapping to library cells                                                */
/* -------------------------------------------------------------------------- */

function Bar({ value, max, className }: { value: number; max: number; className: string }) {
  return (
    <span
      className={`block h-2.5 rounded-full ${className}`}
      style={{ width: `${Math.max(4, (value / max) * 132)}px` }}
      aria-hidden
    />
  );
}

const CHIP = 'inline-block rounded-[8px] border-[1.5px] border-ds-ink-line px-3 py-2 text-xs font-semibold leading-none text-ds-ink';

function AdderLab({ design }: { design: SynthesisDesignData }) {
  const { variants, synthesisPick, finalPick, operatorWidth } = design.adders;
  const [selectedId, setSelectedId] = useState(synthesisPick);
  const selected = variants.find((v) => v.id === selectedId) ?? variants[0];
  const smallest = variants[0];
  const slowest = variants.reduce((a, b) => (b.delayNs > a.delayNs ? b : a));
  const maxArea = Math.max(...variants.map((v) => v.areaUm2));
  const maxDelay = Math.max(...variants.map((v) => v.delayNs));
  const role = (v: AdderVariant) =>
    v.id === finalPick ? 'In the finished layout' : v.id === synthesisPick ? 'Used at synthesis' : null;

  return (
    <LabFrame
      title="One subtraction, four circuits"
      subtitle={`The ${operatorWidth}-bit subtractor of gcd, which the flow's synthesis built in four versions`}
      provenance="Flow Output"
      provenanceDetail="All four circuits are in the netlist that synthesis wrote for gcd in this course's run of the flow, and their cell counts and areas are from its report. The delay of each is the slowest path through that circuit on its own, calculated for this page with OpenSTA at the typical corner: no wires, each input driven by a small buffer, each output loaded with 5 fF. Wires and resized cells change these numbers in the finished layout."
    >
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 overflow-x-auto border-b-[1.5px] border-ds-line xl:border-b-0 xl:border-r-[1.5px]">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b-[1.5px] border-ds-line bg-ds-draft font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
                <th scope="col" className="px-5 py-2.5 font-bold">Circuit</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">Cells</th>
                <th scope="col" className="px-3 py-2.5 font-bold">Area</th>
                <th scope="col" className="px-5 py-2.5 font-bold">Slowest path</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {variants.map((v) => {
                const active = v.id === selected.id;
                const tag = role(v);
                return (
                  <tr key={v.id} className={`align-middle ${active ? 'bg-ds-mint-tint' : ''}`}>
                    <th scope="row" className="px-5 py-3 font-normal">
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedId(v.id)}
                        className={`ds-btn ds-btn-compact ${active ? 'ds-btn-primary' : ''}`}
                      >
                        {v.label}
                      </button>
                      {tag && <span className={`${CHIP} ml-2.5 ${v.id === finalPick ? 'bg-ds-mint' : 'bg-ds-sheet'}`}>{tag}</span>}
                    </th>
                    <td className="px-3 py-3 text-right font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{v.cells}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <Bar value={v.areaUm2} max={maxArea} className="bg-ds-mint-deep" />
                        <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{um2(v.areaUm2)} um2</span>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <Bar value={v.delayNs} max={maxDelay} className="bg-ds-mint-deep" />
                        <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{v.delayNs.toFixed(2)} ns</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t-[1.5px] border-ds-line px-5 py-3.5 text-[13.5px] leading-relaxed text-ds-muted">
            The four are named after the people who published each arrangement. They differ in how they work out
            the carries, the slow part of any addition: with few cells in a longer chain, or with many cells
            working side by side. All four give the same answer for every input.
          </p>
        </div>

        <div className="space-y-4 bg-ds-draft p-5" aria-live="polite">
          <h3 className="font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{selected.label}</h3>
          <div className="grid grid-cols-2 gap-3">
            <Meter
              onSheet
              label="Area"
              value={`${um2(selected.areaUm2)} um2`}
              detail={
                selected.id === smallest.id
                  ? 'The smallest of the four'
                  : `${Math.round((selected.areaUm2 / smallest.areaUm2 - 1) * 100)}% more than ${smallest.label}`
              }
            />
            <Meter
              onSheet
              label="Slowest path"
              value={`${selected.delayNs.toFixed(2)} ns`}
              detail={
                selected.id === slowest.id
                  ? 'The slowest of the four'
                  : `${Math.round((1 - selected.delayNs / slowest.delayNs) * 100)}% less than ${slowest.label}`
              }
            />
          </div>
          <div>
            <p className="text-[13.5px] font-semibold text-ds-ink">
              The {selected.depth} cells on its slowest path, in order
            </p>
            <ol className="mt-2 flex flex-wrap gap-1.5">
              {selected.pathCells.map((cell, i) => (
                <li key={i} className="rounded-[8px] border-[1.5px] border-ds-line bg-ds-sheet px-3 py-2 font-ds-mono text-xs font-bold leading-none text-ds-ink">
                  {cell}
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[13px] leading-snug text-ds-muted">
              From input {selected.startpoint} to output {selected.endpoint}.
            </p>
          </div>
          <div>
            <p className="text-[13.5px] font-semibold text-ds-ink">Cells it uses most</p>
            <p className="mt-1.5 font-ds-mono text-[13px] leading-relaxed text-ds-ink">
              {selected.mix.slice(0, 6).map((m) => `${m.count} ${m.family}`).join(', ')}
            </p>
          </div>
        </div>
      </div>
    </LabFrame>
  );
}

function MappingTable({ design }: { design: SynthesisDesignData }) {
  const { runs, cellSets } = design.mapping;
  const maxCells = Math.max(...runs.map((r) => r.cells));
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          The ALU of the processor core, mapped six ways
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Cells the mapper may use</th>
            <th scope="col" className="px-3 py-2.5 font-bold">Told to favour</th>
            <th scope="col" className="px-3 py-2.5 font-bold">Cells</th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">Area</th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">Slowest path</th>
            <th scope="col" className="px-5 py-2.5 text-right font-bold">Cells on it</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {runs.map((r) => {
            const set = cellSets.find((s) => s.id === r.cellSet);
            const num = 'px-3 py-2.5 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
            return (
              <tr key={r.id} className="align-middle">
                {r.goal === 'speed' && (
                  <th scope="rowgroup" rowSpan={2} className="px-5 py-2.5 align-top text-[14.5px] font-bold leading-snug text-ds-ink">
                    {set?.label}
                    <span className="mt-0.5 block text-[13px] font-normal text-ds-muted">
                      {set?.families ? `${set.families.length} kinds of cell` : `${design.mapping.libraryFamilyCount} kinds of cell`}
                    </span>
                  </th>
                )}
                <td className="px-3 py-2.5 text-[14px] text-ds-ink-body">{r.goal === 'speed' ? 'Speed' : 'Area'}</td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Bar value={r.cells} max={maxCells} className="bg-ds-mint-deep" />
                    <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{r.cells.toLocaleString('en-US')}</span>
                  </div>
                </td>
                <td className={num}>{um2(r.areaUm2)} um2</td>
                <td className={num}>{r.delayNs.toFixed(2)} ns</td>
                <td className={`${num} !px-5`}>{r.depth}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GrowthTable({ design }: { design: SynthesisDesignData }) {
  const num = 'px-4 py-3 text-right font-ds-mono text-[13px] tabular-nums text-ds-ink';
  return (
    <div className="ds-sheet mt-6 max-w-4xl overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          This course's three designs: the netlist from synthesis, and the netlist of the finished layout
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Cells after synthesis</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Of which buffers</th>
            <th scope="col" className="px-4 py-2.5 text-right font-bold">Cells in the layout</th>
            <th scope="col" className="px-5 py-2.5 text-right font-bold">Of which buffers</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {design.designs.map((d) => (
            <tr key={d.id} className="align-middle">
              <th scope="row" className="px-5 py-3">
                <span className="block font-ds-mono text-[13.5px] font-bold text-ds-ink">{d.designName}</span>
                <span className="mt-0.5 block text-[13px] font-normal text-ds-muted">{d.name}</span>
              </th>
              <td className={num}>{d.synthCells.toLocaleString('en-US')}</td>
              <td className={num}>{d.synthBuffers.toLocaleString('en-US')}</td>
              <td className={`${num} font-bold`}>{d.finalCells.toLocaleString('en-US')}</td>
              <td className={`${num} !px-5`}>{d.finalBuffers.toLocaleString('en-US')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MappingFindings({ design }: { design: SynthesisDesignData }) {
  const { variants, synthesisPick, finalPick } = design.adders;
  const start = variants.find((v) => v.id === synthesisPick) ?? variants[0];
  const final = variants.find((v) => v.id === finalPick) ?? variants[0];
  const m = design.mapping;
  const run = (id: string) => m.runs.find((r) => r.id === id) ?? m.runs[0];
  const nandArea = run('nand-area');
  const fullArea = run('full-area');
  const fullSpeed = run('full-speed');
  const lowPower = m.dontUse.filter((c) => c.includes('lpflow')).length;
  const small = design.designs.find((d) => d.id === 'micro_pipe');
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Speed is bought with area</SectionHeading>
        <p className={PROSE}>
          The flow starts gcd with the {start.label} circuit: {start.cells} cells and {um2(start.areaUm2)} um2. It
          keeps the other three in the netlist as alternatives. Early in the next stage, a first timing estimate
          finds that paths through the subtractor miss the clock period, and the flow swaps in {final.label}: {Math.round((final.areaUm2 / start.areaUm2 - 1) * 100)} percent more area for a
          slowest path {Math.round((1 - final.delayNs / start.delayNs) * 100)} percent shorter.
        </p>
        <p className={PROSE}>
          The same trade is made at every scale. The Standard Cells topic showed it inside one cell: a larger drive
          strength switches a load faster and takes more area. Here it is made across a hundred cells. A good tool
          spends area only where a path needs it, and leaves everything else small, because area is cost and,
          through the capacitance that has to be switched, power.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Why a library has hundreds of cells</SectionHeading>
        <p className={PROSE}>
          Mapping is a covering problem. The mapper holds a network of generic gates and a catalogue of cells, each
          of which computes some small function, and it has to cover the whole network with cells from the
          catalogue. Any logic can be built from two-input NAND gates and inverters alone. A richer catalogue
          lets one cell cover several gates at once. To see what that is worth, the ALU of the processor core was
          mapped with three catalogues, and with the mapper told to favour speed or area.
        </p>
        <MappingTable design={design} />
        <p className={`${PROSE} !mt-5`}>
          With the whole library, the area-first result needs {fullArea.cells} cells where NAND gates and inverters
          need {nandArea.cells}, and {Math.round((1 - fullArea.areaUm2 / nandArea.areaUm2) * 100)} percent less
          area. Asking for speed costs area in every pair of rows:{' '}
          {Math.round((fullSpeed.areaUm2 / fullArea.areaUm2 - 1) * 100)} percent more with the whole library, in
          exchange for a slowest path of {fullSpeed.depth} cells in place of {fullArea.depth}.
        </p>
        <p className={PROSE}>
          The delays are less tidy than the areas, and that is worth knowing too. A mapper cannot try every
          covering, so it works by rules of thumb, and two runs that differ in one setting can land in different
          places. Engineers compare runs by their numbers and do not assume that a setting did what its name says.
          These delays also leave out wires, which a block of {run('nand-speed').cells.toLocaleString('en-US')} cells
          has far more of than a block of {fullSpeed.cells}.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Cells the mapper may not use</SectionHeading>
        <p className={PROSE}>
          This library holds {m.libraryCellCount} cells, and the flow forbids {m.dontUse.length} of them to the
          mapper: {m.dontUse.length - lowPower} probe cells, and {lowPower} cells meant for designs with more than
          one supply voltage or with parts that can be switched off. The list is passed to the tool one cell at a time, with a setting named dont_use.
        </p>
        <p className={PROSE}>
          Every project keeps such a list, and it is usually much longer. Cells are kept out of synthesis because
          they are reserved for the clock network, because they are too weak to be relied on, because they are
          hard to route to, or because they have caused trouble before. The list is part of the design's inputs:
          change it, and the netlist changes everywhere.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What synthesis cannot know yet</SectionHeading>
        <p className={PROSE}>
          A netlist says which cells exist and how they connect. It does not say where they are, so the length of
          every wire is unknown, and on a real chip wires account for a large part of the delay. Synthesis has to
          work from estimates. Older flows used tables that guess the load of a wire from the number of pins on
          it, called wire load models. Current tools make a quick trial placement inside synthesis, an approach
          known as physical synthesis.
        </p>
        <p className={PROSE}>
          This course's flow is simpler. The previous topic said that synthesis reads the constraints, and in
          commercial flows it does: the clock period steers every choice. Here the mapper is told to favour speed
          in general and is not given the clock period. The work of meeting it is left to the steps that follow,
          which know where the cells are. They resize cells, swap circuits as they did for the subtractor, and
          above all add buffers.
        </p>
        <GrowthTable design={design} />
        {small && (
          <p className={`${PROSE} !mt-5`}>
            The smallest design leaves synthesis with {small.synthCells} cells and ends with {small.finalCells}.
            The {small.finalCells - small.synthCells} extra cells are all buffers: on the clock, and at every input
            and output pin. So the netlist from synthesis is a first version. Each step of implementation reads a
            netlist and writes a new one, and asking which netlist a number came from is always a fair question.
          </p>
        )}
        <p className={PROSE}>
          <Link to={NETLIST_PAGE.path} className={NEXT_LINK}>
            Next: read the netlist itself
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function SynthesisMappingPage({ completedChapters, onChapterCompleted }: SynthesisPageProps) {
  const { data: design, error } = useSynthesisDesign();
  return (
    <TopicShell
      topic={SYNTHESIS_TOPIC}
      page={MAPPING_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          The last step of synthesis chooses real cells, and there is never a single right answer. The same logic
          can be built small and slow or large and fast, from few kinds of cell or from many. This page compares
          four circuits that this course's flow built for one subtraction, then looks at what the choice of
          allowed cells does to a larger block.
        </p>
      }
    >
      {design ? (
        <>
          <AdderLab design={design} />
          <MappingFindings design={design} />
        </>
      ) : (
        <LoadingNote error={error} what="mapping results" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(SYNTHESIS_TOPIC.id, MAPPING_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'two-circuits',
            prompt:
              'Synthesis can build an adder as circuit P (90 cells, 2.4 ns) or circuit Q (145 cells, 1.6 ns). The adder sits on a path that has 3.0 ns available. Which should a good tool choose?',
            options: [
              { id: 'a', label: 'Q. The faster circuit is always the better one.' },
              { id: 'b', label: 'P. It meets the 3.0 ns with room to spare, so the extra area and power of Q would buy nothing.' },
              { id: 'c', label: 'Either. The two compute the same function, so the choice has no effect.' },
            ],
            correctId: 'b',
            explanation:
              'Speed beyond what the path needs is wasted area and power. Tools spend area only on paths that would otherwise miss the clock period.',
          },
          {
            id: 'netlist-version',
            prompt:
              'A synthesis report says a block has 5,035 cells. A report from the finished layout of the same block says 5,527. What is the most likely explanation?',
            options: [
              { id: 'a', label: 'One of the two reports is wrong.' },
              { id: 'b', label: 'The RTL changed between the two runs.' },
              { id: 'c', label: 'The steps after synthesis added cells, mostly buffers, to the same logic. The two reports describe different versions of the netlist.' },
            ],
            correctId: 'c',
            explanation:
              'Placement, clock tree synthesis, and timing repair all edit the netlist. Cell counts are comparable only between netlists from the same step.',
          },
        ]}
      />
    </TopicShell>
  );
}
