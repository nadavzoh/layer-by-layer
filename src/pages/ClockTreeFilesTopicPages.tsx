import { useMemo } from 'react';
import type { ClockTreeDesignData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import {
  CLOCK_TREE_TOPIC,
  REPORTS_PAGE,
  count,
  ns,
  useClockTreeDesign,
  type ClockTreePageProps,
} from '../components/clocktree/shared';

/* -------------------------------------------------------------------------- */
/* 03  The files: clock reports and constraints                                */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function fileName(ex: RtlExcerpt): string {
  return ex.path.split('/').pop() ?? ex.name;
}

function buildFiles(data: ClockTreeDesignData): AnatomyFile[] {
  const f = data.files;
  const gcd = data.designs.find((d) => d.id === 'gcd') ?? data.designs[0];
  const log = gcd.log;
  const r = log.repair;
  const cellsUsed = [...new Set(gcd.nodes.map((n) => n.cell))];
  const power = gcd.power.afterTree;
  return [
    {
      id: 'ctsLog',
      label: 'The log',
      fileName: fileName(f.ctsLog),
      meta: `${lines(f.ctsLog)}. What the tool printed while it built the clock tree of gcd and repaired timing after it.`,
      segments: f.ctsLog.segments,
      notes: {
        'ct-command': {
          title: 'One command, two options',
          body: (
            <p>
              The first option groups nearby flip-flops under a shared buffer before the tree above them is built.
              The second lets the tool add buffers along clock wires that come out too long. As in every step of
              this flow, the command is printed before it runs, so the log records the settings that were used.
            </p>
          ),
        },
        'ct-buffers': {
          title: 'The buffers it may use',
          body: (
            <>
              <p>
                The tool picks its building blocks from the clock buffers of the library and names one for the
                root of the tree and one for the groups of flip-flops.
              </p>
              <p>
                What a log announces and what ends up in the design are not always the same. The database after
                this step holds {count(log.buffers)} clock buffers in gcd, and all of them are {cellsUsed.join(' and ')}. For
                what was built, read the DEF. For what was intended, read the log.
              </p>
            </>
          ),
        },
        'ct-sinks': {
          title: 'The clock, and its sinks',
          body: (
            <p>
              The tool found the clock by its definition in the constraints: the net clk carries the clock named
              core_clock. A sink is an input that the tree has to reach. There are {count(log.flops)}, one for each
              flip-flop of gcd.
            </p>
          ),
        },
        'ct-levels': {
          title: 'The cuts',
          body: (
            <p>
              Level 1 divides the region that holds the flip-flops in two, with about 18 in each part. Level 2
              divides each part again, the other way, leaving about 9. The sizes are in units of a wire segment
              that the tool chose for itself a few lines earlier, not in micrometres.
            </p>
          ),
        },
        'ct-stop': {
          title: 'Why it stopped there',
          body: (
            <p>
              Two conditions are met: each region is small enough for one buffer to reach across, and holds no
              more than 15 sinks. Both limits belong to this tool and this run. Other tools state their limits
              differently, as a largest fanout or a largest load.
            </p>
          ),
        },
        'ct-created': {
          title: 'What was built',
          body: (
            <p>
              {count(log.buffers)} buffers and as many new nets. Every path from the pin passes exactly{' '}
              {log.maxPathBuffers} buffers. The fanout line reads as size and count: one buffer with 7 sinks, one
              with 8, one with 9 and one with 11, which makes {count(log.flops)}.
            </p>
          ),
          readBy: 'Anyone judging a tree. Equal depth on every path is the first sign of a balanced one.',
        },
        'ct-summary': {
          title: 'The summary, with three more sinks',
          body: (
            <p>
              The tree now has {count(log.flops + log.dummyLoads)} sinks, not {count(log.flops)}. The last line explains
              the difference: {log.dummyLoads} dummy loads, cells added only to be a load on a branch.
            </p>
          ),
        },
        'ct-legal': {
          title: 'Making room',
          body: (
            <p>
              The new buffers were dropped where the tree wanted them, on top of placed cells. Detailed placement
              runs again and makes {count(log.movesAfterTree)} moves to restore a legal placement. The estimated
              wirelength grows by 4.1 percent.
            </p>
          ),
        },
        'ct-repair': {
          title: 'Timing repair, in the same step',
          body: (
            <p>
              With the tree in place, the flow repairs timing again. The two margins are extra slack to demand
              beyond zero, for setup and for hold. Both are zero here: a path that just meets its check is good
              enough.
            </p>
          ),
        },
        'ct-table': {
          title: 'The repair table',
          body: (
            <>
              <p>
                One row per round. The columns count what was changed so far: buffers removed, gates resized,
                buffers inserted, gates cloned, input pins swapped. Then the cost in area and the result: the
                worst slack, the total of all failing slacks, the number of path ends that fail, and the name of
                the worst one.
              </p>
              {r && (
                <p>
                  The first row is the starting point: a worst slack of {r.wnsBeforeNs.toFixed(3)} ns and{' '}
                  {r.failingBefore} failing ends.
                </p>
              )}
            </>
          ),
          readBy: 'Anyone asking where the time of a run went, and whether repair was still making progress.',
        },
        'ct-final': {
          title: 'Where repair ended',
          body: (
            <>
              {r && (
                <p>
                  At the end: {r.resized} gates resized, {r.inserted} buffers inserted, {r.removed} removed,
                  area up by {r.areaPct} percent. The worst slack moved from {r.wnsBeforeNs.toFixed(3)} to{' '}
                  {r.wnsAfterNs.toFixed(3)} ns and the failing ends from {r.failingBefore} to {r.failingAfter}.
                </p>
              )}
              <p>
                The last line is a warning, and an honest one: the tool could not repair all setup violations. The
                step still finishes and the flow goes on. A script that only checks whether the step ended
                without errors would miss this.
              </p>
            </>
          ),
          readBy: 'Dashboards. A warning like this one is the difference between a run that finished and a run that met timing.',
        },
        'ct-hold': {
          title: 'Hold, checked for the first time with a real clock',
          body: <p>No path is too fast. Had there been any, this is where the tool would report the delay buffers it added.</p>,
        },
        'ct-lec': {
          title: 'Proof that repair changed nothing',
          body: (
            <p>
              Before and after repair the flow wrote out the netlist, and here it reports that a formal check found
              the two to be equivalent. Resizing and buffering are only allowed to change speed, never function.
            </p>
          ),
        },
      },
    },
    {
      id: 'report',
      label: 'The timing report',
      fileName: fileName(f.report),
      meta: `${lines(f.report)}. Timing of gcd right after the clock tree, as the flow reported it.`,
      segments: f.report.segments,
      notes: {
        'rp-wns': {
          title: 'A file of small reports',
          body: (
            <p>
              The report is a sequence of sections. Each begins with the step and the command that produced it,
              then a rule, then the output. This one is the worst negative slack. The word max marks setup
              analysis. Hold analysis is marked min.
            </p>
          ),
        },
        'rp-period': {
          title: 'The shortest period that would work',
          body: <p>With this placement and this tree, the block would run at a period of 2.38 ns, or 420 MHz. The constraints ask for 1.1 ns.</p>,
        },
        'rp-skew': {
          title: 'The skew report',
          body: (
            <>
              <p>
                Two flip-flops are named: the one that hears the clock earliest, after 0.29 ns, and the one that
                hears it latest, after 0.30 ns. The difference, rounded to 0.01 ns, is the skew.
              </p>
              <p>
                CRPR is a correction for the part of the tree that both flip-flops share. It is zero in this
                analysis and becomes important in signoff, when every delay is given an early and a late value.
              </p>
            </>
          ),
          readBy: 'Clock tree reviews. Two decimals hide most of what happens here, so ask the tool for more digits.',
        },
        'rp-hold-head': {
          title: 'The tightest hold check',
          body: (
            <p>
              A full path report, for the path with the least hold slack. It starts at the input reset, which is
              timed against the clock of the outside world, and ends at a flip-flop of the control logic.
            </p>
          ),
        },
        'rp-launch': {
          title: 'The outside world, still assumed',
          body: (
            <p>
              The sending side is outside the block, so there is no tree to walk. The report uses the assumption
              from the constraints, 0.29 ns, and says so with the word ideal. The 0.22 ns after it is the delay
              the constraints give to every input.
            </p>
          ),
        },
        'rp-network': {
          title: 'The tree, walked line by line',
          body: (
            <p>
              The receiving side is inside, and here the clock is real. From the clk pin, through the root buffer
              in 0.13 ns, through a second buffer in 0.16 ns. Before this step, these lines were a single one that
              read ideal. The columns give, for each stage, how many inputs it drives, their capacitance, the edge
              time, the delay, and the running total.
            </p>
          ),
          readBy: 'Anyone debugging skew. Two of these listings side by side show where two branches differ.',
        },
        'rp-required': {
          title: 'The check itself',
          body: (
            <p>
              The edge reaches the flip-flop at 0.30 ns. The library gives this flip-flop a hold time of minus
              0.04 ns: its input may change as early as 0.04 ns before the edge. So new data may arrive from
              0.25 ns on. It arrives at 0.68 ns. The slack is 0.42 ns, and the check is met.
            </p>
          ),
        },
        'rp-count': {
          title: 'Hold violations: none',
          body: <p>The same fact as in the log, in the form a script would look for: a section of its own with one number.</p>,
        },
        'rp-power': {
          title: 'The clock in the power report',
          body: (
            <p>
              Power by kind of cell. The row for the clock network reads {power.clockMw.toFixed(2)} mW of{' '}
              {power.totalMw.toFixed(2)} mW, or {power.clockPct} percent, for a tree of {count(log.buffers)} buffers. Before
              this step there was no such row to fill.
            </p>
          ),
        },
      },
    },
    {
      id: 'sdc',
      label: 'The constraints',
      fileName: fileName(f.sdc),
      meta: `${lines(f.sdc)}. The constraints of gcd as the flow wrote them out after the clock tree.`,
      segments: f.sdc.segments,
      notes: {
        'sd-clock': {
          title: 'The clock, unchanged',
          body: <p>The definition from the designer's file: a clock named core_clock, with a period of 1.1 ns, entering at the port clk.</p>,
        },
        'sd-propagated': {
          title: 'The one new line',
          body: (
            <>
              <p>
                This line tells every timing run from here on to compute the clock's arrival through the real
                tree. It replaces a line that stood in this file after every earlier step:
              </p>
              <p className="font-ds-mono text-[13px]">set_clock_latency 0.2900 [get_clocks {'{core_clock}'}]</p>
              <p>
                That was the designer's estimate of the insertion delay. The tree came out at{' '}
                {ns(gcd.latency.minNs)} to {ns(gcd.latency.maxNs)}.
              </p>
            </>
          ),
          readBy: 'Every timing tool. Whether a clock is ideal or propagated is the first thing to know about a timing report.',
        },
        'sd-virtual': {
          title: 'A clock with no pin',
          body: (
            <p>
              A second clock that enters nowhere. It stands for the clock of whatever logic is outside this block.
              Its latency keeps the assumed value, since no tree in this block can tell what the delay out there
              is. Keeping it close to the block's real insertion delay is what keeps the timing of the inputs and
              outputs meaningful.
            </p>
          ),
        },
        'sd-io': {
          title: 'Inputs, timed against the outside',
          body: (
            <p>
              Every input is said to arrive 0.22 ns after the edge of that outside clock: 20 percent of the period,
              as the designer's file put it. There is one such line for each input bit and a matching one for each
              output.
            </p>
          ),
        },
      },
    },
    {
      id: 'def',
      label: 'The DEF',
      fileName: fileName(f.def),
      meta: `${lines(f.def)}. The layout of gcd after the clock tree: the placed DEF plus the tree.`,
      segments: f.def.segments,
      notes: {
        'df-rule': {
          title: 'A rule for clock wires',
          body: (
            <p>
              A section that the placed DEF did not have. It defines a named routing rule: for each metal layer, a
              wire width and a spacing, in nanometres. On metal 1 the width is the usual 140 and the spacing is
              400, where the normal minimum is 140. The rule does nothing until a net asks for it.
            </p>
          ),
        },
        'df-buffers': {
          title: 'The clock buffers',
          body: (
            <p>
              Five new components. The names tell where each sits in the tree: clkbuf_0_clk is the root, and the
              four below it carry a level and a number. SOURCE TIMING marks them, like the buffers of placement,
              as cells that a tool added.
            </p>
          ),
          readBy: 'Scripts that count clock cells. The name prefix and the cell type are the two ways to find them.',
        },
        'df-load': {
          title: 'The dummy loads',
          body: (
            <p>
              Three cells of three different types, so three different amounts of load. Each has its input on a
              clock net and its output connected to nothing.
            </p>
          ),
        },
        'df-net': {
          title: 'The clock nets near the pin',
          body: (
            <>
              <p>
                The net clk used to list every flip-flop. Now it connects the pin to a single input, that of the
                root buffer. The second net goes from the root to the four buffers below it.
              </p>
              <p>
                USE CLOCK tells later tools what kind of net this is. NONDEFAULTRULE asks the router to apply the
                rule defined at the top of the file.
              </p>
            </>
          ),
          readBy: 'The router, and any tool that treats clock nets apart from signals.',
        },
        'df-leaf': {
          title: 'A net at the bottom of the tree',
          body: (
            <p>
              One of the four nets that reach flip-flops: a dummy load, eight clock inputs of the two registers of
              gcd, and at the end the output of the buffer that drives them all. It is marked as a clock, and it
              does not ask for the special rule.
            </p>
          ),
        },
      },
    },
  ];
}

function ReadingNotes() {
  return (
    <section className="mt-12">
      <SectionHeading>Ideal or propagated</SectionHeading>
      <p className={PROSE}>
        One question sorts every timing report into before and after this step: is the clock ideal or propagated?
        With an ideal clock, a report shows the clock as a single line with an assumed delay, skew is zero, and hold
        checks say little. With a propagated clock, the report walks the tree buffer by buffer, and both ends of a
        path have their own arrival time. Comparing a slack from before the tree with one from after it compares
        two different models of the clock.
      </p>
    </section>
  );
}

export function ClockTreeReportsPage({ completedChapters, onChapterCompleted }: ClockTreePageProps) {
  const { data, error } = useClockTreeDesign();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={CLOCK_TREE_TOPIC}
      page={REPORTS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          The clock tree leaves traces in four files. The log says how the tree was built. The timing report
          shows the clock as a real path for the first time. The constraints change by one line. And the DEF gains
          the buffers and nets of the tree. This page reads all four for gcd.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="The clock tree of gcd, as the flow recorded it"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the clock tree log, the timing report after the tree, the constraints file and the DEF that this course's run of the flow wrote for gcd. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <ReadingNotes />

          <DependsOnThis
            intro="From this step on, the clock is part of the layout, and everything that follows works around it."
            items={[
              {
                consumer: 'Routing',
                reads: 'The clock nets, marked as such in the DEF, and the routing rule that some of them ask for.',
                rerun: 'A new tree means new clock nets. They take more room than signal nets, so a change here can change congestion.',
              },
              {
                consumer: 'Timing analysis',
                reads: 'The tree itself, through the propagated clock: when the edge reaches each flip-flop.',
                rerun: 'Every setup and hold slack depends on the arrival times. A change to one buffer of the tree moves every path below it.',
              },
              {
                consumer: 'Timing repair',
                reads: 'The slacks computed with the real clock, hold included.',
                rerun: 'Repair made against the old tree is no longer valid. Hold repair especially has to be redone, since hold slack follows skew directly.',
              },
              {
                consumer: 'Power analysis',
                reads: 'The clock buffers and the capacitance of the clock nets.',
                rerun: 'The clock network is a large share of the total, so power figures from before the tree are missing a large part.',
              },
              {
                consumer: 'The level above',
                reads: "The block's insertion delay, as one number.",
                rerun: 'A chip built from several blocks has to deliver the clock to each block so that flip-flops in different blocks still line up. If the insertion delay of one block changes, the level above has to follow.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you watched or read in this topic."
            terms={[
              { term: 'Clock tree synthesis', said: '"CTS"', meaning: 'The step that builds the buffers and nets that carry the clock from its source to every flip-flop.' },
              { term: 'Sink', said: '"clock sink", "leaf pin"', meaning: 'An input the tree has to reach. Mostly the clock pins of flip-flops, and of memories where there are any.' },
              { term: 'Root and leaf', said: '"root buffer", "leaf level"', meaning: 'The root is where the clock enters the tree. Leaves are the last buffers, the ones that drive sinks.' },
              { term: 'Insertion delay', said: '"latency", "clock latency"', meaning: 'The time the clock edge takes from its source to a sink.' },
              { term: 'Skew', said: '"clock skew"', meaning: 'The difference in arrival time of the same edge at two sinks. Quoted for a whole tree as latest minus earliest.' },
              { term: 'Ideal clock', said: '"ideal clocks", "pre-CTS"', meaning: 'The clock as modelled before the tree: it arrives everywhere after one assumed delay.' },
              { term: 'Propagated clock', said: '"propagated", "post-CTS"', meaning: 'The clock as computed through the real tree. Set by one line in the constraints.' },
              { term: 'Virtual clock', meaning: 'A clock defined in the constraints with no pin. It stands for the clock of the logic outside the block.' },
              { term: 'Balanced', said: '"a balanced tree", "balancing"', meaning: 'A tree in which every sink sees a similar delay. Equal depth and similar loads are the means.' },
              { term: 'Dummy load', meaning: 'A cell added to a branch only for its input capacitance, to bring that branch in line with the others.' },
              { term: 'Non-default rule', said: '"NDR"', meaning: 'A routing rule with other widths or spacings than the minimum, applied to chosen nets. Clock nets are the usual case.' },
              { term: 'Hold fixing', said: '"hold buffers", "hold fix"', meaning: 'Adding delay to paths that are too fast, so that old data stays long enough at the receiving flip-flop.' },
              { term: 'Clock gating', said: '"clock gate", "ICG"', meaning: 'Switching the clock off for registers that are not in use, to save power. The gates sit inside the tree.' },
              { term: 'Useful skew', meaning: 'Skew added on purpose, so that a path with too little time borrows some from a neighbour with time to spare.' },
              { term: 'CRPR', said: '"C-R-P-R", "CPPR"', meaning: 'A correction in timing reports for the part of the clock tree that both ends of a path share.' },
            ]}
          />

          <RunItYourself
            summary="Build the clock tree of gcd with the flow, then read the same lines in its files."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes. Running gcd as far as the clock tree took well under a minute here."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the flow for gcd on SKY130 as far as the clock tree.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk cts',
              },
              {
                label: 'From the log: sinks, buffers, depth, dummy loads, hold, and the equivalence check.',
                code: 'grep -E "CTS-00(10|18|12|13)|CTS-0207|RSZ-0033|lec test" logs/sky130hd/gcd/base/4_1_cts.log',
              },
              {
                label: 'What this step changed in the constraints.',
                code: 'diff results/sky130hd/gcd/base/3_place.sdc results/sky130hd/gcd/base/4_cts.sdc',
              },
              {
                label: 'The skew section of the timing report.',
                code: 'grep -A7 "report_clock_skew" reports/sky130hd/gcd/base/4_cts_final.rpt',
              },
              {
                label: 'Ask the timing engine for insertion delay and skew with four digits, and write the DEF.',
                code: 'printf "read_liberty platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib\\nread_db results/sky130hd/gcd/base/4_cts.odb\\nread_sdc results/sky130hd/gcd/base/4_cts.sdc\\nsource platforms/sky130hd/setRC.tcl\\nestimate_parasitics -placement\\nreport_clock_latency -digits 4\\nwrite_def gcd_cts.def\\n" > clock.tcl\n../tools/install/OpenROAD/bin/openroad -no_init -exit clock.tcl',
              },
              {
                label: 'The clock buffers, the dummy loads and the routing rule in that DEF.',
                code: 'grep -E "clkbuf|clkload|NONDEFAULTRULE" gcd_cts.def | cut -c1-150',
              },
            ]}
            outro="The report with four digits shows what the one with two digits hides: the edge arrives between 0.2893 and 0.2958 ns, a skew of 0.0066 ns. It also has a second block, for the falling edge, which goes through the same tree a little differently and has a skew of 0.0049 ns. The flow itself writes no DEF at this step, which is why the last command asks for one."
          />
        </>
      ) : (
        <LoadingNote error={error} what="clock tree files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(CLOCK_TREE_TOPIC.id, REPORTS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'ideal',
            prompt: 'A timing report shows the clock on the capturing side as one line: clock network delay (ideal). What does that tell you about the run?',
            options: [
              { id: 'a', label: 'The clock tree was built and is perfect.' },
              { id: 'b', label: 'The clock is not propagated: either the tree does not exist yet or the constraints do not ask for it. Skew is not in this report.' },
              { id: 'c', label: 'The path has no clock.' },
            ],
            correctId: 'b',
            explanation:
              'Ideal means assumed. After the tree, with a propagated clock, the same place in the report lists every buffer on the way to the flip-flop.',
          },
          {
            id: 'warning',
            prompt: 'The clock tree step ends with exit code 0, and its log contains a warning that not all setup violations could be repaired. How should a dashboard show this run?',
            options: [
              { id: 'a', label: 'As passed. The step finished without errors.' },
              { id: 'b', label: 'As finished, with timing not met. Completion and timing are two separate facts, and the second one comes from the slack and the warning.' },
              { id: 'c', label: 'As crashed.' },
            ],
            correctId: 'b',
            explanation:
              'A flow step can complete while the design still fails its checks. gcd in this course is exactly that case: every step finishes, and the worst slack stays negative.',
          },
        ]}
      />
    </TopicShell>
  );
}
