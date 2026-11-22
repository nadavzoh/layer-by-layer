import { useMemo } from 'react';
import type { CornersDesignData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import {
  TIMING_FILES_PAGE,
  TIMING_TOPIC,
  byId,
  corner,
  count,
  ns,
  pathParts,
  ps,
  useCornersDesign,
  type TimingPageProps,
} from '../components/corners/shared';

/* -------------------------------------------------------------------------- */
/* 07  The files: scenes, margins and the report                               */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function buildFiles(data: CornersDesignData): AnatomyFile[] {
  const f = data.files;
  const gcd = byId(data, 'gcd');
  const slow = corner(data, 'ss');
  const fast = corner(data, 'ff');
  const inv = data.samples.find((s) => s.id === 'inv');
  const hold5 = gcd.variation.hold.steps.find((s) => s.pct === 5) ?? gcd.variation.hold.steps[0];
  const parts = pathParts(hold5.path);
  const buffers = (list: { delay: number }[]) => list.map((b) => ps(b.delay)).join(' and ');
  const m = data.margins;
  const derate = `${Math.round((m.late - 1) * 100)}%`;
  return [
    {
      id: 'scenes',
      label: 'The scene setup',
      fileName: f.scenes.name,
      meta: `${lines(f.scenes)}. A script for the timer, written for this course, that sets up three scenes for one finished layout.`,
      segments: f.scenes.segments,
      notes: {
        'sc-comment': {
          title: 'What this script is',
          body: (
            <p>
              A script in Tcl, the language most chip design tools are driven with. The flow of this course times
              one corner, so this file was written for these pages. In a project, the file that plays this role
              lists every mode and corner, runs to hundreds of lines, and is reviewed as carefully as the design.
            </p>
          ),
          readBy: 'The timer',
        },
        'sc-libs': {
          title: 'Three files, one cell library',
          body: (
            <p>
              The names carry the corner. The two letters are the two kinds of transistor, n-type and p-type: ss
              is both slow, ff both fast, tt both typical. Then the temperature, with n for minus, and the supply
              voltage with v for the decimal point.
            </p>
          ),
        },
        'sc-read': {
          title: 'Reading all three',
          body: (
            <p>
              Each file holds the same {count(slow.cells)} cells under the same names. The timer keeps them apart
              by library and picks the one a scene asks for.
            </p>
          ),
        },
        'sc-layout': {
          title: 'The design and its mode',
          body: (
            <p>
              The layout database from the end of the flow, and its constraints, read into a mode named{' '}
              {data.source.mode}. A design with a test mode would read a second constraints file into a second
              mode on the next line.
            </p>
          ),
        },
        'sc-wires': {
          title: 'The wires, once for each scene',
          body: (
            <p>
              The parasitics file from extraction. A project with wire corners reads a different file for each.
              This flow extracts one, so the same file is read three times under three names. The comment records
              what happened when it was read only once.
            </p>
          ),
        },
        'sc-scenes': {
          title: 'The scenes',
          body: (
            <p>
              Each line ties one mode, one library and one set of parasitics together under a name. Mode first,
              then corner, is a common habit for the name. From here on every report can be asked for one scene
              or for all of them.
            </p>
          ),
        },
      },
    },
    {
      id: 'margins',
      label: 'The margins',
      fileName: f.margins.name,
      meta: `${lines(f.margins)}. The example margins used for the report in the last tab.`,
      segments: f.margins.segments,
      notes: {
        'mg-comment': {
          title: 'Example values',
          body: (
            <p>
              These numbers were chosen for the course. In a project they come from the foundry's recommendations
              for signoff and from the team's own rules, and they usually differ by corner and by check.
            </p>
          ),
        },
        'mg-derate': {
          title: 'The derates',
          body: (
            <p>
              Two factors. Delays on the side of a check that must be early are multiplied by {m.early}, delays on
              the side that must be late by {m.late}. Which side is which depends on the check, as the lab on the previous
              page showed. The same command takes options to give clock paths, data paths, cells and wires
              separate factors.
            </p>
          ),
        },
        'mg-uncertainty': {
          title: 'Clock uncertainty',
          body: (
            <p>
              Taken straight off the slack: {ns(m.setupUncertaintyNs)} from every setup check and{' '}
              {ns(m.holdUncertaintyNs)} from every hold check, on every clock. The unit is the library's time unit.
            </p>
          ),
        },
      },
    },
    {
      id: 'liberty',
      label: 'A library header',
      fileName: f.liberty.name,
      meta: `${lines(f.liberty)}. The slow library: the same cells as the typical one, characterized again at ${slow.voltage.toFixed(2)} V and ${slow.temperatureC} °C.`,
      segments: f.liberty.segments,
      notes: {
        'lb-name': {
          title: 'The library names its corner',
          body: <p>The name tools know this library by. It is what a scene definition refers to.</p>,
        },
        'lb-units': {
          title: 'Units',
          body: (
            <p>
              Every number in the file is in these units. Times are in ns, so a table entry of 0.15 is 150 ps.
              Capacitance is declared a few lines further down, in pF.
            </p>
          ),
        },
        'lb-conditions': {
          title: 'The operating conditions',
          body: (
            <p>
              The voltage and temperature the cells were measured at. The process entry is a plain 1 in all three
              files: which transistors were assumed is not a number here. It is in the name and in every delay
              value that follows.
            </p>
          ),
        },
        'lb-nominal': {
          title: 'The same, as nominal values',
          body: <p>The same conditions again, as the point every table in the file was measured at.</p>,
        },
        'lb-cell': {
          title: `One of ${count(slow.cells)} cells`,
          body: <p>The smallest inverter. Its block has the same structure as in the typical library.</p>,
        },
        'lb-table': {
          title: 'The same table, slower',
          body: (
            <p>
              Delay of the inverter for a rising output. Rows are the input edge, columns the load, as on the SDC
              and Liberty page of this topic. The numbers are larger than in the typical library.
              {inv && ` The first row of the table on the Corners page was looked up here: ${ps(inv.ns.ss)}, against ${ps(inv.ns.tt)} in the typical file.`}
            </p>
          ),
        },
      },
    },
    {
      id: 'report',
      label: 'The timing report',
      fileName: f.report.name,
      meta: `${lines(f.report)}. Written by the timer for gcd with the scenes and the example margins: the slowest path between flip-flops at each scene, then one hold check in full.`,
      segments: f.report.segments,
      notes: {
        'rp-scene': {
          title: 'Which scene',
          body: (
            <p>
              Every path in a report of several scenes says which one it is from. The line is labelled Corner by
              this tool. The same start and end can appear once for each scene, with different numbers.
            </p>
          ),
        },
        'rp-setup': {
          title: 'Setup at the slow scene, with margins',
          body: (
            <p>
              Required, arrival and slack: {ns(m.setupSlowSlackNs, 3)}. Without margins this scene was at{' '}
              {ns(gcd.scenes.ss.setup.worst, 3)}. The derates and the setup uncertainty of the margins file took
              the rest.
            </p>
          ),
        },
        'rp-header': {
          title: 'The hold check of the lab',
          body: (
            <p>
              Path type min means a hold check. This is the check the lab on the previous page followed, at the{' '}
              {fast.label.toLowerCase()} scene, now with a {derate} derate and the hold uncertainty.
            </p>
          ),
        },
        'rp-launch': {
          title: 'Launch, made early',
          body: (
            <p>
              The clock reaches the flip-flop through two buffers, each {derate} quicker than the library says:{' '}
              {buffers(parts.launchClock)}. The data then passes the flip-flop and two cells.
            </p>
          ),
        },
        'rp-capture': {
          title: 'Capture, made late',
          body: (
            <p>
              The same two buffers, now {derate} slower: {buffers(parts.captureClock)}. It is the same flip-flop and the
              same clock edge as above.
            </p>
          ),
        },
        'rp-uncertainty': {
          title: 'Clock uncertainty',
          body: <p>The {ns(m.holdUncertaintyNs)} of the margins file, pushing back the time before which the data must not change.</p>,
        },
        'rp-crpr': {
          title: 'The shared clock path, given back',
          body: (
            <p>
              The timer takes back the {ps(parts.pessimism)} by which it made one clock edge arrive at two
              different times.
            </p>
          ),
        },
        'rp-check': {
          title: "The flip-flop's own requirement",
          body: (
            <p>
              The hold time from the library, looked up for the edges at this pin. It is negative here: this
              flip-flop still captures the old value if its input changes slightly before the clock edge.
            </p>
          ),
        },
        'rp-slack': {
          title: 'The verdict',
          body: (
            <p>
              Arrival minus required: {ns(m.holdFastSlackNs, 3)}. Without margins this check had{' '}
              {ns(gcd.scenes.ff.hold.worst, 3)}. What is missing went to the derate, less the part given back, and
              to the uncertainty.
            </p>
          ),
        },
      },
    },
  ];
}

function ReadingNotes({ data }: { data: CornersDesignData }) {
  const gcd = byId(data, 'gcd');
  const derated = gcd.variation.hold.steps.find((s) => s.pct === 5) ?? gcd.variation.hold.steps[0];
  return (
    <section className="mt-12">
      <SectionHeading>Two questions before any slack</SectionHeading>
      <p className={PROSE}>
        A slack figure means nothing until two things are known: which scenario it is from, and which margins
        were applied. The same hold check on the same layout of gcd read {ns(gcd.scenes.ff.hold.worst, 2, true)},{' '}
        {ns(derated.removed.slack, 2, true)} and {ns(data.margins.holdFastSlackNs, 2, true)} on these pages, and all
        three were correct. When two people disagree about whether a block meets timing, they are
        most often looking at different scenarios or different margin settings.
      </p>
      <p className={PROSE}>
        The setup files answer both questions, which is why tools that collect timing results record them next
        to every number: the scenario name, the library versions, the parasitics files, the derates and the
        uncertainty.
      </p>
    </section>
  );
}

const SCENES_SCRIPT = `cat > scenes.tcl <<'EOF'
set r results/sky130hd/gcd/base
read_liberty sky130_fd_sc_hd__ss_100C_1v60.lib
read_liberty platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib
read_liberty sky130_fd_sc_hd__ff_n40C_1v95.lib
read_db $r/6_final.odb
read_sdc -mode func $r/6_final.sdc
foreach c {ss tt ff} { read_spef -name wires_$c $r/6_final.spef }
define_scene func_ss -mode func -liberty sky130_fd_sc_hd__ss_100C_1v60.lib -spef wires_ss
define_scene func_tt -mode func -liberty platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib -spef wires_tt
define_scene func_ff -mode func -liberty sky130_fd_sc_hd__ff_n40C_1v95.lib -spef wires_ff
foreach s {func_ss func_tt func_ff} {
  puts "== $s"
  report_checks -path_delay max -scenes $s -format summary
  report_checks -path_delay min -scenes $s -format summary
}
EOF
../tools/install/OpenROAD/bin/openroad -no_init -exit scenes.tcl`;

const MARGINS_SCRIPT = `cat > margins.tcl <<'EOF'
source scenes.tcl
set_timing_derate -early 0.95
set_timing_derate -late 1.05
set_clock_uncertainty -hold 0.05 [all_clocks]
report_checks -path_delay min -scenes func_ff -path_group core_clock -format full_clock_expanded
EOF
../tools/install/OpenROAD/bin/openroad -no_init -exit margins.tcl`;

export function TimingFilesPage({ completedChapters, onChapterCompleted }: TimingPageProps) {
  const { data, error } = useCornersDesign();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={TIMING_TOPIC}
      page={TIMING_FILES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          The constraints and the library were read on an earlier page of this topic. Timing a design in many
          scenarios adds two kinds of file: the setup that says which scenarios exist and which margins apply,
          and reports in which every margin is a line of its own. This page reads both for gcd.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="gcd, timed in three scenes"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts. The two scripts are the ones in this course's repository that produced every number on the previous two pages. The library is the public SKY130 slow-corner file. The report is what the timer wrote for the finished layout of gcd when run with both scripts. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <ReadingNotes data={data} />

          <DependsOnThis
            intro="Timing signoff is the gate most of a schedule waits at. Its setup decides what passing means, and its reports drive most of the late changes to a design."
            items={[
              {
                consumer: 'Synthesis, placement, clock tree and routing',
                reads: 'The same libraries and the same list of scenarios, so that they optimize for the conditions signoff will check.',
                rerun: 'A corner or a margin added late means cells were sized against the wrong numbers. Optimization is repeated with the new list.',
              },
              {
                consumer: 'Late fixes',
                reads: 'The failing endpoints of every scenario, each with its slack and its path.',
                rerun: 'Every repair is timed again in all scenarios. A buffer that fixes hold at the fast corner also slows a setup path at the slow one.',
              },
              {
                consumer: 'Power grid analysis',
                reads: 'The supply voltage that each corner assumes.',
                rerun: 'If the grid drops further than a corner allows for, timing at that corner is no longer a safe bound. Either the grid or the margin has to change.',
              },
              {
                consumer: 'The blocks around this one',
                reads: 'When the signals at the pins of the block arrive and are needed, in each scenario.',
                rerun: 'A block timed again with new margins hands different numbers to its neighbours, and their timing is checked again.',
              },
              {
                consumer: 'The decision to send the design to manufacturing',
                reads: 'One line per scenario: worst slack, total negative slack and the number of violations, for setup and for hold.',
                rerun: 'Any change to the layout, the libraries or the margins makes the whole table out of date.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you watched or read on the last three pages."
            terms={[
              { term: 'PVT', said: '"pee-vee-tee"', meaning: 'Process, voltage and temperature: the three conditions that set how fast a cell is.' },
              { term: 'Corner', said: '"ss", "tt", "ff", "slow corner", "worst case", "best case"', meaning: 'One combination of process, voltage and temperature, with a cell library characterized for it.' },
              { term: 'Wire corner', said: '"RC corner", "extraction corner"', meaning: 'One assumption about how the metal came out, with a parasitics file extracted for it.' },
              { term: 'Mode', said: '"func", "functional", "scan", "test mode"', meaning: 'One way of operating the chip, with its own constraints file.' },
              { term: 'Scenario', said: '"view", "scene", "mode-corner"', meaning: 'One mode with one cell corner and one wire corner. The unit a timing run is counted in.' },
              { term: 'MMMC', said: '"multi-mode multi-corner", "MCMM"', meaning: 'Timing and optimizing a design in all its scenarios at once. Also used for the file that lists them.' },
              { term: 'Signoff corners', meaning: 'The scenarios that must all pass before the design may be sent to manufacturing.' },
              { term: 'Dominant scenario', meaning: 'A scenario whose violations cover those of several others, so that it can stand in for them in daily runs.' },
              { term: 'OCV', said: '"on-chip variation"', meaning: 'Differences between cells on the same chip, which corners do not cover.' },
              { term: 'Derate', said: '"timing derate", "early and late derate"', meaning: 'A factor applied to delays to cover on-chip variation: below 1 for the early side of a check, above 1 for the late side.' },
              { term: 'AOCV, POCV, LVF', meaning: 'More exact ways to cover on-chip variation: a table of derates by path depth and distance, then a statistical spread for every cell, stored in the library.' },
              { term: 'CRPR', said: '"CPPR", "common path pessimism", "clock reconvergence pessimism"', meaning: 'The correction for clock buffers that both sides of a check pass through, which cannot be early and late at once.' },
              { term: 'Clock uncertainty', said: '"uncertainty", "setup uncertainty", "hold uncertainty"', meaning: 'A fixed time taken off the slack of every check on a clock, for jitter and for margin.' },
              { term: 'Jitter', meaning: 'The variation in when a clock edge arrives from one cycle to the next.' },
              { term: 'Margin', said: '"guard band", "pad", "pessimism"', meaning: 'Any allowance added so that a design which passes analysis also works on silicon. Too little risks failures, too much costs speed and area.' },
              { term: 'Timing closure', said: '"closing timing", "timing clean"', meaning: 'The work of getting every scenario to zero violations, and the state of having done so.' },
            ]}
          />

          <RunItYourself
            summary="Time gcd at three corners with the open-source timer."
            intro="You need Docker and a network connection. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes. The two extra libraries are about 13 MB each."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the whole flow for gcd on SKY130. It took about a minute here.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk',
              },
              {
                label: 'Fetch the slow and the fast library from the public SKY130 cell library.',
                code: 'for c in ss_100C_1v60 ff_n40C_1v95; do curl -sLO https://raw.githubusercontent.com/efabless/skywater-pdk-libs-sky130_fd_sc_hd/master/timing/sky130_fd_sc_hd__$c.lib; done',
              },
              {
                label: 'Define three scenes and ask for the worst setup and hold path of each.',
                code: SCENES_SCRIPT,
              },
              {
                label: 'Add margins and read one hold check in full.',
                code: MARGINS_SCRIPT,
              },
            ]}
            outro="You should see worst setup slacks of -3.64, -1.26 and -0.37 ns for the slow, typical and fast scenes, and worst hold slacks of 0.40, 0.43 and 0.35 ns. The last report should show a clock uncertainty of 0.05, a clock reconvergence pessimism of -0.02 and a slack of 0.29."
          />
        </>
      ) : (
        <LoadingNote error={error} what="timing files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TIMING_TOPIC.id, TIMING_FILES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'which-number',
            prompt: 'Two engineers report the worst hold slack of the same, unchanged layout, and their numbers are 60 ps apart. What is the most likely reason?',
            options: [
              { id: 'a', label: 'One of the two tools has a bug.' },
              { id: 'b', label: 'They looked at different scenarios, or applied different margins.' },
              { id: 'c', label: 'Timing tools round their results differently.' },
            ],
            correctId: 'b',
            explanation:
              'One unchanged layout gave three different hold slacks on these pages. A slack is only comparable with another when the scenario, the derates and the uncertainty are the same.',
          },
          {
            id: 'late-derate',
            prompt: 'A script contains set_timing_derate -late 1.05. In a setup check, which delays become 5% longer?',
            options: [
              { id: 'a', label: 'The launch clock path and the data path.' },
              { id: 'b', label: 'The capture clock path.' },
              { id: 'c', label: 'Every delay in the design.' },
            ],
            correctId: 'a',
            explanation:
              'Setup fails when data is late, so launch and data are the late side and get the late factor. The capture clock is the early side and gets the early factor.',
          },
        ]}
      />
    </TopicShell>
  );
}
