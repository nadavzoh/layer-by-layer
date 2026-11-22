import { useMemo } from 'react';
import type { LowPowerData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import { count } from '../components/course/LabParts';
import { FILES_PAGE, POWER_TOPIC, mw, useLowPower, variant, type PowerPageProps } from '../components/lowpower/shared';

/* -------------------------------------------------------------------------- */
/* 04  Reading power intent and a power report                                 */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function segmentText(ex: RtlExcerpt, id: string): string {
  return ex.segments.find((s) => s.id === id)?.text ?? '';
}

/** Smallest and largest entry of the tables in a piece of Liberty text. */
function tableRange(text: string): [number, number] {
  const rows = [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((row) => row.includes(',') && !row.includes('='));
  // The first two quoted lists are the axes of the table. The rest are its rows.
  const values = rows.slice(2).flatMap((row) => row.split(',').map(Number));
  return values.length ? [Math.min(...values), Math.max(...values)] : [0, 0];
}

function buildFiles(data: LowPowerData): AnatomyFile[] {
  const f = data.files;
  const d = data.domains;
  const gated = variant(data, 'gated');
  const added = d.pins.filter((p) => p.added).map((p) => p.name);
  const [setupMin, setupMax] = tableRange(segmentText(f.liberty, 'lb-setup'));
  const gateName = /dlclkp_\d+ (\S+)/.exec(segmentText(f.netlist, 'nl-gate'))?.[1] ?? 'the gate';
  const gclk = /\.GCLK\(([^)]+)\)/.exec(segmentText(f.netlist, 'nl-gate'))?.[1] ?? 'the gated clock';
  const total = gated.power.totalMw;
  return [
    {
      id: 'upf',
      label: 'Power intent',
      fileName: f.upf.name,
      meta: `${lines(f.upf)}, shown whole. The power intent of the design with the block that can be switched off.`,
      segments: f.upf.segments,
      notes: {
        'up-comment': {
          title: 'A file beside the code',
          body: (
            <p>
              Power intent is kept out of the logic. It is a text file of commands in a standard format, the
              Unified Power Format, and it travels with the design from the first simulation to signoff. The
              same code with a different intent file is a different chip.
            </p>
          ),
          readBy: 'Every tool from simulation to signoff',
        },
        'up-domains': {
          title: 'Power domains',
          body: (
            <p>
              A power domain is logic that shares a supply and is switched as one. The dot means everything at
              the top, and {d.block} is the name of an instance in the design. Intent attaches to the design
              by instance name, so renaming a block in the code silently detaches it.
            </p>
          ),
          readBy: 'Synthesis, floorplan, placement',
        },
        'up-ports': {
          title: 'Signals the code does not have',
          body: (
            <p>
              The two control signals are created here. After the tool read this file the design had{' '}
              {d.counts.portsAfter} pins where the code declares {d.counts.portsBefore}: {added.join(' and ')}{' '}
              were added. On a real chip a power controller that never sleeps would drive them.
            </p>
          ),
          readBy: 'Synthesis',
        },
        'up-switch': {
          title: 'The power switch',
          body: (
            <p>
              A switch takes the permanent supply in and gives the block's supply out, and is on while sleep
              is low. This is a statement of what must exist. The implementation tool is expected to build it
              from switch cells of the library, and the library used here has none, so in this design it
              remains a statement.
            </p>
          ),
          readBy: 'Floorplan, simulation with power, verification',
        },
        'up-isolation': {
          title: 'An isolation strategy',
          body: (
            <p>
              Every output of the domain is to be held at 0 while iso_n is low. The tool turned this line into{' '}
              {d.counts.isolation} cells, one for each output of the block. The last option says where they
              belong: in the parent, outside the block that loses its supply.
            </p>
          ),
          readBy: 'Synthesis, placement, verification',
        },
        'up-cell': {
          title: 'Which cell to use',
          body: (
            <p>
              The strategy is tied to one cell of the library, whose output is its input ANDed with an enable:{' '}
              {d.isolationCell.function.replace(/[()]/g, '').replace('&', ' AND ')}. This line is why intent
              files are specific to a library and have to be revisited when the library changes.
            </p>
          ),
          readBy: 'Synthesis',
        },
      },
    },
    {
      id: 'report',
      label: 'Power report',
      fileName: f.report.name,
      meta: `${lines(f.report)}. The power section of the flow's final report for the processor core with clock gating.`,
      segments: f.report.segments,
      notes: {
        'rp-head': {
          title: 'One section of the final report',
          body: (
            <p>
              The flow's last report is a long file of sections, one for each question asked of the timer. This
              one is its power estimate for the finished layout, with the real wiring.
            </p>
          ),
        },
        'rp-columns': {
          title: 'Three kinds of power, in watts',
          body: (
            <p>
              Internal power is used inside cells when their pins change. Switching power charges the wires
              between them. Leakage flows whether anything changes or not. The numbers are in watts, so e-03
              is milliwatts and e-09 is nanowatts.
            </p>
          ),
        },
        'rp-sequential': {
          title: 'Flip-flops and latches',
          body: (
            <p>
              All {count(gated.flops)} flip-flops of the core. With {count(gated.gatedFlops)} of them behind
              clock gates, they come to a few percent of the total. In the build without gating this line was
              the largest of the three.
            </p>
          ),
        },
        'rp-combinational': {
          title: 'Logic gates',
          body: <p>Every cell that is neither a flip-flop nor part of the clock network. Clock gating does not touch it.</p>,
        },
        'rp-clock': {
          title: 'The clock network',
          body: (
            <p>
              The clock buffers and the {count(gated.gateCells)} clock gating cells, with the wire they drive.
              Two thirds of the power of this core is spent delivering the clock.
            </p>
          ),
        },
        'rp-empty': {
          title: 'Kinds this design does not have',
          body: <p>Macros are memories and other large blocks. Pads are the cells that connect a chip to its package. This core has neither.</p>,
        },
        'rp-total': {
          title: 'The total, and its split',
          body: (
            <p>
              {mw(total)} in all. The line beneath gives the share of each kind. The report does not say what
              activity was assumed, and that decides every number above. Here it was the timer's default, with
              no recording of a real program.
            </p>
          ),
        },
      },
    },
    {
      id: 'netlist',
      label: 'Gated netlist',
      fileName: f.netlist.name,
      meta: `${lines(f.netlist)}. The finished netlist of the core with clock gating: one clock gate and one of its flip-flops.`,
      segments: f.netlist.segments,
      notes: {
        'nl-gate': {
          title: 'A clock gating cell',
          body: (
            <p>
              Instance {gateName} takes a leaf of the clock tree on CLK and an enable on GATE, and drives a new
              net, {gclk}. In a netlist a gated clock is one more net with an ordinary name. Tools recognise it
              by what the library says about the cell that drives it.
            </p>
          ),
          readBy: 'Clock tree, timing, power analysis',
        },
        'nl-flop': {
          title: 'A flip-flop on the gated clock',
          body: (
            <p>
              One bit of one register. Its clock pin is tied to {gclk}, the output of the gate, and no longer
              to the clock tree. The cell is a plain flip-flop, dfxtp, where the build without gating used an
              enable flip-flop, edfxtp.
            </p>
          ),
          readBy: 'Timing, power analysis',
        },
      },
    },
    {
      id: 'liberty',
      label: 'Clock gate in the library',
      fileName: f.liberty.name,
      meta: `${lines(f.liberty)}. What the SKY130 library says about its smallest clock gating cell.`,
      segments: f.liberty.segments,
      notes: {
        'lb-cell': {
          title: 'The cell',
          body: <p>One entry of the library file read in the Logic Gates topic, among the hundreds of ordinary cells.</p>,
        },
        'lb-kind': {
          title: 'What marks it as a clock gate',
          body: (
            <p>
              This attribute tells every tool that the cell is a clock gate with a latch, for flip-flops that
              capture on the rising edge. Synthesis chooses among cells that carry it when it inserts gates,
              and the timer knows to check the enable.
            </p>
          ),
          readBy: 'Synthesis, clock tree, timing',
        },
        'lb-clock': {
          title: 'The clock pin',
          body: <p>Marked as the clock input of a clock gate. Its capacitance, in pF, is load on the clock tree.</p>,
          readBy: 'Clock tree, timing',
        },
        'lb-enable': {
          title: 'The enable pin',
          body: <p>Marked as the enable. It is an ordinary data signal that happens to end at a clock cell.</p>,
          readBy: 'Synthesis, timing',
        },
        'lb-setup': {
          title: 'The clock gating check',
          body: (
            <p>
              A setup check between the enable and the rising clock, like the one on the data pin of a
              flip-flop. The enable must be steady from {setupMin.toFixed(2)} to {setupMax.toFixed(2)} ns before
              the edge, depending on how sharp the two edges are. A hold check follows it in the file.
            </p>
          ),
          readBy: 'Timing',
        },
        'lb-out': {
          title: 'The gated clock',
          body: <p>The output, marked so that tools treat the net it drives as a clock.</p>,
          readBy: 'Clock tree, timing',
        },
        'lb-function': {
          title: 'The AND',
          body: <p>The output is the clock ANDed with M0, a node inside the cell.</p>,
        },
        'lb-state': {
          title: 'The latch',
          body: (
            <p>
              The table gives the next value of M0 for each state of CLK and GATE. While the clock is low, M0
              follows the enable. While the clock is high the entry is N, no change. So the enable can only
              reach the AND while the clock is low, and a pulse is never cut short.
            </p>
          ),
          readBy: 'Simulation, timing',
        },
      },
    },
  ];
}

const COUNT_SCRIPT = `grep -c dlclkp results/sky130hd/gcd/base/1_2_yosys.v
grep -c dlclkp results/sky130hd/gcd/base/6_final.v
grep -A 12 "finish report_power" reports/sky130hd/gcd/base/6_finish.rpt`;

const RUN_OUTRO =
  'The two counts should be 2 and 12: synthesis found two groups of flip-flops that share an enable, and the clock tree builder split the two gates into copies. The power table should end in a total of 4.83e-03 W, with 1.14e-03 W on the Sequential line. Without clock gating the total should be 5.52e-03 W, with 1.74e-03 W on the Sequential line.';

const PLAIN_SCRIPT = `make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk clean_all
make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk
grep -A 12 "finish report_power" reports/sky130hd/gcd/base/6_finish.rpt`;

export function PowerFilesPage({ completedChapters, onChapterCompleted }: PowerPageProps) {
  const { data, error } = useLowPower();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={POWER_TOPIC}
      page={FILES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Low-power design leaves its marks in four places: a power intent file beside the code, special cells
          in the netlist, the attributes that describe those cells in the library, and a power report at the
          end. This page reads one of each.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="Four files that carry power decisions"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts. The power intent was written for this course and is read by the open-source flow as shown. The report and the netlist are outputs of that flow for the processor core with clock gating, and the library is the public SKY130 library. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <DependsOnThis
            intro="A power decision is never local. Each technique on the last three pages changes what several other steps read and when they have to run again."
            items={[
              {
                consumer: 'Synthesis',
                reads: 'The power intent and the clock gating settings. It inserts clock gates, isolation cells and level shifters, and picks the first mix of cell flavours.',
                rerun: 'When the intent changes, or when the code changes which flip-flops share an enable.',
              },
              {
                consumer: 'Floorplan',
                reads: 'The domains. Each needs its own area, its own power rails and, if it can be switched off, room for its switches.',
                rerun: 'When a domain is added, or grows past the area it was given.',
              },
              {
                consumer: 'Clock tree',
                reads: 'The clock gates and the library attributes that mark them. It moves and copies gates as it builds the tree.',
                rerun: 'When gating changes. The timing of every enable is only known once the tree exists.',
              },
              {
                consumer: 'Timing signoff',
                reads: 'Clock gating checks, the delay of every isolation cell and level shifter, and libraries for each supply voltage in use.',
                rerun: 'For every combination of voltages the chip can be in. Each new power state is more corners.',
              },
              {
                consumer: 'Power analysis',
                reads: 'The finished layout and a recording of activity from a simulation.',
                rerun: 'When the layout changes, and also when only the recorded software changes. The same chip has a different power for every workload.',
              },
              {
                consumer: 'Verification',
                reads: 'The code together with the intent. Simulation then treats the outputs of a sleeping block as unknown, and a separate check looks for crossings with no isolation cell or level shifter.',
                rerun: 'Whenever either file changes. A missing isolation cell cannot be seen in the code alone.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something from the last four pages."
            terms={[
              { term: 'Dynamic power', said: '"active power", "switching"', meaning: 'Power used because signals change: the switching and internal columns of a power report.' },
              { term: 'Leakage', said: '"static power", "standby"', meaning: 'Power used by transistors that are off. It flows whenever the supply is on.' },
              { term: 'Activity', said: '"toggle rate", "activity file", "SAIF", "VCD"', meaning: 'How often each signal changes. Recorded from a simulation and given to the power tool, or guessed by a default when there is no recording.' },
              { term: 'Clock gate', said: '"ICG", "integrated clock gate", "CG"', meaning: 'A cell that passes the clock on only while its enable is high. A latch and an AND gate in one.' },
              { term: 'Clock gating check', said: '"CG check", "enable timing"', meaning: 'The setup and hold checks between the enable of a clock gate and its clock.' },
              { term: 'Power intent', said: '"UPF", "the intent"', meaning: 'The file that says which logic belongs to which supply, what can be switched off and how its borders are protected.' },
              { term: 'Power domain', said: '"domain", "PD", "always-on domain"', meaning: 'Logic that shares a supply and is switched or scaled as one.' },
              { term: 'Power gating', said: '"shut-off", "sleep", "header switch"', meaning: 'Removing the supply of an idle block through switch transistors, to stop its leakage.' },
              { term: 'Isolation cell', said: '"iso cell", "clamp"', meaning: 'A cell that holds a signal from a sleeping block at a known value.' },
              { term: 'Retention flip-flop', said: '"retention flop", "save and restore"', meaning: 'A flip-flop that keeps its value on a second supply while the block around it is off.' },
              { term: 'Level shifter', said: '"LS", "shifter"', meaning: 'A cell with two supplies that carries a signal from a domain at one voltage to a domain at another.' },
              { term: 'Voltage scaling', said: '"DVFS", "low-voltage mode", "overdrive"', meaning: 'Running a block at a lower supply and clock frequency when it has little to do, or a higher one for a burst of speed.' },
              { term: 'Threshold flavour', said: '"multi-Vt", "LVT", "HVT", "Vt swap"', meaning: 'One of several versions of a cell that differ in transistor threshold: faster and leakier, or slower and tighter. Tools swap between them path by path.' },
            ]}
          />

          <RunItYourself
            summary="Build gcd with clock gating and compare its power report."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the whole flow for gcd on SKY130 with clock gate insertion switched on. It took under two minutes here.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk INFER_CLKGATES=1',
              },
              {
                label: 'Count the clock gates after synthesis and in the finished netlist, and read the power section of the final report.',
                code: COUNT_SCRIPT,
              },
              {
                label: 'Build it again without clock gating and read the same section.',
                code: PLAIN_SCRIPT,
              },
            ]}
            outro={RUN_OUTRO}
          />
        </>
      ) : (
        <LoadingNote error={error} what="the power files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(POWER_TOPIC.id, FILES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'where',
            prompt: 'A block is meant to be switched off when idle. Where is that written down?',
            options: [
              { id: 'a', label: 'In the logic of the block, as extra code.' },
              { id: 'b', label: 'In a power intent file kept beside the code, which every tool reads together with the design.' },
              { id: 'c', label: 'Only in the layout, as a gap in the power rails.' },
            ],
            correctId: 'b',
            explanation:
              'The code describes what the logic does. Which supply it runs from, whether that supply can be switched off and how the borders are protected is described separately, and tools add the cells that carry it out.',
          },
          {
            id: 'report',
            prompt: 'A power report shows the clock network using two thirds of the power of a block. What would you check before calling it a problem?',
            options: [
              { id: 'a', label: 'What activity the report assumed, and how much the flip-flops would use if the clock gates were not there.' },
              { id: 'b', label: 'Whether the report was written in watts or milliwatts.' },
              { id: 'c', label: 'Nothing. A clock network above half is always a mistake.' },
            ],
            correctId: 'a',
            explanation:
              'The report read on this page is of that kind, and the block is better for it: clock gating moved power out of the flip-flops and the total fell. A share means little without the total and the activity behind it.',
          },
        ]}
      />
    </TopicShell>
  );
}
