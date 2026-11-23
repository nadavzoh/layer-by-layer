import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { Meter, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { CONSTRAINTS_PAGE, RTL_TOPIC, megahertz, type RtlPageProps } from '../components/rtl/shared';

/* -------------------------------------------------------------------------- */
/* 03  Constraints and RTL handoff                                             */
/* -------------------------------------------------------------------------- */

function BudgetExplorerLab() {
  const [periodNs, setPeriodNs] = useState(5.0);
  const [outsidePct, setOutsidePct] = useState(20);
  const outsideNs = (periodNs * outsidePct) / 100;
  const insideNs = periodNs - outsideNs;

  const rows: { label: string; parts: { kind: 'inside' | 'outside'; ns: number }[] }[] = [
    { label: 'Register to register, inside this block', parts: [{ kind: 'inside', ns: periodNs }] },
    { label: 'Input pin to an internal register', parts: [{ kind: 'outside', ns: outsideNs }, { kind: 'inside', ns: insideNs }] },
    { label: 'Internal register to an output pin', parts: [{ kind: 'inside', ns: insideNs }, { kind: 'outside', ns: outsideNs }] },
  ];

  return (
    <LabFrame
      title="How a constraint file divides one clock period"
      subtitle="Adjust target clock period and outside I/O delay to see how much time stays inside a block"
      provenance="Educational Model"
      provenanceDetail="Illustrates how SDC create_clock, set_input_delay, and set_output_delay split a single clock period between a block and the neighboring logic outside its pins."
    >
      <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[340px_1fr] lg:divide-x-[1.5px] lg:divide-y-0">
        <div className="space-y-4 bg-ds-draft p-5">
          <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
            <label htmlFor="sdc-period" className="flex items-baseline justify-between gap-2 text-[13.5px] font-semibold text-ds-ink">
              <span>Clock period</span>
              <span className="font-ds-mono font-bold tabular-nums text-ds-mint-deep">
                {periodNs.toFixed(1)} ns ({megahertz(periodNs)})
              </span>
            </label>
            <input
              id="sdc-period"
              type="range"
              min={1.0}
              max={10.0}
              step={0.5}
              value={periodNs}
              onChange={(e) => setPeriodNs(parseFloat(e.target.value))}
              className="ds-slider mt-2.5 w-full"
            />
          </div>

          <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
            <label htmlFor="sdc-io" className="flex items-baseline justify-between gap-2 text-[13.5px] font-semibold text-ds-ink">
              <span>Reserved for outside logic</span>
              <span className="font-ds-mono font-bold tabular-nums text-ds-amber-deep">{outsidePct}%</span>
            </label>
            <input
              id="sdc-io"
              type="range"
              min={10}
              max={60}
              step={5}
              value={outsidePct}
              onChange={(e) => setOutsidePct(parseInt(e.target.value, 10))}
              className="ds-slider ds-slider-amber mt-2.5 w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Meter onSheet highlight label="Inside budget" value={`${insideNs.toFixed(2)} ns`} detail="For boundary paths" />
            <Meter onSheet label="Outside reserve" value={`${outsideNs.toFixed(2)} ns`} detail="I/O delay budget" />
          </div>
        </div>

        <div className="p-6">
          <div className="space-y-4">
            {rows.map((row) => (
              <div key={row.label}>
                <div className="text-[14px] font-semibold text-ds-ink">{row.label}</div>
                <div className="mt-1.5 flex h-11 overflow-hidden rounded-[10px] border-[1.5px] border-ds-ink-line">
                  {row.parts.map((part, i) => (
                    <div
                      key={i}
                      className={`flex items-center justify-center font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink ${
                        part.kind === 'inside' ? 'bg-ds-mint-tint' : 'bg-ds-draft'
                      } ${i > 0 ? 'border-l-[1.5px] border-ds-ink-line' : ''}`}
                      style={{ width: `${(part.ns / periodNs) * 100}%` }}
                    >
                      {part.ns.toFixed(2)} ns
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-ds-ink-body">
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line bg-ds-mint-tint" aria-hidden />
              Available to this block
            </span>
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line bg-ds-draft" aria-hidden />
              Reserved for neighboring logic outside
            </span>
          </div>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ds-muted">
            Flip-flop launch delay, setup time, and clock margin still come out of the internal share above.
          </p>
        </div>
      </div>
    </LabFrame>
  );
}

export function RtlConstraintsPage({ completedChapters, onChapterCompleted }: RtlPageProps) {
  return (
    <TopicShell
      topic={RTL_TOPIC}
      page={CONSTRAINTS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          RTL states what a block computes on every clock tick, not how fast the clock ticks or when signals arrive at
          its pins. That second half belongs to a separate constraint file. Together, RTL and constraints are the
          human-written source of truth that drives every tool from synthesis to signoff.
        </p>
      }
    >
      <BudgetExplorerLab />

      <section className="mt-12">
        <SectionHeading>How hardware code differs from software</SectionHeading>
        <p className={PROSE}>
          SystemVerilog and Verilog look like C on the surface, which catches software engineers off guard. Three
          mental shifts separate hardware description from software programs:
        </p>
        <ul className="prose-measure mt-4 list-disc space-y-2.5 pl-5 text-[15.5px] leading-[1.7] text-ds-ink-body">
          <li>
            <strong className="text-ds-ink">Everything runs in parallel:</strong> modules and logic blocks are
            physical circuits wired together, not functions called in turn. Every block evaluates simultaneously on
            every clock cycle.
          </li>
          <li>
            <strong className="text-ds-ink">Signals are fixed-width bit vectors:</strong> there are no dynamic lists,
            heap allocations, or strings in synthesizable RTL. Every wire and register has an exact width in bits
            known before build time.
          </li>
          <li>
            <strong className="text-ds-ink">State lives only in clocked blocks:</strong> clocked blocks infer
            flip-flops that update simultaneously on a clock edge, while combinational blocks infer continuous logic
            gates. Leaving a branch unassigned in combinational logic accidentally infers an unwanted latch.
          </li>
        </ul>
      </section>

      <section className="mt-12">
        <SectionHeading>Why a missing constraint is worse than a tight one</SectionHeading>
        <p className={PROSE}>
          A timing constraint is a request, not a guarantee: if you ask for a clock faster than the logic can run,
          downstream tools flag clear negative slack violations and engineers see them immediately. By contrast, a
          missing or broken constraint leaves paths unconstrained and produces a clean timing report while hiding a
          real failure. That is why constraint files are reviewed like source code, audited for unconstrained
          endpoints, and kept under strict version control alongside the RTL. See{' '}
          <Link to="/learn/timing/constraints" className="font-semibold text-ds-mint-deep underline">
            Timing (STA)
          </Link>{' '}
          for how constraints combine with cell libraries during signoff.
        </p>
      </section>

      <IndustryStandards
        intro="Every downstream stage starts from two universal text standards written by front-end teams."
        standards={[
          {
            name: 'SystemVerilog / Verilog',
            format: '.sv, .v (IEEE 1800)',
            role: 'RTL behavioral intent',
            contains: (
              <p>
                Module hierarchies, bit-accurate ports, clocked register transfers, and combinational logic
                expressions defining exactly what the circuit computes each cycle, alongside separate non-synthesizable
                testbenches used for simulation.
              </p>
            ),
            writtenBy: 'Logic design (RTL) and design verification',
            readBy: 'Simulators, linters, logic synthesis, formal equivalence checking',
          },
          {
            name: 'SDC',
            format: '.sdc',
            role: 'Timing & design constraints',
            contains: (
              <p>
                Synopsys Design Constraints: clock periods and waveforms, virtual clocks for external logic, I/O
                arrival and required budgets at block pins, clock uncertainty margins, and timing exceptions such as
                false paths and multicycle paths.
              </p>
            ),
            writtenBy: 'Logic design and chip integration',
            readBy: 'Logic synthesis, place and route, static timing signoff',
          },
        ]}
        notStandardized="RTL lint rule sets, simulation compile recipes, waveform debug configs, and constraint-audit warning logs vary across EDA vendors and company flows."
      />

      <DependsOnThis
        intro="RTL and constraints are the human-written starting point of the flow; a change to either travels through every stage downstream."
        items={[
          {
            consumer: 'Logic synthesis',
            reads: 'RTL to build registers and logic, and SDC to decide how much area to spend making critical paths fast.',
            rerun: 'Any RTL or clock-target change requires resynthesizing and rerunning everything downstream.',
          },
          {
            consumer: 'Equivalence checking',
            reads: 'RTL as the golden functional reference that synthesized and post-route netlists must match.',
            rerun: 'A new RTL release invalidates earlier equivalence proofs.',
          },
          {
            consumer: 'Place and route',
            reads: 'Top-level module ports (block pins) and SDC clock and path priorities.',
            rerun: 'Tighter constraints shift placement, buffering, and routing effort even if the RTL did not change.',
          },
          {
            consumer: 'Timing & power signoff',
            reads: 'SDC as the definition of pass or fail on every path and clock frequency for power calculation.',
            rerun: 'Editing a single constraint line can flip a block from pass to fail without moving a single wire.',
          },
        ]}
      />

      <WordsYoullHear
        intro="Front-end RTL and constraint vocabulary you will hear from architecture handoff through signoff."
        terms={[
          { term: 'RTL', said: '"Register-Transfer Level"', meaning: 'Hardware code describing data stored in registers and combinational logic between them on each clock cycle.' },
          { term: 'Synthesizable subset', meaning: 'The portion of SystemVerilog/Verilog that tools can map to real gates, excluding testbench delays and file I/O.' },
          { term: 'Inferred latch', said: '"latch warning"', meaning: 'An unintended memory element created when combinational code fails to assign an output in every branch.' },
          { term: 'SDC', said: '"constraints", "dot sdc"', meaning: 'Standard file stating clock periods, I/O budgets, uncertainties, and timing exceptions.' },
          { term: 'Time budgeting', said: '"I/O budgets"', meaning: 'Splitting one clock period across neighboring blocks that share a boundary path.' },
          { term: 'False path & multicycle path', said: '"timing exceptions"', meaning: 'SDC declarations telling tools to skip impossible paths or allow more than one cycle on intentionally slow paths.' },
          { term: 'Unconstrained endpoint', meaning: 'A register or output port with no active timing constraint, creating a blind spot in signoff.' },
          { term: 'Lint', said: '"RTL lint"', meaning: 'Static checks on RTL code before synthesis to catch width mismatches, clock-domain hazards, and inferred latches early.' },
        ]}
      />

      <CheckYourself
        chapterId={topicPageCheckId(RTL_TOPIC.id, CONSTRAINTS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'missing-sdc',
            prompt: 'Why is a missing timing constraint on an input port often more dangerous than a constraint that is too tight?',
            options: [
              { id: 'a', label: 'A missing constraint stops synthesis with a fatal crash.' },
              { id: 'b', label: 'A tight constraint produces loud timing violations that engineers inspect; a missing one produces a silent blind spot with a clean report.' },
              { id: 'c', label: 'Tools automatically guess the exact clock period when constraints are omitted.' },
            ],
            correctId: 'b',
            explanation:
              'Tools only check paths they are told to time. Unconstrained paths look clean in slack reports even if they are too slow for the chip.',
          },
          {
            id: 'hw-parallel',
            prompt: 'In synthesizable RTL, two separate combinational expressions compute A + B and A - B, and a selector chooses between them. What hardware gets built?',
            options: [
              { id: 'a', label: 'Only whichever branch runs first at runtime.' },
              { id: 'b', label: 'Both circuits exist in silicon simultaneously, and a multiplexer selects which result passes through.' },
              { id: 'c', label: 'A single CPU instruction loop.' },
            ],
            correctId: 'b',
            explanation:
              'RTL describes parallel physical hardware rather than sequential software execution: both operators are built as real gates unless explicitly shared.',
          },
        ]}
      />
    </TopicShell>
  );
}
