import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ConstraintSummary, RtlDesignData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import {
  CONSTRAINTS_PAGE,
  RTL_TOPIC,
  VERILOG_PAGE,
  megahertz,
  useRtlDesign,
  type RtlPageProps,
} from '../components/rtl/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

/** The name a file has in the flow, which can differ from the name of this repository's working copy. */
function flowName(ex: RtlExcerpt): string {
  return ex.path.split('/').pop() ?? ex.name;
}

/* -------------------------------------------------------------------------- */
/* 03  Reading Verilog as a software engineer                                  */
/* -------------------------------------------------------------------------- */

function buildVerilogFiles(design: RtlDesignData): AnatomyFile[] {
  const f = design.files;
  const regfile = design.core.synthesis.blocks.find((b) => b.id === 'regfile');
  const regfileShare = regfile ? Math.round((regfile.areaUm2 / design.core.synthesis.totalAreaUm2) * 100) : null;
  return [
    {
      id: 'micro-pipe',
      label: 'A small design',
      fileName: f.microPipe.name,
      meta: `${lines(f.microPipe)}, shown whole. The two-stage circuit from the first page of this topic.`,
      segments: f.microPipe.segments,
      notes: {
        'mp-comment': {
          title: 'Comments are for people',
          body: (
            <p>
              Everything after two slashes is ignored by every tool. This header records why the design exists: it
              has one long path and one short path between its registers, so that the timing pages of this course
              have something to measure.
            </p>
          ),
        },
        'mp-ports': {
          title: 'A module is a part with pins',
          body: (
            <>
              <p>
                <code>module</code> opens the description of one block of hardware. The list in parentheses is its
                ports: the pins through which everything enters and leaves.
              </p>
              <p>
                <code>input wire [3:0] a</code> is four wires, numbered 3 down to 0. A port with no range is a single
                wire. There are no other types: no integers, no strings, no objects. Every signal is a fixed number
                of bits.
              </p>
            </>
          ),
          readBy: 'Every tool. The port names here become the pin names of the finished block.',
        },
        'mp-regs': {
          title: 'Signals that will hold a value',
          body: (
            <>
              <p>
                <code>reg</code> declares a signal that is assigned inside an <code>always</code> block. Here the
                four of them add up to ten bits, and each bit becomes a flip-flop.
              </p>
              <p>
                The keyword is misleading: <code>reg</code> does not by itself mean a register. What gets built
                depends on the block that assigns the signal, as the Logic tab shows.
              </p>
            </>
          ),
        },
        'mp-stage1': {
          title: 'A clocked block is a rank of flip-flops',
          body: (
            <>
              <p>
                Read the first line as: whenever <code>clk</code> rises or <code>rst_n</code> falls, the following
                happens. It is not a loop and nothing calls it. It states when the stored values may change.
              </p>
              <p>
                <code>&lt;=</code> is the non-blocking assignment. All the right-hand sides are sampled first, then
                all the left-hand sides change together. It is the rule from the first page, every register moves at
                the same instant, written as an operator.
              </p>
              <p>
                The first branch is the reset. While <code>rst_n</code> is low, everything is forced to zero without
                waiting for a clock edge. The <code>_n</code> suffix is a naming convention for a signal that is
                active when low.
              </p>
            </>
          ),
          readBy: 'Synthesis, which maps each bit to a flip-flop cell with a reset pin: dfrtp_1 in this library.',
        },
        'mp-logic': {
          title: 'Wires with permanent assignments',
          body: (
            <>
              <p>
                Each line names a wire and states what drives it, permanently. Nothing here is executed at some
                moment: <code>sum_ext</code> is the sum at all times. The four lines could be written in any order
                and the circuit would be the same.
              </p>
              <p>
                <code>{"{1'b0, a_r}"}</code> glues bits side by side: a zero in front of the four bits of{' '}
                <code>a_r</code> makes five, so the carry out of the addition is kept. <code>1'b0</code> is a
                constant written as width, base, value. <code>sum_ext[3:0]</code> picks out the low four bits.
              </p>
              <p>
                <code>c ? x : y</code> looks like a conditional but builds a selector. Both <code>x</code> and{' '}
                <code>y</code> exist and are computed all the time; <code>c</code> only chooses which one is passed
                on.
              </p>
            </>
          ),
          readBy: 'Synthesis, which turns these four lines into the gates between the two ranks of registers.',
        },
        'mp-stage2': {
          title: 'The second rank',
          body: (
            <p>
              The same shape as the first clocked block. <code>result</code> and <code>carry_out</code> capture what
              the logic has computed. <code>valid_out</code> captures <code>valid_r</code> directly, one flip-flop
              feeding another with no logic between them: the shortest path in the design, and the one the hold
              check watches.
            </p>
          ),
        },
      },
    },
    {
      id: 'flopenr',
      label: 'A register',
      fileName: f.flopenr.name,
      meta: `${lines(f.flopenr)}, shown whole. A reusable register from the processor core.`,
      segments: f.flopenr.segments,
      notes: {
        'ff-timescale': {
          title: 'A line only simulators read',
          body: (
            <p>
              Lines that start with a backtick are directives to the tool reading the file, much like the
              preprocessor lines of C. This one sets the unit of time for simulation. Synthesis ignores it: real
              delays come from the cell library, never from the source code.
            </p>
          ),
          readBy: 'Simulators only.',
        },
        'ff-header': {
          title: 'A parameter makes a module reusable',
          body: (
            <>
              <p>
                <code>#(parameter WIDTH = 8)</code> is a constant fixed when the design is built, close to a
                template argument. This module is a register <code>WIDTH</code> bits wide, eight unless the user
                says otherwise.
              </p>
              <p>
                Each place that uses the module picks its own width, and each use is built as separate hardware of
                exactly that size.
              </p>
            </>
          ),
        },
        'ff-always': {
          title: 'Hold unless told otherwise',
          body: (
            <>
              <p>
                On reset, <code>q</code> becomes zero. Otherwise, if <code>en</code> is high, <code>q</code> takes{' '}
                <code>d</code>. There is no final <code>else</code>, so in every other case <code>q</code> keeps the
                value it has. In a clocked block that is harmless: holding a value is what a flip-flop does.
              </p>
              <p>
                The write in the register file, on the next tab, has the same shape, and the flow builds it from a
                flip-flop cell with an enable pin built in, edfxtp_1.
              </p>
              <p>
                This reset is active when high and named <code>reset</code>. The small design used an active-low{' '}
                <code>rst_n</code>. Both are common, and which one a code base uses is a convention to check, not to
                assume.
              </p>
            </>
          ),
          readBy: 'Synthesis, which picks a flip-flop cell that has the reset and enable pins the code implies.',
        },
      },
    },
    {
      id: 'regfile',
      label: 'A memory',
      fileName: f.regfile.name,
      meta: `${lines(f.regfile)}, shown whole. The register file of the processor core.`,
      segments: f.regfile.segments,
      notes: {
        'rf-ports': {
          title: 'Two ports to read, one to write',
          body: (
            <p>
              <code>ra1</code> and <code>ra2</code> are the two read addresses, five bits each, enough to name 32
              registers. <code>rd1</code> and <code>rd2</code> are the values read. <code>wa3</code>,{' '}
              <code>wd3</code>, and <code>we3</code> are the write address, the write data, and the write enable.
            </p>
          ),
        },
        'rf-array': {
          title: 'An array of words',
          body: (
            <>
              <p>
                The first range is the width of each word, the second is how many words there are: 32 words of 32
                bits. It reads like an array declaration, but no memory is being allocated. In this flow, every bit
                that can be written becomes its own flip-flop.
              </p>
              <p>
                That is about a thousand flip-flops from one line
                {regfileShare !== null && (
                  <>, and the reason this 20-line file accounts for about {regfileShare} percent of the core's area</>
                )}
                . Larger designs swap arrays like this for purpose-built memory blocks.
              </p>
            </>
          ),
          readBy: 'Synthesis. On larger chips, also the step that replaces such arrays with memory blocks.',
        },
        'rf-write': {
          title: 'Writing happens at the clock edge',
          body: (
            <>
              <p>
                On a rising edge, if the write enable is high and the address is not zero, the word at{' '}
                <code>wa3</code> takes <code>wd3</code>. Indexing with a signal builds a decoder: logic that turns
                the five address bits into 32 separate enables, one per word.
              </p>
              <p>
                The test for a non-zero address is the RISC-V rule that register x0 always reads as zero. Writes to
                it are dropped here.
              </p>
            </>
          ),
        },
        'rf-read': {
          title: 'Reading is plain logic',
          body: (
            <p>
              <code>assign</code> wires each read output permanently to the word its address selects. That is a
              selector with 32 inputs of 32 bits each, and it is built twice, once per read port. No clock is
              involved: change the address and the output follows after the delay of the gates. This is what the
              comment above means by reading combinationally.
            </p>
          ),
        },
      },
    },
    {
      id: 'alu',
      label: 'Logic',
      fileName: f.alu.name,
      meta: `${lines(f.alu)}, shown whole. The arithmetic and logic unit of the processor core.`,
      segments: f.alu.segments,
      notes: {
        'alu-ports': {
          title: 'Two operands, a selector, a result',
          body: (
            <p>
              <code>a</code> and <code>b</code> are the 32-bit operands. <code>alucont</code> is four bits from the
              controller that choose the operation. <code>result</code> is declared <code>output reg</code>, yet no
              flip-flop will be built for it. The case statement further down shows why.
            </p>
          ),
        },
        'alu-wires': {
          title: 'One bit wider than the operands',
          body: (
            <p>
              <code>a2</code>, <code>b2</code>, and <code>sum</code> are 33 bits wide. The extra bit keeps the
              information a 32-bit sum would lose, which the less-than comparison needs.
            </p>
          ),
        },
        'alu-assign': {
          title: 'Subtracting with an adder',
          body: (
            <>
              <p>
                When bit 2 of <code>alucont</code> is 1, <code>b2</code> is inverted with <code>~</code> and the
                same bit is added in as a 1. Inverting a number and adding one negates it, so the single adder on
                the fourth line computes a minus b. The comparison reuses it too: <code>slt</code> is the top bit of
                that difference.
              </p>
              <p>
                One adder serving addition, subtraction, and comparison is a choice the author made in the source.
                Decisions about sharing hardware are made here, not by a later tool.
              </p>
              <p>
                The last line assigns one bit to a 32-bit wire. Verilog pads it with zeros and says nothing.
              </p>
            </>
          ),
        },
        'alu-case': {
          title: 'A case statement is a selector',
          body: (
            <>
              <p>
                <code>always @(*)</code> means: whenever any signal read here changes. That describes logic with no
                clock. Every path through the <code>case</code> assigns <code>result</code>, the{' '}
                <code>default</code> line makes sure of it, so there is never an old value to keep and no storage
                is built.
              </p>
              <p>
                All five results are computed all the time, side by side. The case only chooses which one reaches
                the output.
              </p>
              <p>
                Two details to notice. The first line of the case assigns a 33-bit value to a 32-bit signal, and the
                top bit is dropped silently. And this block uses <code>&lt;=</code>, where the usual convention for
                logic without a clock is <code>=</code>. The gates come out the same here.
              </p>
            </>
          ),
          readBy: 'Synthesis. Lint tools read it too, and would flag both details.',
        },
        'alu-reduce': {
          title: 'One operator across all the bits',
          body: (
            <p>
              <code>~|</code> in front of a signal ORs all of its bits together and inverts the answer. Here that
              gives 1 exactly when <code>a2</code> and <code>b2</code> are equal. It is a tree of gates over 33 bits,
              not a loop over them.
            </p>
          ),
        },
      },
    },
    {
      id: 'datapath',
      label: 'Hierarchy',
      fileName: f.datapath.name,
      meta: `${lines(f.datapath)}. The module that wires the blocks of the core together.`,
      segments: f.datapath.segments,
      notes: {
        'dp-ports': {
          title: 'A module made of other modules',
          body: (
            <p>
              The port list runs to line 20 of the file, most of it control signals arriving from the controller. The
              body that follows contains almost no logic of its own. It places other modules and connects them,
              which is how every design larger than a page is organised.
            </p>
          ),
        },
        'dp-instance': {
          title: 'An instance is a copy of hardware',
          body: (
            <>
              <p>
                Read it left to right: the module to copy, the value of its parameter, a name for this copy, and
                its connections. <code>.d(pc)</code> attaches the port <code>d</code> of the copy to the signal{' '}
                <code>pc</code> in this module. Connections are made by name, so their order does not matter.
              </p>
              <p>
                It looks like a function call and is nothing like one. Nothing is invoked and nothing returns. One
                more copy of the register circuit now exists, permanently wired in.
              </p>
              <p>
                This copy saves the program counter into <code>SEPC</code>, which nothing reads. It is the register
                the previous page said synthesis deletes.
              </p>
            </>
          ),
          readBy: 'Every tool that reports by hierarchy. Instance names such as epc and pcreg appear in reports all the way to signoff.',
        },
        'dp-mux': {
          title: 'Selectors steered by control signals',
          body: (
            <>
              <p>
                <code>pcmux</code> chooses the next program counter: the next instruction in line,{' '}
                <code>pcsum</code>, or the branch target, <code>pcimm_sum</code>. Its select input{' '}
                <code>pcsrc</code> is the branch decision you watched in the lab on the previous page.
              </p>
              <p>
                The second selector can replace that choice with an address named <code>ISR</code>. One level up, in{' '}
                <code>riscv.v</code>, its select input is tied to a constant 0, so it can never choose the other
                side. Constants like that let synthesis simplify the logic they feed.
              </p>
            </>
          ),
        },
        'dp-pc': {
          title: 'The program counter, and a constant',
          body: (
            <>
              <p>
                <code>pcreg</code> is a 32-bit register with a reset: the program counter itself. In the finished
                layout it is 32 flip-flops.
              </p>
              <p>
                <code>pcadder</code> adds <code>32'b100</code> to it: a 32-bit constant written in binary, the
                number 4. Instructions are four bytes long, so this is the address of the next one. A full adder
                module is placed just to add a constant, and because one input never changes, synthesis can build
                something much smaller than a general adder.
              </p>
            </>
          ),
        },
        'dp-regfile': {
          title: 'Wiring slices of the instruction',
          body: (
            <p>
              The register file from the Memory tab, placed once. Its write address is <code>instr[11:7]</code> and
              one read address is <code>instr[24:20]</code>: bits of the instruction, connected directly. RISC-V
              keeps register numbers at fixed positions in every instruction, so no logic is needed to find them.
              The write enable is <code>regwrite</code>, from the controller.
            </p>
          ),
        },
      },
    },
  ];
}

