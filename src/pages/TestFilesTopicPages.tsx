import { useMemo } from 'react';
import type { RtlExcerpt, TestData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import { FILES_PAGE, TEST_TOPIC, scanDesign, useTest, type TestPageProps } from '../components/test/shared';

/* -------------------------------------------------------------------------- */
/* 04  Reading scan in the files                                               */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function buildFiles(data: TestData): AnatomyFile[] {
  const f = data.files;
  const gcd = scanDesign(data, 'gcd');
  const n = gcd.chains[0].order.length;
  const [plain, scan] = [data.flipFlops[0].plain, data.flipFlops[0].scan];
  return [
    {
      id: 'script',
      label: 'Scan script',
      fileName: f.script.name,
      meta: `${lines(f.script)}, shown whole. The commands that put scan into the designs of this topic.`,
      segments: f.script.segments,
      notes: {
        'sc-comment': {
          title: 'Where in the flow',
          body: (
            <p>
              The open flow has no scan step of its own. It has hooks: named points at which it runs a file of
              your commands. This file is given to the hook after the first placement, when the flip-flops have
              rough positions and the pins have not been placed yet. In many flows scan goes in earlier, during
              synthesis, and the chains are put in a better order after placement.
            </p>
          ),
          readBy: 'Place and route',
        },
        'sc-chains': {
          title: 'A setting from outside',
          body: <p>The number of chains comes from the environment, so the same file serves gcd with one chain and the processor core with several.</p>,
        },
        'sc-config': {
          title: 'The shape of the scan',
          body: (
            <p>
              How many chains at most. The same command can cap the length of a chain instead, name the new
              pins, and say whether flip-flops on different clocks may share a chain. The second line prints
              the settings into the log, which the next tab reads.
            </p>
          ),
          readBy: 'Place and route',
        },
        'sc-replace': {
          title: 'Swap the flip-flops',
          body: (
            <p>
              Every flip-flop is replaced by the scan cell that does the same job. The tool finds the match in
              the library, from a description read on the last tab. In gcd that was {n} swaps.
            </p>
          ),
          readBy: 'Place and route',
        },
        'sc-stitch': {
          title: 'Wire the chains',
          body: (
            <p>
              The tool decides which flip-flop goes on which chain and in what order, from where they sit. It
              then creates the pins and wires every scan input, the scan enable and the scan output.
            </p>
          ),
          readBy: 'Place and route',
        },
        'sc-report': {
          title: 'Write down what was done',
          body: <p>The plan goes into the log with every flip-flop named in order. Without this line the order exists only inside the layout.</p>,
        },
      },
    },
    {
      id: 'plan',
      label: 'Chain report',
      fileName: f.plan.name,
      meta: `${lines(f.plan)}. The log of the flow's first placement step for gcd, where the scan script ran.`,
      segments: f.plan.segments,
      notes: {
        'pl-source': {
          title: 'The hook ran',
          body: <p>The flow reads the scan script at the end of its first placement step. Everything below this line in the log is printed by that script.</p>,
        },
        'pl-architect': {
          title: 'What was asked for',
          body: (
            <p>
              One chain at most, of any length. No Mix means that flip-flops on different clocks, or on
              different edges of one clock, are never put on the same chain. gcd has one clock, so the rule
              costs nothing here.
            </p>
          ),
        },
        'pl-names': {
          title: 'Names of the new pins',
          body: (
            <p>
              The braces are replaced by a number, giving scan_in_0 and so on. These names matter more than
              they look: the constraints, the test patterns and the tester program all refer to the scan pins
              by name.
            </p>
          ),
          readBy: 'Constraints, pattern generation',
        },
        'pl-plan': {
          title: 'What was decided',
          body: <p>The number of chains the tool made. It can be lower than the limit it was given.</p>,
        },
        'pl-chain': {
          title: `One chain of ${n}`,
          body: (
            <p>
              Cells and bits are counted apart because some libraries have cells that hold several flip-flops.
              Here every cell is one bit. The bit count is the number of clock cycles a shift takes.
            </p>
          ),
          readBy: 'Pattern generation, test time estimates',
        },
        'pl-first': {
          title: 'The first link, and its clock',
          body: <p>The flip-flop wired to the scan input pin, with the clock and the edge that this chain shifts on.</p>,
        },
        'pl-rest': {
          title: 'The order',
          body: (
            <p>
              The rest of the chain, one flip-flop on each line. This list is what turns a failing bit, number
              so-and-so in the stream on scan out, back into the name of a flip-flop. The backslashes are part
              of how the netlist writes names that contain brackets.
            </p>
          ),
          readBy: 'Pattern generation, failure diagnosis',
        },
      },
    },
    {
      id: 'def',
      label: 'Layout file',
      fileName: f.def.name,
      meta: `${lines(f.def)}. The finished layout of gcd with scan. The chains are listed near the end.`,
      segments: f.def.segments,
      notes: {
        'df-head': {
          title: 'A section for scan',
          body: (
            <p>
              A layout file lists every cell and every wire. It also has a section that lists the scan chains,
              one here. A tool that reads it knows that these connections belong to a chain and are not logic.
            </p>
          ),
          readBy: 'Place and route',
        },
        'df-name': {
          title: 'The chain',
          body: <p>Each chain starts with a dash and its name.</p>,
        },
        'df-start': {
          title: 'Where it starts',
          body: <p>The pin of the design that feeds the first flip-flop.</p>,
        },
        'df-ordered': {
          title: 'A fixed order',
          body: (
            <p>
              The cells that follow are to stay in this order. The format has a second keyword, FLOATING, for
              cells that a tool may reorder as it likes. This tool chose the order from the placement itself
              and wrote it down as fixed.
            </p>
          ),
          readBy: 'Place and route',
        },
        'df-cells': {
          title: 'One line for each flip-flop',
          body: <p>The name of the cell, the pin by which the chain enters it and the pin by which it leaves. The list has {n} lines.</p>,
        },
        'df-stop': {
          title: 'Where it ends',
          body: (
            <p>
              The pin of the design that the last flip-flop drives. In the processor core one chain stops at
              an output the design already had, and this line is where that shows.
            </p>
          ),
        },
        'df-end': {
          title: 'End of the section',
          body: <p>Every section of this file format closes with its own name.</p>,
        },
      },
    },
    {
      id: 'liberty',
      label: 'Scan flip-flop',
      fileName: f.liberty.name,
      meta: `${lines(f.liberty)}. The public SKY130 library. Shown: parts of one scan flip-flop.`,
      segments: f.liberty.segments,
      notes: {
        'lb-cell': {
          title: 'A scan flip-flop',
          body: <p>The scan version of the plainest flip-flop in the library, {plain.name}.</p>,
        },
        'lb-area': {
          title: 'Its area',
          body: (
            <p>
              {scan.areaUm2.toFixed(2)} um2, where the plain cell has {plain.areaUm2.toFixed(2)}. The difference
              is the switch in front of the data input.
            </p>
          ),
          readBy: 'Synthesis, placement',
        },
        'lb-ff': {
          title: 'What it stores',
          body: (
            <p>
              On a rising edge of CLK the cell stores D if SCE is 0 and SCD if SCE is 1. Simulators, timers and
              equivalence checkers all take the behaviour of the cell from this formula.
            </p>
          ),
          readBy: 'Simulation, timing, equivalence checking',
        },
        'lb-scd': {
          title: 'The scan input',
          body: <p>An input like any other, with a capacitance that whatever drives it has to charge: the output of the flip-flop before it on the chain.</p>,
          readBy: 'Timing',
        },
        'lb-hold': {
          title: 'A hold check on the scan input',
          body: (
            <p>
              The scan input is checked against the clock exactly as the data input is. This is the check
              that every hop of a chain is measured against, and the one most likely to fail on it.
            </p>
          ),
          readBy: 'Timing',
        },
        'lb-test': {
          title: 'A description for the scan tool',
          body: <p>Timing and simulation do not use this group. It exists to tell a scan tool what the cell is for.</p>,
          readBy: 'Scan insertion',
        },
        'lb-plain': {
          title: 'The flip-flop it stands in for',
          body: (
            <p>
              With scan off this cell stores D on the clock edge and nothing more. The tool compares this with
              each flip-flop in the design to decide which scan cell replaces which.
            </p>
          ),
          readBy: 'Scan insertion',
        },
        'lb-out': {
          title: 'Where the chain leaves',
          body: <p>The ordinary output doubles as the scan output.</p>,
          readBy: 'Scan insertion',
        },
        'lb-in': {
          title: 'Where the chain enters',
          body: <p>The pin to wire to the flip-flop before.</p>,
          readBy: 'Scan insertion',
        },
        'lb-enable': {
          title: 'The pin that selects',
          body: (
            <p>
              The pin to wire to scan enable. Without these three markings a scan tool cannot use the cell,
              however plain its pin names are to a person.
            </p>
          ),
          readBy: 'Scan insertion',
        },
      },
    },
  ];
}

const SCAN_FILE = `cat > /tmp/scan.tcl <<'EOF'
set_dft_config -max_chains 1
scan_replace
execute_dft_plan
report_dft_plan -verbose
EOF`;

const READ_SCRIPT = `grep -A 6 "Report DFT Plan" logs/sky130hd/gcd/base/3_1_place_gp_skip_io.log
grep -c "sdfxtp\\|sedfxtp" results/sky130hd/gcd/base/6_final.v
grep -A 4 "^SCANCHAINS" results/sky130hd/gcd/base/6_final.def`;

const CHECK_SCRIPT = `make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk clean_all
make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk POST_GLOBAL_PLACE_SKIP_IO_TCL=/tmp/scan.tcl
grep "Workflow failed" logs/sky130hd/gcd/base/6_final_lec.log`;

export function TestFilesPage({ completedChapters, onChapterCompleted }: TestPageProps) {
  const { data, error } = useTest();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  const flops = data ? scanDesign(data, 'gcd').chains[0].order.length : 0;
  return (
    <TopicShell
      topic={TEST_TOPIC}
      page={FILES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Scan shows up in four kinds of file: the commands that insert it, the report of the chains that were
          made, a section of the layout file that lists them, and the library entry that says what a scan
          flip-flop is. This page reads one of each.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="Four files that carry scan"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts. The script was written for this course and is run by the open-source flow as shown. The log and the layout file are outputs of that flow for gcd with scan, and the library is the public SKY130 library. Line numbers are those of the real files. Lines not shown are marked."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <DependsOnThis
            intro="Scan touches every flip-flop, so nearly every step after it has something to read and something to redo."
            items={[
              {
                consumer: 'Place and route',
                reads: 'The chains. It may reorder them to shorten the hops, and it has to carry the scan enable to every flip-flop like a second clock.',
                rerun: 'When the placement changes enough to make the order of a chain a poor one.',
              },
              {
                consumer: 'Clock gating',
                reads: 'The test pins. A clock gate that is shut would stop a shift, so the gates of a design with scan have an extra input that holds them open during a test.',
                rerun: 'When a gate is added. Each new gate needs its test input wired.',
              },
              {
                consumer: 'Timing signoff',
                reads: 'The scan pins and the modes they create: the product running with scan enable at 0, shifting, and capturing.',
                rerun: 'For every mode, whenever the netlist or the order of a chain changes. Hold on the hops of the chains is checked in the shift mode.',
              },
              {
                consumer: 'Equivalence checking',
                reads: 'The netlist with scan, and the instruction that scan enable is 0.',
                rerun: 'After scan goes in and after every reordering. Without the instruction the check fails for reasons that are not bugs.',
              },
              {
                consumer: 'Pattern generation',
                reads: 'The final netlist, the library and the order of every chain. It writes the patterns and reports the coverage.',
                rerun: 'After any change to the netlist, however small. Patterns are made for one exact netlist and one exact chain order.',
              },
              {
                consumer: 'The test program',
                reads: 'The patterns, the names of the scan pins and the length of the chains. It runs on the tester at the factory.',
                rerun: 'When the patterns change. A late fix to the logic therefore reaches all the way to the factory floor.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something from the last four pages, or something that sits right beside it."
            terms={[
              { term: 'Design for test', said: '"DFT", "the DFT team"', meaning: 'Everything added to a design so that the manufactured chip can be tested: scan above all.' },
              { term: 'Stuck-at fault', said: '"stuck-at-0", "SA1"', meaning: 'The standard stand-in for a defect: one pin of one gate held at 0 or at 1.' },
              { term: 'Fault coverage', said: '"coverage", "test coverage"', meaning: 'The share of the listed faults that a set of patterns catches. Faults proved impossible to catch are usually reported apart.' },
              { term: 'Scan', said: '"scan insertion", "scan flop", "full scan"', meaning: 'Replacing flip-flops with scan flip-flops and joining them into chains that a tester can load and read.' },
              { term: 'Scan chain', said: '"chain", "stitching", "reordering"', meaning: 'Flip-flops wired output to scan input, from a scan-in pin to a scan-out pin.' },
              { term: 'Shift and capture', said: '"shift mode", "capture cycle", "scan enable", "SE"', meaning: 'The two halves of a scan test: moving bits along the chains with scan enable at 1, and one ordinary clock cycle with it at 0.' },
              { term: 'Pattern generation', said: '"ATPG", "patterns", "vectors"', meaning: 'Working out, by program, the values to load so that each fault is exposed. The first page of this topic did it with a solver.' },
              { term: 'At-speed test', said: '"transition fault", "delay test"', meaning: 'Patterns with two fast capture cycles in a row, to catch gates that give the right answer too late.' },
              { term: 'Scan compression', said: '"compression", "compression ratio"', meaning: 'A circuit that spreads a few tester pins over many short chains inside the chip, to cut test time.' },
              { term: 'Built-in self-test', said: '"BIST", "MBIST", "memory BIST"', meaning: 'A circuit on the chip that generates its own patterns and checks the answers. The usual way to test memories, which scan cannot reach inside.' },
              { term: 'Boundary scan', said: '"JTAG", "the TAP"', meaning: 'A standard chain around the pins of a chip, with a standard four or five pin port that also gives access to the test logic inside.' },
              { term: 'Tester', said: '"ATE", "test time", "test program"', meaning: 'The machine at the factory that applies the patterns to every chip and compares the answers. Its time is paid for by the second.' },
              { term: 'Test escape', said: '"escape", "DPPM"', meaning: 'A defective chip that passed every test and was shipped. Counted in defective parts per million.' },
            ]}
          />

          <RunItYourself
            summary="Put a scan chain into gcd and find it in the outputs."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Write the scan script: one chain, swap the flip-flops, wire the chain, report it.',
                code: SCAN_FILE,
              },
              {
                label: 'Run the whole flow for gcd on SKY130, with the script hooked in after the first placement and the final equivalence check switched off. It took about two minutes here.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk POST_GLOBAL_PLACE_SKIP_IO_TCL=/tmp/scan.tcl LEC_CHECK=0',
              },
              {
                label: 'Read the chain report, count the scan flip-flops in the finished netlist and find the chain in the layout file.',
                code: READ_SCRIPT,
              },
              {
                label: 'Build it again with the equivalence check left on, and read why the flow stops.',
                code: CHECK_SCRIPT,
              },
            ]}
            outro={`The report should give one chain of ${flops} cells, the count should be ${flops}, and the layout file should start its chain at pin scan_in_0. The second build should stop near its end, and the last command should print the message quoted on the previous page: ${data.check.message}.`}
          />
        </>
      ) : (
        <LoadingNote error={error} what="the scan files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TEST_TOPIC.id, FILES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'which-cell',
            prompt: 'How does a scan tool know which library cell can replace a flip-flop, and which of its pins are for scan?',
            options: [
              { id: 'a', label: 'From the names of the cell and its pins.' },
              { id: 'b', label: 'From a group in the library entry of the scan cell that describes the plain flip-flop it stands in for and marks its scan pins.' },
              { id: 'c', label: 'From the constraints file.' },
            ],
            correctId: 'b',
            explanation:
              'The library entry read on this page has such a group: it says the cell stores D when scan is off, and marks one pin as the scan input, one as the scan enable and one as the scan output.',
          },
          {
            id: 'late-fix',
            prompt: 'A late fix changes three gates in a design that already has test patterns. What happens to the patterns?',
            options: [
              { id: 'a', label: 'Nothing. Patterns only depend on the flip-flops.' },
              { id: 'b', label: 'They are generated again for the new netlist, and the test program that carries them is updated.' },
              { id: 'c', label: 'Three patterns are deleted.' },
            ],
            correctId: 'b',
            explanation:
              'A pattern is a set of values together with the answers a good chip gives. Change the logic and the right answers change, so the patterns belong to one exact netlist.',
          },
        ]}
      />
    </TopicShell>
  );
}
