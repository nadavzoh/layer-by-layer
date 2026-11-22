import { useMemo } from 'react';
import type { RtlExcerpt, SynthesisDesignData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import {
  NETLIST_PAGE,
  SYNTHESIS_TOPIC,
  um2,
  useSynthesisDesign,
  type SynthesisPageProps,
} from '../components/synthesis/shared';

/* -------------------------------------------------------------------------- */
/* 03  The files: reading a gate netlist                                       */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function fileName(ex: RtlExcerpt): string {
  return ex.path.split('/').pop() ?? ex.name;
}

function buildFiles(design: SynthesisDesignData): AnatomyFile[] {
  const f = design.files;
  const check = design.flowCheck;
  const small = design.designs.find((d) => d.id === 'micro_pipe');
  const core = design.designs.find((d) => d.id === 'riscv32i');
  const gcd = design.designs.find((d) => d.id === 'gcd');
  const { variants, synthesisPick, finalPick } = design.adders;
  const before = variants.find((v) => v.id === synthesisPick) ?? variants[0];
  const after = variants.find((v) => v.id === finalPick) ?? variants[0];
  const added = small ? small.finalCells - small.synthCells : 0;
  return [
    {
      id: 'netlist',
      label: 'The netlist',
      fileName: fileName(f.netlist),
      meta: `${lines(f.netlist)}. micro_pipe as synthesis wrote it: ${check.cells} cells.`,
      segments: f.netlist.segments,
      notes: {
        'nl-header': {
          title: 'Still Verilog, with one module',
          body: (
            <>
              <p>
                A netlist is written in the same language as the RTL, using only its plainest part: a module, its
                ports, wires, and instances of other modules. There is no always block and no arithmetic anywhere in
                the file.
              </p>
              <p>
                The lines in (* *) brackets are attributes: notes that tools attach to whatever follows. The one
                named src records where in the source this module came from, as file, line, and column.
              </p>
            </>
          ),
          readBy: 'Every later tool. They all take a netlist in this form.',
        },
        'nl-port': {
          title: 'A port, and where it came from',
          body: (
            <p>
              The clock input, declared once as a port and once as a wire. Its attribute points to line 12 of
              micro_pipe.v, starting at column 23, which is the word clk in the port list. Attributes like this let a tool
              lead you from a piece of the netlist back to the line of RTL that caused it. Not every tool keeps
              them.
            </p>
          ),
        },
        'nl-anon': {
          title: 'Wires the tool invented',
          body: (
            <>
              <p>
                Names made of underscores and a number belong to wires that exist only inside the rebuilt logic. No
                line of the RTL corresponds to them.
              </p>
              <p>
                The numbers are not stable. Running the same recipe again for the first page of this topic produced
                the same {check.cells} cells with different numbers on some of them. Never store such a name and
                expect to find the same thing behind it in the next run.
              </p>
            </>
          ),
        },
        'nl-escaped': {
          title: 'One wire, with brackets in its name',
          body: (
            <>
              <p>
                In the RTL, a_r was a register four bits wide. The netlist has four separate one-bit wires in its
                place. A backslash starts a name that may contain any character, and the name ends at the next
                space. So this wire is called a_r[0], brackets included. It is not bit 0 of anything.
              </p>
              <p>
                The backslash and the closing space are not part of the name, and tools differ in whether they show
                them. This is the most common reason that names from two tools fail to match.
              </p>
            </>
          ),
        },
        'nl-cell': {
          title: 'One logic cell',
          body: (
            <>
              <p>
                An instance reads left to right: the library cell, a name for this copy of it, then every pin with
                the wire attached to it. The cell a21o computes (A1 AND A2) OR B1, and its output pin is X.
              </p>
              <p>
                This one drives next_cry, the carry out of the addition. That wire still exists after
                optimization, so it kept its name from the RTL.
              </p>
            </>
          ),
          readBy: 'Placement, which gives each instance a position, and routing, which builds each wire.',
        },
        'nl-adder': {
          title: 'A full adder, placed before mapping',
          body: (
            <>
              <p>
                The cell fa adds three one-bit inputs and gives a sum and a carry. Its three inputs here are op_r
                and the lowest bits of a_r and b_r: the first column of a + b + op, in one cell.
              </p>
              <p>
                Its src attribute does not point to the RTL. It points to a file of the flow that tells synthesis
                which library cell to use for an adder. The step that produced each cell can often be read off in
                this way.
              </p>
            </>
          ),
        },
        'nl-flop': {
          title: 'A flip-flop that kept its name',
          body: (
            <>
              <p>
                The instance name is the register name from the RTL, a_r[0], followed by a suffix that the tool
                added. The suffix is its own shorthand for the kind of flip-flop: rising clock edge, reset to 0
                when the reset pin is low.
              </p>
              <p>
                Its three inputs are wired straight to ports: CLK to clk, D to a[0], RESET_B to rst_n. Compare
                this instance with the same one on the After layout tab.
              </p>
            </>
          ),
          readBy: 'Timing reports and equivalence checking, which both identify registers by these names.',
        },
        'nl-end': {
          title: 'The whole design',
          body: (
            <p>
              {f.netlist.lineCount} lines for {check.cells} cells. The processor core's netlist has{' '}
              {core ? core.synthCells.toLocaleString('en-US') : 'thousands of'} cells and runs to tens of thousands
              of lines, in exactly this form.
            </p>
          ),
        },
      },
    },
    {
      id: 'stat',
      label: 'The report',
      fileName: fileName(f.stat),
      meta: `${lines(f.stat)}, shown whole. What synthesis says about the netlist it wrote.`,
      segments: f.stat.segments,
      notes: {
        'st-title': {
          title: 'The output of one command',
          body: (
            <p>
              Reports like this are not a separate product. This one is what the command stat printed, saved to a
              file. The 23 means it was the 23rd step of the synthesis run. Every flow has an equivalent, and it is
              usually the first file anyone opens after a synthesis run.
            </p>
          ),
        },
        'st-legend': {
          title: 'Four columns, two of them redundant here',
          body: (
            <p>
              Counts and areas are given twice: for the module with everything inside it, and for the module alone.
              This design was flattened into a single module, so the two pairs are equal. In a design that keeps
              its hierarchy, the difference shows how much of a block sits in its sub-blocks.
            </p>
          ),
        },
        'st-wires': {
          title: 'Wires and ports',
          body: (
            <p>
              45 wires, of which 29 are public: they carry a name from the RTL. The other 16 were invented by the
              tool. The 9 ports are 18 bits wide in total, because a, b, and result are four bits each.
            </p>
          ),
        },
        'st-cells': {
          title: 'The headline numbers',
          body: (
            <>
              <p>
                {check.cells} cells with a combined area of {check.areaUm2.toFixed(3)} um2. This is the first
                measure of how large the design is, and what every later estimate starts from.
              </p>
              <p>
                The area is a sum of the cell areas stated in the library file. It contains no wires and no space
                between cells, so the finished block will be larger.
              </p>
            </>
          ),
          readBy: 'Floorplanning, which sizes the block from this area.',
        },
        'st-types': {
          title: 'One line per kind of cell',
          body: (
            <p>
              The count and total area of each cell used. The 16 flip-flops take 400.384 um2, or 25.024 um2 each,
              which is more than three times the area of an a21o cell. In the names, the number after the last
              underscore is the drive strength, as in the Standard Cells topic.
            </p>
          ),
        },
        'st-area': {
          title: 'How much of it is storage',
          body: (
            <p>
              Flip-flops are {check.sequentialSharePct.toFixed(0)} percent of the area of this small pipeline. For
              the processor core the figure is {core ? core.sequentialSharePct.toFixed(0) : 'about 50'} percent and
              for gcd {gcd ? gcd.sequentialSharePct.toFixed(0) : 'about 44'} percent. A high share means there is
              little logic for the tools to improve.
            </p>
          ),
        },
      },
    },
    {
      id: 'final',
      label: 'After layout',
      fileName: fileName(f.final),
      meta: `${lines(f.final)}. The same design at the end of the flow: ${small ? small.finalCells : 'more'} cells.`,
      segments: f.final.segments,
      notes: {
        'fn-header': {
          title: 'Another tool, another layout of the text',
          body: (
            <p>
              This file was written by the place and route tool. It is the same language and describes the same
              module, but the ports are listed in another order, instances are laid out differently, and the
              attributes are gone. A program that reads netlists has to parse the language. It cannot rely on how
              one tool arranges its lines.
            </p>
          ),
        },
        'fn-nets': {
          title: 'Wires that synthesis never made',
          body: (
            <p>
              Names beginning with net belong to wires created after synthesis, when a buffer was inserted and the
              wire it sits on had to be cut in two.
            </p>
          ),
        },
        'fn-flop': {
          title: 'The same flip-flop, rewired',
          body: (
            <>
              <p>
                The instance name is unchanged, which is how you find it again. All three of its inputs now come
                from somewhere else. D is fed by net1, the output of a buffer on the input pin. RESET_B comes from
                a buffer on the reset pin.
              </p>
              <p>
                CLK is no longer the port clk. It is clknet_1_0__leaf_clk, one end branch of a clock tree that did
                not exist at synthesis.
              </p>
            </>
          ),
        },
        'fn-clock': {
          title: 'A clock tree, in four cells',
          body: (
            <>
              <p>
                One buffer takes the clock port and drives two more. One of those drives 7 of the flip-flops and
                the other drives 9. The fourth cell has only its input connected: it sits on the lighter branch as
                a load, to even the two out.
              </p>
              <p>
                These cells were added by clock tree synthesis, a step of implementation covered later in this
                course.
              </p>
            </>
          ),
        },
        'fn-input': {
          title: 'A buffer behind every input pin',
          body: (
            <p>
              The flow places a buffer between each input port and the logic it feeds, so that the block presents
              one small, known load to whatever drives it. There are eleven, one per input bit other than the
              clock.
            </p>
          ),
        },
        'fn-output': {
          title: 'And one in front of every output pin',
          body: (
            <p>
              Six more buffers drive the outputs. With the four clock cells that makes {added} cells added since
              synthesis. The {check.cells} cells that synthesis chose are all still here, unchanged. In larger
              designs the later steps resize and replace those too.
            </p>
          ),
        },
      },
    },
    {
      id: 'swap',
      label: 'A later swap',
      fileName: fileName(f.swapLog),
      meta: `${lines(f.swapLog)}. Seven lines from the log of the step after synthesis, for gcd.`,
      segments: f.swapLog.segments,
      notes: {
        'sw-command': {
          title: 'A command that replaces arithmetic',
          body: (
            <p>
              The previous page compared four circuits for the subtractor of gcd. Synthesis instantiated one and
              left the others in the netlist. This command, run at the start of floorplanning, may exchange one for
              another on paths that fail their setup check.
            </p>
          ),
        },
        'sw-analysis': {
          title: 'What it found',
          body: (
            <p>
              With the first timing estimate of the flow, 84 endpoints miss the clock period, and one arithmetic
              block lies on the failing paths. The tool then runs a consistency check on its own swap, which
              passes.
            </p>
          ),
        },
        'sw-result': {
          title: 'The netlist has changed',
          body: (
            <>
              <p>
                {before.label} was replaced by {after.label}: {after.cells - before.cells} more cells and{' '}
                {um2(after.areaUm2 - before.areaUm2)} um2 more area, for a shorter slowest path.
              </p>
              <p>
                From this line on, the design in the tool is not the netlist that synthesis wrote. Anything that
                compares the two, such as an equivalence check, has to expect a difference in structure and prove
                that the function is unchanged.
              </p>
            </>
          ),
        },
      },
    },
  ];
}

const HANDLING: { term: string; text: string }[] = [
  {
    term: 'Parse names, do not pattern-match them',
    text: 'A name may contain brackets, dots, and dollar signs. The gcd netlist has a flip-flop called ctrl.state.out[0]$_DFF_P_, where the dots are left over from modules that were merged. The same object can appear with a backslash in one file and without it in a report, and tools do not agree on whether levels of hierarchy are separated by dots or by slashes.',
  },
  {
    term: 'Key on registers and ports, not on logic',
    text: 'Register and port names survive from the RTL to the finished layout. The numbered names of logic cells and wires change from run to run, and the cells themselves are resized, duplicated, and removed along the way.',
  },
  {
    term: 'Record which step wrote the file',
    text: 'A design has a netlist after synthesis, another after placement, another after the clock tree, another after routing. Flows keep them apart by file name. A cell count, an area, or an instance name means little without knowing which one it was read from.',
  },
  {
    term: 'Expect size',
    text: 'This format spends several lines on every cell. The processor core, a small design, already has a netlist of more than 36,000 lines. Blocks with millions of cells produce files of hundreds of megabytes and more, usually kept compressed.',
  },
];

function NetlistFindings() {
  return (
    <section className="mt-12">
      <SectionHeading>Handling netlists in software</SectionHeading>
      <p className={PROSE}>
        The netlist is the file that the most tools read and the most scripts take apart. Four properties of it
        cause most of the trouble.
      </p>
      <dl className="mt-6 grid max-w-5xl grid-cols-1 gap-3 lg:grid-cols-2">
        {HANDLING.map((item) => (
          <div key={item.term} className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-5 py-4">
            <dt className="text-[16px] font-bold text-ds-ink">{item.term}</dt>
            <dd className="mt-1.5 text-[14.5px] leading-relaxed text-ds-ink-body">{item.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function SynthesisNetlistPage({ completedChapters, onChapterCompleted }: SynthesisPageProps) {
  const { data: design, error } = useSynthesisDesign();
  const files = useMemo(() => (design ? buildFiles(design) : null), [design]);
  return (
    <TopicShell
      topic={SYNTHESIS_TOPIC}
      page={NETLIST_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Synthesis leaves two things behind: the netlist, and a short report about it. The netlist is the form in
          which a design travels through the rest of the flow, and each step hands on a changed copy. This page
          reads the netlist of the smallest design in this course as synthesis wrote it, then the same design at
          the end of the flow.
        </p>
      }
    >
      {design && files ? (
        <>
          <LabFrame
            title="One design, before and after layout"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the netlist and report that synthesis wrote for micro_pipe, of the netlist the flow wrote for its finished layout, and of the floorplan log for gcd, all from this course's run of the flow. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <NetlistFindings />

          <DependsOnThis
            intro="From here on, no tool reads the RTL to build anything. The netlist is the design, and a new netlist from synthesis restarts everything after it."
            items={[
              {
                consumer: 'Equivalence checking',
                reads: 'The netlist, to prove that it computes the same function as the RTL.',
                rerun: 'Every new netlist needs a new proof, whether synthesis wrote it or a later step edited it.',
              },
              {
                consumer: 'Floorplanning',
                reads: 'The total cell area from the report, to decide how large the block must be, and the port list, to place its pins.',
                rerun: 'If the area grows past what the floorplan allowed for, the block has to be made larger or the logic smaller.',
              },
              {
                consumer: 'Placement and timing repair',
                reads: 'Every instance and every wire. Placement decides where each cell goes. Timing repair then resizes cells and adds buffers.',
                rerun: 'These steps write their own netlist. Their work is lost when synthesis runs again, since it was done on cells that no longer exist.',
              },
              {
                consumer: 'Clock tree synthesis',
                reads: 'The clock pin of every flip-flop in the netlist.',
                rerun: 'Adds the clock buffers seen on this page. A change in the number or grouping of flip-flops means a new tree.',
              },
              {
                consumer: 'Timing and power analysis',
                reads: 'The netlist together with the library file, to add up delays and switching along real cells.',
                rerun: 'Results from the synthesis netlist are estimates made without wires. The same analysis is repeated on each later netlist, and only the last one counts for signoff.',
              },
              {
                consumer: 'Late fixes',
                reads: 'Instance and wire names, to describe a small change as edits to the existing netlist.',
                rerun: 'A fix written against one netlist does not apply to another, because the names it refers to may not exist there.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you stepped through or read in this topic."
            terms={[
              { term: 'Synthesis', said: '"synth", "logic synthesis"', meaning: 'Turning RTL into a netlist of cells from one library. Also used for the run itself: "synth finished overnight".' },
              { term: 'Netlist', said: '"the gates", "gate-level", "dot v"', meaning: 'The design as instances of library cells and the wires between them. Each step of implementation writes its own version.' },
              { term: 'Elaboration', said: '"elab"', meaning: 'The first step: reading the RTL and working out which registers and operators it describes. Many RTL mistakes, such as a missing module or mismatched widths, are reported here.' },
              { term: 'Generic gates', said: '"technology-independent", "unmapped"', meaning: 'The intermediate form made of abstract AND, OR, and XOR gates, before any library cell has been chosen.' },
              { term: 'Technology mapping', said: '"mapping", "tech map"', meaning: 'Covering the generic gates with real cells from the library. A design that has been through it is called mapped.' },
              { term: 'Instance, net, and pin', said: '"inst", "cell"', meaning: 'An instance is one placed copy of a cell. A net is a wire. A pin is a connection point on an instance. These three words describe everything in a netlist.' },
              { term: 'Flatten', said: '"flat", "ungroup", "keep hierarchy"', meaning: 'Dissolving module boundaries so that optimization can cross them. The opposite choice keeps a block intact so it can be found and replaced.' },
              { term: 'Escaped name', said: '"escaped identifier"', meaning: 'A name starting with a backslash, which may then contain any character up to the next space. Common in netlists and a common cause of mismatched names.' },
              { term: 'Optimized away', said: '"removed", "swept", "constant-propagated"', meaning: 'Said of logic or registers that synthesis deleted because they could not affect any output.' },
              { term: 'QoR', said: '"Q-O-R", "quality of results"', meaning: 'The numbers by which runs are compared: area, timing, power, and sometimes run time. "The QoR got worse" means one of them did.' },
              { term: 'Area-driven and timing-driven', said: '"area recovery", "effort"', meaning: 'What the tool has been told to favour. Area recovery is the pass that makes cells small again wherever the timing allows.' },
              { term: 'dont_use', said: '"the don\'t-use list"', meaning: 'Library cells the tools are forbidden to pick. A related setting, dont_touch, marks instances or wires that the tools may not alter.' },
              { term: 'Sizing', said: '"upsize", "downsize"', meaning: 'Exchanging a cell for the same function at another drive strength. The most frequent edit made to a netlist after synthesis.' },
              { term: 'Buffering', said: '"buffer insertion", "buffer tree"', meaning: 'Adding cells that only repeat a signal, to drive a long wire or many inputs. Most cells added after synthesis are buffers.' },
              { term: 'Wire load model and physical synthesis', said: '"W-L-M", "physically aware"', meaning: 'Two ways for synthesis to estimate wires it cannot see: a table of guesses, or a quick trial placement.' },
              { term: 'Tie cell', said: '"tie-high", "tie-low"', meaning: 'A cell whose only job is to supply a constant 1 or 0 to pins that need one. In SKY130 it is named conb.' },
            ]}
          />

          <RunItYourself
            summary="Synthesize gcd with the flow, read its report, and map it to NAND gates by hand."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes. Synthesis of gcd takes a few seconds."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the synthesis step of the flow for gcd on SKY130.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk synth',
              },
              {
                label: 'Print the last lines of the report: total area, and the share taken by flip-flops.',
                code: 'tail -n 4 reports/sky130hd/gcd/base/synth_stat.txt',
              },
              {
                label: 'List the modules in the netlist: the four subtractor circuits from the previous page, and gcd itself.',
                code: 'grep "^module" results/sky130hd/gcd/base/1_2_yosys.v',
              },
              {
                label: 'Find a flip-flop and read its instance name.',
                code: 'grep -A4 "dfxtp_1 " results/sky130hd/gcd/base/1_2_yosys.v | head -n 5',
              },
              {
                label: 'Run Yosys by hand, with no library, and ask for the logic in NAND gates and inverters only.',
                code: '/OpenROAD-flow-scripts/tools/install/yosys/bin/yosys -q -p "read_verilog designs/src/gcd/gcd.v; synth -flatten -top gcd; abc -g NAND; opt_clean; tee -o /dev/stdout stat"',
              },
            ]}
            outro="The report ends with a chip area of 2313.4688 for gcd, 44.13 percent of it flip-flops. The flip-flop is named \ctrl.state.out[0]$_DFF_P_, after a register of the RTL. The last step lists 291 generic NAND gates, 107 inverters, and 35 flip-flops. The ten entries named $scopeinfo are bookkeeping, not gates."
          />
        </>
      ) : (
        <LoadingNote error={error} what="netlist excerpts" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(SYNTHESIS_TOPIC.id, NETLIST_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'escaped',
            prompt: 'A netlist contains the line "wire \\data[3] ;". What does it declare?',
            options: [
              { id: 'a', label: 'Bit 3 of a bus named data.' },
              { id: 'b', label: 'A single one-bit wire whose name is data[3]. The backslash starts a name that runs to the next space, brackets included.' },
              { id: 'c', label: 'Nothing. A backslash is not allowed in a name, so the line is an error.' },
            ],
            correctId: 'b',
            explanation:
              'Synthesis often splits a bus into separate wires and names each one after the bit it used to be. A tool that treats the brackets as an index will look for a bus that does not exist.',
          },
          {
            id: 'report-area',
            prompt: 'A synthesis report gives a chip area of 586.8 um2 for a block. What does that number contain?',
            options: [
              { id: 'a', label: 'The silicon area of the finished block, wiring included.' },
              { id: 'b', label: 'The sum of the areas of its cells, as stated in the library file. No wires, and no space between cells.' },
              { id: 'c', label: 'The area of its flip-flops only.' },
            ],
            correctId: 'b',
            explanation:
              'Synthesis knows which cells exist, not where they go. The finished block is larger, because cells are spread out to leave room for wires and more cells are added on the way.',
          },
        ]}
      />
    </TopicShell>
  );
}