function buildLatchFiles(design: RtlDesignData): AnatomyFile[] {
  const f = design.files;
  return [
    {
      id: 'gcd-source',
      label: 'The source',
      fileName: flowName(f.gcdControl),
      meta: `${lines(f.gcdControl)}. The gcd design used throughout this course.`,
      segments: f.gcdControl.segments,
      notes: {
        'gen-header': {
          title: 'Verilog written by a program',
          body: (
            <p>
              The header says this file was generated from PyMTL, a framework for describing hardware in Python.
              Generated code is common, and it has a recognisable look: names such as{' '}
              <code>current_state__1</code> further down are not ones a person would choose.
            </p>
          ),
        },
        'gen-decl': {
          title: 'Two helper signals',
          body: (
            <p>
              <code>do_sub</code> and <code>do_swap</code> are one bit each. The generator writes even a single bit
              as a range, <code>[0:0]</code>.
            </p>
          ),
        },
        'gen-always': {
          title: 'A block meant as plain logic',
          body: (
            <p>
              <code>always @ (*)</code> again: logic with no clock, here working out the control outputs from the
              current state. It uses <code>=</code>, the blocking assignment, which is the convention for such
              blocks. Inside the block, statements take effect in order, as they would in software.
            </p>
          ),
        },
        'gen-idle': {
          title: 'This branch does not mention them',
          body: (
            <p>
              In the idle state, six outputs are assigned. <code>do_swap</code> and <code>do_sub</code> are not
              among them.
            </p>
          ),
        },
        'gen-calc': {
          title: 'They are assigned in this branch only',
          body: (
            <>
              <p>
                In the calculating state, both are assigned and then used. No other branch assigns them. So what
                are they in the other states?
              </p>
              <p>
                The language has an answer: whatever they were last. Keeping a value is memory, and with no clock
                in this block, the only circuit that can keep one is a latch, the half of a flip-flop from the
                Gates topic. The synthesis tool has to build one, and says so.
              </p>
            </>
          ),
          readBy: 'Synthesis and lint tools.',
        },
      },
    },
    {
      id: 'synth-log',
      label: 'The log',
      fileName: f.synthLog.name,
      meta: `${lines(f.synthLog)}. The synthesis log of the same design, from this course's run of the flow.`,
      segments: f.synthLog.segments,
      notes: {
        'syn-pass': {
          title: 'The step that looks for it',
          body: (
            <p>
              Yosys, the synthesis tool in this flow, turns each <code>always</code> block into gates in a series of
              small steps. This one finds signals that have to keep a value without a clock.
            </p>
          ),
        },
        'syn-warn': {
          title: 'Latch inferred',
          body: (
            <>
              <p>
                One warning per signal. Scroll right: each names the module and the signal, then the source file and
                the line where the block starts, <code>gcd.v:277</code>.
              </p>
              <p>
                It is a warning, not an error. The run continues, and unless someone reads the log, nobody finds
                out.
              </p>
            </>
          ),
          readBy: 'People, and any script that scans logs for known warnings.',
        },
      },
    },
  ];
}

const HABITS: { term: string; text: string }[] = [
  {
    term: 'Statements do not run in order',
    text: 'Every assign and every always block describes circuitry that exists at the same time as all the rest. Their order in the file means nothing. Order matters only inside one always block.',
  },
  {
    term: 'Using a module twice builds it twice',
    text: 'There is no call and no return. Each instance is a separate copy of the hardware, with its own area and its own power. Sharing one copy between two uses takes explicit selectors and control, written by the designer.',
  },
  {
    term: 'Every size is fixed before the chip exists',
    text: 'There is no allocation and no data structure that grows. A for loop is allowed only with constant bounds, and it means build this that many times, not do this that many times.',
  },
  {
    term: 'Width mismatches pass silently',
    text: 'Assign 33 bits to 32 and the top bit is dropped. Assign 1 bit to 32 and it is padded with zeros. The language accepts both without a message. Separate checking tools, called lint, exist largely because of this.',
  },
];

function VerilogFindings({ design }: { design: RtlDesignData }) {
  const latchFiles = useMemo(() => buildLatchFiles(design), [design]);
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Four habits to set aside</SectionHeading>
        <p className={PROSE}>
          Verilog borrows its punctuation from C, and that is the main obstacle to reading it. The text looks like a
          program, but it is a description of parts and the wires between them. Four assumptions from software do
          not carry over.
        </p>
        <dl className="mt-6 grid max-w-5xl grid-cols-1 gap-3 lg:grid-cols-2">
          {HABITS.map((habit) => (
            <div key={habit.term} className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-5 py-4">
              <dt className="text-[16px] font-bold text-ds-ink">{habit.term}</dt>
              <dd className="mt-1.5 text-[14.5px] leading-relaxed text-ds-ink-body">{habit.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12">
        <SectionHeading>The same language, used for testing</SectionHeading>
        <p className={PROSE}>
          Verilog was a simulation language before tools could turn it into gates, and much of it still exists only
          for simulation: delays written as <code>#5</code>, blocks that run once at the start, commands that print
          text or load a file. The part of the language that can become hardware is called the synthesizable
          subset, and the five files above stay inside it.
        </p>
        <p className={PROSE}>
          The trace on the previous page came from the other part. A testbench, a Verilog file that is never built,
          places one copy of the core, supplies its clock, its reset, and a small memory holding the program, and
          prints the signals on every cycle. Checking RTL against its specification this way is called
          verification. It is a discipline of its own, with its own engineers, and this course does not go further
          into it.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Logic that remembers by accident</SectionHeading>
        <p className={PROSE}>
          The register on the second tab left out its final else, and that was fine, because a flip-flop keeps its
          value anyway. The ALU's case statement had a default line, so its output was always assigned. Leave a
          branch out of a block that has no clock, and something different happens. The gcd design in this course
          does exactly that, and its synthesis log reports it.
        </p>
      </section>
      <LabFrame
        title="A warning worth recognising"
        subtitle="The control logic of gcd, and what the synthesis tool said about it"
        provenance="Flow Output"
        provenanceDetail="Verbatim excerpts of gcd.v as shipped with OpenROAD-flow-scripts and of the Yosys log from this course's run of the flow, cut by line range. Line numbers are those of the real files."
      >
        <FileAnatomy files={latchFiles} />
      </LabFrame>
      <section>
        <p className={PROSE}>
          Nothing went wrong this time. The two signals are read only inside the branch that assigns them, so the
          remembered value is never used, the latches are removed as dead logic, and the finished netlist contains
          no latch cells. That outcome depends on the details. A latch that survives is hard to time, hard to test,
          and can behave differently in simulation and on silicon, so most teams require that this warning never
          appears. The usual fix is one line: give every signal a default value at the top of the block.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Other ways RTL gets written</SectionHeading>
        <p className={PROSE}>
          Much new RTL is written in SystemVerilog, a later standard that extends Verilog and keeps everything shown
          here. Its files usually end in .sv. VHDL is an older language with the same role and a more verbose
          syntax. Some teams do not write either by hand: they describe hardware in a general-purpose language and
          generate the Verilog, as the gcd design did from Python.
        </p>
        <p className={PROSE}>
          The step after this one does not care which. Synthesis reads the result as registers and logic, and
          everything downstream sees only that.
        </p>
        <p className={PROSE}>
          <Link to={CONSTRAINTS_PAGE.path} className={NEXT_LINK}>
            Next: the second file every design needs
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </p>
      </section>
    </>
  );
}

export function RtlVerilogPage({ completedChapters, onChapterCompleted }: RtlPageProps) {
  const { data: design, error } = useRtlDesign();
  const files = useMemo(() => (design ? buildVerilogFiles(design) : null), [design]);
  return (
    <TopicShell
      topic={RTL_TOPIC}
      page={VERILOG_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          RTL is written as text, in a hardware description language. The most common one is Verilog. It looks
          enough like C to be misread by anyone who programs, because it describes a circuit that exists all at
          once, not steps that run one after another. This page reads five real files, from the small circuit and
          the processor core of the last two pages, a few lines at a time.
        </p>
      }
    >
      {design && files ? (
        <>
          <LabFrame
            title="Five files, read a few lines at a time"
            subtitle="Select a highlighted part of a file to read what it describes"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the Verilog sources that this course's flow runs synthesize: micro_pipe.v from this repository, and the riscv32i core shipped with OpenROAD-flow-scripts. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>
          <VerilogFindings design={design} />
        </>
      ) : (
        <LoadingNote error={error} what="RTL source excerpts" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(RTL_TOPIC.id, VERILOG_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'no-order',
            prompt:
              'A module has "assign y = a & b;" on line 10 and "assign a = c | d;" on line 20. Which of the two is evaluated first?',
            options: [
              { id: 'a', label: 'Line 10, because it comes first in the file.' },
              { id: 'b', label: 'Line 20, because line 10 needs its result.' },
              { id: 'c', label: 'Neither. Both are gates that exist at the same time, and y follows any change in c or d after the delay of the two gates.' },
            ],
            correctId: 'c',
            explanation:
              'An assign is a permanent connection, not a statement that runs. The order of assigns in a file has no meaning; the circuit is the same either way.',
          },
          {
            id: 'missing-branch',
            prompt:
              'A block that starts with "always @(*)" assigns the signal grant when its if condition is true, and has no else branch. What does synthesis build for grant?',
            options: [
              { id: 'a', label: 'A latch, with a warning in the log, because grant has to keep its old value when the condition is false.' },
              { id: 'b', label: 'A flip-flop, because the signal was declared as reg.' },
              { id: 'c', label: 'Plain logic that outputs 0 when the condition is false.' },
            ],
            correctId: 'a',
            explanation:
              'With no clock in the block, keeping a value needs a latch. The keyword reg decides nothing. Assigning a default value before the if would make this plain logic.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 04  Constraints: saying what fast enough means                              */
/* -------------------------------------------------------------------------- */

function buildConstraintFiles(design: RtlDesignData): AnatomyFile[] {
  const f = design.files;
  const gcd = design.constraints.find((c) => c.id === 'gcd');
  const core = design.constraints.find((c) => c.id === 'riscv32i');
  const gcdPeriod = gcd?.clockPeriodNs ?? 0;
  const gcdIo = gcd?.inputDelayNs ?? 0;
  const gcdInside = gcdPeriod - gcdIo;
  return [
    {
      id: 'written',
      label: 'As written',
      fileName: f.sdcWritten.name,
      meta: `${lines(f.sdcWritten)}, shown whole. The constraints of the gcd design, as its authors wrote them.`,
      segments: f.sdcWritten.segments,
      notes: {
        'sdc-design': {
          title: 'A script, not a table',
          body: (
            <p>
              An SDC file is a script in Tcl, a small scripting language that nearly every chip design tool embeds.
              Each line is a command. That is why the file can hold variables, arithmetic, and loops, and why it
              can contain bugs. This first command names the design the rest applies to.
            </p>
          ),
        },
        'sdc-vars': {
          title: 'The numbers someone chose',
          body: (
            <>
              <p>
                <code>clk_period</code> is the target: {gcdPeriod} ns, about {megahertz(gcdPeriod)}. The unit is not
                stated. It comes from the cell library, and for this one it is nanoseconds.
              </p>
              <p>
                <code>clk_io_pct</code> is the share of each period handed to whatever is outside this block: 20
                percent. On a real project both numbers come from the specification, or from an agreement with the
                owners of the neighbouring blocks.
              </p>
            </>
          ),
        },
        'sdc-port': {
          title: 'Finding an object in the design',
          body: (
            <p>
              Square brackets run a command and substitute its result. <code>get_ports</code> looks up a port of
              the design by name. Constraints always attach to named objects in the design: ports, pins, cells,
              clocks. If the RTL renames <code>clk</code>, this lookup finds nothing.
            </p>
          ),
        },
        'sdc-clock': {
          title: 'The line that sets the speed',
          body: (
            <>
              <p>
                There is a clock called <code>core_clock</code>, it enters at the port <code>clk</code>, and it
                rises every {gcdPeriod} ns. From this one line, tools derive a requirement for every path between
                two flip-flops: settle within one period.
              </p>
              <p>
                Without it there is no requirement at all. Tools would have nothing to check and no reason to
                optimize anything.
              </p>
            </>
          ),
          readBy: 'Every step from synthesis to timing signoff.',
        },
        'sdc-vclk': {
          title: 'A clock with no pin',
          body: (
            <p>
              A second clock with the same period and no port. It is called a virtual clock, and it stands for the
              clock of the registers outside this block: the ones that send its inputs and receive its outputs.
            </p>
          ),
        },
        'sdc-latency': {
          title: 'An estimate of the clock\'s own delay',
          body: (
            <p>
              The clock takes time to travel from its source to the flip-flops. No clock network exists yet when
              this file is written, so the delay is entered as an estimate, {gcd?.virtualClockLatencyNs ?? 0.29} ns.
              It is set on both clocks, so that the registers inside and outside are assumed to get their edges
              equally late.
            </p>
          ),
        },
        'sdc-inputs': {
          title: 'Every input except the clock',
          body: (
            <p>
              One command returns the list of input ports with the clock left out. Remember this line when you read
              the third tab.
            </p>
          ),
        },
        'sdc-io': {
          title: 'Time reserved for the outside',
          body: (
            <>
              <p>
                The expression multiplies the two variables: {gcdIo.toFixed(2)} ns. The first command says every
                input changes that long after the outside clock edge, having spent it in logic outside this block.
                The second says every output is needed that long before the next edge.
              </p>
              <p>
                Either way, a path that crosses the boundary has {gcdInside.toFixed(2)} ns inside this block, not{' '}
                {gcdPeriod}.
              </p>
            </>
          ),
          readBy: 'Every step from synthesis to timing signoff. All of them read this same file.',
        },
      },
    },
    {
      id: 'flow',
      label: 'After the flow',
      fileName: f.sdcFlow.name,
      meta: `${lines(f.sdcFlow)}. The same constraints, as the flow wrote them out for the finished layout.`,
      segments: f.sdcFlow.segments,
      notes: {
        'out-header': {
          title: 'Written by a tool',
          body: (
            <p>
              The flow saves the constraints it holds in memory next to the result of each stage, with a command
              named <code>write_sdc</code>. This copy belongs to the finished layout, and it is the one timing
              signoff reads.
            </p>
          ),
        },
        'out-clock': {
          title: 'The variables are gone',
          body: (
            <p>
              The script has been run, and only its effect is left: a number where the variable was, and the port
              lookup written out in full.
            </p>
          ),
        },
        'out-propagated': {
          title: 'The estimate replaced by the real network',
          body: (
            <p>
              A line the authors never wrote. By this stage the flow has built the clock network, so it tells the
              timing engine to calculate the clock's delay through the real buffers and wires. The estimate for
              this clock is gone from the file.
            </p>
          ),
          readBy: 'Timing analysis, after clock tree synthesis.',
        },
        'out-vclk': {
          title: 'The outside clock keeps its estimate',
          body: (
            <p>
              A clock with no pin has no network to measure, so its {gcd?.virtualClockLatencyNs ?? 0.29} ns stays.
            </p>
          ),
        },
        'out-input': {
          title: 'One line per bit',
          body: (
            <>
              <p>
                The single input-delay command has become {gcd?.inputDelayCount ?? 35} lines, one for each bit of
                each input port. Bits of a bus are named with square brackets and wrapped in braces.
              </p>
              <p>
                The order is alphabetical, not numeric: bit 10 comes straight after bit 0. Anything that reads
                these files has to expect that.
              </p>
            </>
          ),
        },
        'out-output': {
          title: 'The same for outputs',
          body: <p>{gcd?.outputDelayCount ?? 18} lines, one per output bit, each with the same {gcdIo.toFixed(2)} ns.</p>,
        },
        'out-empty': {
          title: 'Two sections with nothing in them',
          body: (
            <p>
              The tool always writes these headings. Environment is where a file states what drives the inputs and
              what load the outputs see. Design Rules is where it limits how slow an edge or how heavy a load may
              be. This design states neither.
            </p>
          ),
        },
      },
    },
    {
      id: 'slip',
      label: 'A slip',
      fileName: f.sdcSlip.name,
      meta: `${lines(f.sdcSlip)}, shown whole. The constraints of the processor core.`,
      segments: f.sdcSlip.segments,
      notes: {
        'slip-head': {
          title: 'The same recipe, for the processor core',
          body: (
            <p>
              A {core?.clockPeriodNs ?? 6} ns clock, about {megahertz(core?.clockPeriodNs ?? 6)}, a virtual clock,
              the same 20 percent for the outside, and a larger estimate for the clock's delay.
            </p>
          ),
        },
        'slip-loop': {
          title: 'A loop meant to collect the inputs',
          body: (
            <>
              <p>
                The intent is clear: start with an empty list, go through all inputs, and add each one that is not
                the clock.
              </p>
              <p>
                In Tcl, a dollar sign in front of a name means the value of that variable, and{' '}
                <code>lappend</code> expects the name itself. As written, it appends to a variable whose name is
                the current value of <code>non_clock_inputs</code>, which is empty. The ports pile up in a variable
                with no name, and <code>non_clock_inputs</code> stays empty.
              </p>
              <p>
                The fix is to delete one character: <code>lappend non_clock_inputs $input</code>.
              </p>
            </>
          ),
        },
        'slip-io': {
          title: 'A command applied to nothing',
          body: (
            <p>
              The input-delay command receives an empty list. It constrains no ports and reports no error. The
              output-delay command asks for the outputs directly, so it works: all {core?.outputDelayCount ?? 99}{' '}
              output bits are constrained, and {core?.inputDelayCount ?? 0} of the {core?.inputBits ?? 65} input
              bits.
            </p>
          ),
        },
      },
    },
    {
      id: 'log',
      label: 'What the flow said',
      fileName: f.flowLog.name,
      meta: `${lines(f.flowLog)}. The log of the floorplan stage, from this course's run of the processor core.`,
      segments: f.flowLog.segments,
      notes: {
        'log-read': {
          title: 'The file is read without complaint',
          body: (
            <p>
              The flow reads its working copy of the constraints. Every command in it is valid, so nothing is
              printed.
            </p>
          ),
        },
        'log-check': {
          title: 'A check the flow runs on its own',
          body: (
            <p>
              Before it optimizes anything, the flow asks the timing engine to audit the constraints against the
              design.
            </p>
          ),
        },
        'log-warn': {
          title: 'Two lines that say the picture is incomplete',
          body: (
            <>
              <p>
                {core?.inputBits ?? 65} input ports have no input delay: every input except the clock. And 995
                endpoints, places where a timing path ends, are covered by no constraint at all.
              </p>
              <p>
                These are warnings. The run continued through placement, routing, and signoff, and produced a
                layout.
              </p>
            </>
          ),
          readBy: 'People, and any dashboard that collects warnings from flow logs.',
        },
      },
    },
  ];
}

function BudgetFigure({ summary }: { summary: ConstraintSummary }) {
  const period = summary.clockPeriodNs;
  const outside = summary.inputDelayNs ?? 0;
  const inside = period - outside;
  const INSIDE = 'bg-ds-mint-tint';
  const OUTSIDE = 'bg-ds-draft';
  const rows: { label: string; parts: { kind: 'inside' | 'outside'; ns: number }[] }[] = [
    { label: 'Register to register, inside the block', parts: [{ kind: 'inside', ns: period }] },
    { label: 'Input pin to a register', parts: [{ kind: 'outside', ns: outside }, { kind: 'inside', ns: inside }] },
    { label: 'Register to an output pin', parts: [{ kind: 'inside', ns: inside }, { kind: 'outside', ns: outside }] },
  ];
  return (
    <figure className="ds-sheet mt-6 max-w-3xl p-5">
      <div className="space-y-4">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="text-[14px] font-semibold text-ds-ink">{row.label}</div>
            <div className="mt-1.5 flex h-11 overflow-hidden rounded-[10px] border-[1.5px] border-ds-ink-line">
              {row.parts.map((part, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-center font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink ${
                    part.kind === 'inside' ? INSIDE : OUTSIDE
                  } ${i > 0 ? 'border-l-[1.5px] border-ds-ink-line' : ''}`}
                  style={{ width: `${(part.ns / period) * 100}%` }}
                >
                  {part.ns.toFixed(2)} ns
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ds-ink-body">
        <span className="flex items-center gap-2.5">
          <span className={`h-3 w-3 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line ${INSIDE}`} aria-hidden />
          Available to this block
        </span>
        <span className="flex items-center gap-2.5">
          <span className={`h-3 w-3 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line ${OUTSIDE}`} aria-hidden />
          Reserved for logic outside it
        </span>
      </div>
      <figcaption className="mt-3 border-t-[1.5px] border-ds-line pt-3 text-[13.5px] leading-relaxed text-ds-muted">
        One {period.toFixed(2)} ns clock period of {summary.designName}, as its constraint file divides it. The time
        for a flip-flop to put its value out, and the setup time of the one that captures it, still come out of the
        share available to the block.
      </figcaption>
    </figure>
  );
}

function OutcomeTable({ constraints }: { constraints: ConstraintSummary[] }) {
  const cell = 'px-4 py-3 font-ds-mono text-[13px] tabular-nums text-ds-ink';
  const chip = 'inline-block rounded-[8px] border-[1.5px] border-ds-ink-line px-3 py-2 font-ds-sans text-[13px] font-semibold leading-none text-ds-ink';
  return (
    <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          The constraints of this course's three designs, and what the flow made of them
        </caption>
        <thead>
          <tr className="border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
            <th scope="col" className="px-5 py-2.5 font-bold">Design</th>
            <th scope="col" className="px-4 py-2.5 font-bold">Clock period</th>
            <th scope="col" className="px-4 py-2.5 font-bold">Input bits constrained</th>
            <th scope="col" className="px-4 py-2.5 font-bold">Output bits constrained</th>
            <th scope="col" className="px-5 py-2.5 font-bold">Slowest checked path</th>
          </tr>
        </thead>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {constraints.map((c) => {
            const met = c.wnsSetupNs >= 0;
            const inputsComplete = c.inputDelayCount === c.inputBits;
            return (
              <tr key={c.id} className="align-middle">
                <th scope="row" className="px-5 py-3">
                  <span className="block font-ds-mono text-[13.5px] font-bold text-ds-ink">{c.designName}</span>
                  <span className="mt-0.5 block text-[13px] font-normal text-ds-muted">{c.name}</span>
                </th>
                <td className={cell}>
                  {c.clockPeriodNs.toFixed(1)} ns
                  <span className="ml-2 font-ds-sans text-ds-muted">{megahertz(c.clockPeriodNs)}</span>
                </td>
                <td className={cell}>
                  {inputsComplete ? (
                    `${c.inputDelayCount} of ${c.inputBits}`
                  ) : (
                    <span className={`${chip} bg-ds-amber`}>
                      {c.inputDelayCount} of {c.inputBits}
                    </span>
                  )}
                </td>
                <td className={cell}>
                  {c.outputDelayCount} of {c.outputBits}
                </td>
                <td className="px-5 py-3">
                  <span className={`${chip} ${met ? 'bg-ds-mint' : 'bg-ds-rose'}`}>
                    {met ? 'Met, with' : 'Missed by'} {Math.abs(c.wnsSetupNs).toFixed(2)} ns{met ? ' to spare' : ''}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ConstraintFindings({ design }: { design: RtlDesignData }) {
  const gcd = design.constraints.find((c) => c.id === 'gcd');
  const core = design.constraints.find((c) => c.id === 'riscv32i');
  return (
    <>
      {gcd && (
        <section className="mt-12">
          <SectionHeading>A clock period is a budget</SectionHeading>
          <p className={PROSE}>
            A block is rarely a whole chip. Its inputs come from registers in some other block, through logic that
            takes time, and its outputs feed logic elsewhere before they reach a register. A signal that crosses the
            boundary has one clock period for the entire trip, and the two sides have to share it. The input and
            output delays in the constraint file are that agreement, seen from inside this block.
          </p>
          <BudgetFigure summary={gcd} />
          <p className={`${PROSE} !mt-5`}>
            When the owners of two neighbouring blocks each assume the other will be quick, both blocks pass their
            own timing and the chip fails where they meet. Dividing the period between blocks, called time
            budgeting, is one of the first things settled on a large design, and it is written down in files like
            this one.
          </p>
        </section>
      )}

      <section className="mt-12">
        <SectionHeading>A constraint is a request</SectionHeading>
        <p className={PROSE}>
          Nothing guarantees that a design can meet what its constraint file asks. The flow tries, and timing
          analysis reports how close it came. The three designs in this course show three different outcomes.
        </p>
        <OutcomeTable constraints={design.constraints} />
        <p className={`${PROSE} !mt-5`}>
          The small pipeline has time to spare. The gcd design asks for {gcd ? megahertz(gcd.clockPeriodNs) : 'more'}{' '}
          from a 130 nm library and misses. The processor core misses by less, and its row hides a second problem:
          the number describes only the paths the tool was told to check.
        </p>
      </section>

      {core && (
        <section className="mt-12">
          <SectionHeading>What a missing constraint costs</SectionHeading>
          <p className={PROSE}>
            Because of the slip on the third tab, no path that starts at an input pin of the core is checked
            against the clock. Those inputs are where each instruction arrives from the instruction memory and
            where data arrives from the data memory, two of the blocks on the long chain that the processor page
            described. The reported miss of {Math.abs(core.wnsSetupNs).toFixed(2)} ns covers the paths that start
            at a flip-flop, and says nothing about the rest.
          </p>
          <p className={PROSE}>
            That makes a missing constraint worse than a wrong one. A constraint that is too tight produces
            violations, and someone looks at violations. A constraint that is absent produces a clean report. The
            tools did notice, in two lines of a log, at a stage where nobody was reading for it.
          </p>
          <p className={PROSE}>
            This is the reason constraint files are reviewed and version-controlled like source code, why flows run
            constraint checks as a step of their own, and why counts of unconstrained endpoints belong on the same
            dashboard as slack.
          </p>
          <p className={PROSE}>
            The Timing topic returns to these files from the other side, and shows how the clock period and the
            cell library together produce every number in a timing report:{' '}
            <Link to="/learn/timing/constraints" className="font-semibold text-ds-mint-deep underline">
              SDC and Liberty in timing analysis
            </Link>
            .
          </p>
        </section>
      )}
    </>
  );
}

export function RtlConstraintsPage({ completedChapters, onChapterCompleted }: RtlPageProps) {
  const { data: design, error } = useRtlDesign();
  const files = useMemo(() => (design ? buildConstraintFiles(design) : null), [design]);
  return (
    <TopicShell
      topic={RTL_TOPIC}
      page={CONSTRAINTS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          RTL states what a design computes on each clock edge. It does not say how often the edges come, or when
          signals arrive from outside. That is stated in a second, much shorter file, in a format called SDC. Every
          tool from synthesis to signoff reads it, and it defines what each of them counts as success. This page
          reads the constraint files of two designs in this course, one of which contains a mistake.
        </p>
      }
    >
      {design && files ? (
        <>
          <LabFrame
            title="Constraint files, before and after the flow"
            subtitle="Select a highlighted part of a file to read what it asks for"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the constraint files shipped with OpenROAD-flow-scripts for its gcd and riscv32i designs, of the constraints the flow wrote for the finished gcd layout, and of the floorplan log from this course's run of riscv32i. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <ConstraintFindings design={design} />

          <DependsOnThis
            intro="RTL and constraints are the two inputs written by people. Everything after this point is produced by tools from them, so a change to either one travels through the whole flow."
            items={[
              {
                consumer: 'Logic synthesis',
                reads: 'The RTL, to work out which registers and what logic the design needs. The constraints, to decide how much area to spend making each path fast.',
                rerun: 'Any RTL change means synthesizing again, and every later step starts over from the new netlist. A tighter clock can change which cells are chosen across the whole design.',
              },
              {
                consumer: 'Equivalence checking',
                reads: 'The RTL, as the reference that every later netlist is compared against.',
                rerun: 'A new RTL version makes every earlier proof void, since each one compared a netlist with the old reference.',
              },
              {
                consumer: 'Floorplanning, placement, clock tree, and routing',
                reads: 'The port list of the top module, which becomes the pins of the block. The constraints, to know which net is a clock and which paths need the most effort.',
                rerun: 'Changed constraints change where optimization effort goes, so placement and routing results differ even if the logic is identical.',
              },
              {
                consumer: 'Timing signoff',
                reads: 'The constraints, as the definition of pass and fail for every path.',
                rerun: 'Editing one line of the constraints can turn a passing design into a failing one, or the reverse, without a single wire moving. Timing results are meaningful only together with the version of the constraints they were run against.',
              },
              {
                consumer: 'Power analysis',
                reads: 'The clock period, which sets how often the registers and the clock network switch.',
                rerun: 'A new clock target changes the power estimate along with the timing.',
              },
              {
                consumer: 'Late fixes',
                reads: 'The difference between the old RTL and the new, so that the existing netlist and layout can be patched in place.',
                rerun: 'A late RTL change that is too large to patch sends the block back through synthesis and the whole of implementation.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you operated or read in this topic."
            terms={[
              { term: 'RTL', said: '"R-T-L", "the code"', meaning: 'Register-transfer level: a design described as registers and the logic between them. Also used for the source files themselves.' },
              { term: 'Verilog and SystemVerilog', said: '"dot v", "dot s-v", "HDL"', meaning: 'The hardware description languages most RTL is written in. SystemVerilog is the later standard and includes Verilog.' },
              { term: 'Module and instance', said: '"inst", "hierarchy"', meaning: 'A module is a described block. An instance is one placed copy of it. The tree of instances inside instances is the design hierarchy.' },
              { term: 'Combinational logic', said: '"comb logic", "a cloud of logic"', meaning: 'Gates with no memory, whose outputs depend only on their present inputs. Everything that is not a register.' },
              { term: 'Synchronous', meaning: 'A design in which stored values change only at clock edges. Nearly all digital logic is built this way.' },
              { term: 'Pipeline stage', said: '"stage", "latency"', meaning: 'The logic between two ranks of registers. Latency is how many clock cycles a result takes to come out.' },
              { term: 'Critical path', said: '"the crit path", "worst path"', meaning: 'The slowest path between two registers. It sets the shortest clock period the design can run with.' },
              { term: 'Architecture and microarchitecture', said: '"the spec", "micro-arch", "uarch"', meaning: 'Architecture is what the machine does, as software sees it. Microarchitecture is how it is organised to do it: stages, blocks, what is stored where.' },
              { term: 'Synthesizable', meaning: 'Written in the part of the language that tools can turn into gates. Testbench code is not.' },
              { term: 'Testbench', said: '"T-B", "D-V", "verification"', meaning: 'Simulation-only code that drives a design and checks its outputs. The work of doing so is design verification.' },
              { term: 'Inferred latch', said: '"latch inferred"', meaning: 'A storage element the tool had to build because a block without a clock left a signal unassigned in some branch. Almost always unintended.' },
              { term: 'Lint', said: '"lint clean"', meaning: 'Automatic checks of RTL for suspicious constructs: width mismatches, inferred latches, unused signals. Run before synthesis.' },
              { term: 'RTL freeze', meaning: 'The point in a project after which the RTL changes only through controlled, individually approved fixes.' },
              { term: 'SDC', said: '"S-D-C", "the constraints"', meaning: 'The Tcl file that states clocks, input and output timing, and exceptions. Read by every tool from synthesis to signoff.' },
              { term: 'Virtual clock', meaning: 'A clock defined with no pin, standing for the clock of the registers outside the block. Input and output delays are measured against it.' },
              { term: 'Input and output delay', said: '"I/O constraints", "I/O budget"', meaning: 'The part of the clock period used by logic outside the block, before an input arrives or after an output leaves.' },
              { term: 'Clock latency', said: '"insertion delay", "ideal" and "propagated" clocks', meaning: 'The time the clock takes to reach the flip-flops. An ideal clock uses an estimate; a propagated clock is calculated through the real clock network.' },
              { term: 'Unconstrained', said: '"unconstrained endpoints", "check timing"', meaning: 'A path or endpoint that no constraint covers, and that timing analysis therefore never reports as failing.' },
              { term: 'Timing exception', said: '"false path", "multicycle path"', meaning: 'A constraint that tells the tools to skip a path or to give it more than one clock period. Powerful, and dangerous when wrong, for the same reason as a missing constraint.' },
            ]}
          />

          <RunItYourself
            summary="Read the sources, find the latch warning, and reproduce the Tcl slip."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, which ships these designs and their constraint files. It is several gigabytes."
            steps={[
              {
                label: 'Start a shell in the image and go to the folder of example designs.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow/designs',
              },
              {
                label: 'Print the register module and the gcd constraint file from this page.',
                code: 'cat src/riscv32i/flopenr.v sky130hd/gcd/constraint.sdc',
              },
              {
                label: 'Let Yosys read the gcd RTL as registers and logic, before any cell library is involved.',
                code: '/OpenROAD-flow-scripts/tools/install/yosys/bin/yosys -p "read_verilog src/gcd/gcd.v; hierarchy -top gcd; proc; flatten; opt_clean; stat" | tail -26',
              },
              {
                label: 'Run the same command again and keep only the latch warnings.',
                code: '/OpenROAD-flow-scripts/tools/install/yosys/bin/yosys -p "read_verilog src/gcd/gcd.v; hierarchy -top gcd; proc" | grep "Latch inferred"',
              },
              {
                label: 'Reproduce the slip from the processor core\'s constraint file in two lines of Tcl, with and without the dollar sign.',
                code: `echo 'set x [list]; lappend $x a; puts "x is <$x>"' | tclsh\necho 'set x [list]; lappend x a; puts "x is <$x>"' | tclsh`,
              },
            ]}
            outro="The statistics list 3 cells of type $dff, which are registers of several bits each, 44 selectors ($mux), one subtractor ($sub), and one comparator ($lt): the gcd design before any gate has been chosen. The last step prints an empty list, then a list holding one item."
          />
        </>
      ) : (
        <LoadingNote error={error} what="constraint file excerpts" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(RTL_TOPIC.id, CONSTRAINTS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'io-budget',
            prompt:
              'A block has a 2.0 ns clock. Its constraint file sets an input delay of 0.5 ns on the port data_in. How long does the logic between data_in and the first register inside the block have?',
            options: [
              { id: 'a', label: 'About 1.5 ns, less the setup time of that register. The other 0.5 ns is assumed to be used outside the block.' },
              { id: 'b', label: '2.0 ns. The input delay is added on top of the clock period.' },
              { id: 'c', label: '0.5 ns. The input delay is the time allowed inside the block.' },
            ],
            correctId: 'a',
            explanation:
              'An input delay says how late in the cycle the signal arrives at the pin. What is left of the period belongs to the block.',
          },
          {
            id: 'clean-report',
            prompt:
              'A timing report for a block shows no violations. The flow log contains the line "There are 65 input ports missing set_input_delay." What can you conclude?',
            options: [
              { id: 'a', label: 'The block meets timing. Warnings in a log do not affect the report.' },
              { id: 'b', label: 'Only the constrained paths meet timing. Paths that start at those inputs were never checked, so the report says nothing about them.' },
              { id: 'c', label: 'The run failed, and the report should be discarded.' },
            ],
            correctId: 'b',
            explanation:
              'Timing analysis checks only what the constraints describe. A path with no constraint cannot fail, which is why unconstrained paths have to be counted and reviewed separately.',
          },
        ]}
      />
    </TopicShell>
  );
}
