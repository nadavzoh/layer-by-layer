import { useMemo } from 'react';
import type { LateFixesData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import { CORNER_ORDER, count, ns } from '../components/corners/shared';
import { LATE_FIXES_TOPIC, RERUNS_PAGE, um, useLateFixes, type LateFixesPageProps } from '../components/latefixes/shared';

/* -------------------------------------------------------------------------- */
/* 03  What has to rerun                                                       */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} ${ex.lineCount === 1 ? 'line' : 'lines'}`;
}

function buildFiles(data: LateFixesData): AnatomyFile[] {
  const f = data.files;
  const c = data.layout.counts;
  const ch = data.change;
  const first = ch.list[0];
  const k = data.counter;
  const legal = f.log.segments.find((s) => s.id === 'al-legal')?.text ?? '';
  const totalMoved = /total displacement\s+([\d.]+)/.exec(legal)?.[1];
  return [
    {
      id: 'find',
      label: 'Finding the change',
      fileName: f.find.name,
      meta: `${lines(f.find)}. A script for the timer, written for this course, that asks for a repair and writes it down.`,
      segments: f.find.segments,
      notes: {
        'ef-comment': {
          title: 'What this script is',
          body: (
            <p>
              A Tcl script that reads a finished layout and a set of constraints it no longer meets, and ends by
              writing a change list. It changes nothing itself.
            </p>
          ),
          readBy: 'The timer',
        },
        'ef-lib': {
          title: 'The library of the failing scene',
          body: (
            <p>
              A repair is found where the violation is. With the {ns(data.request.periodAfterNs, 1)} clock only the slow
              scene fails, so the slow library is loaded. A violation in several scenes needs them all loaded,
              as on the last page of the Timing topic.
            </p>
          ),
        },
        'ef-layout': {
          title: 'Layout, constraints and wires',
          body: (
            <p>
              The routed layout, the new constraints, and the parasitics of the wires as they are now. The layout
              is the one from just before the filler cells were placed. Fillers occupy every gap in the rows, so
              on a layout that already has them they are taken out first.
            </p>
          ),
        },
        'ef-rc': {
          title: 'A wire estimate, to satisfy the command',
          body: (
            <p>
              The resistance and capacitance per length that the flow uses for wires before they are routed. This
              tool's repair command will not start without them.
            </p>
          ),
        },
        'ef-remember': {
          title: 'A snapshot',
          body: <p>The library cell of every instance, kept in a table, so that the script can tell afterwards what the repair changed.</p>,
        },
        'ef-repair': {
          title: 'The repair command',
          body: (
            <p>
              Repair setup violations, and use one kind of edit only: swapping a cell for a stronger version.
              The last option forbids swapping the input pins of a cell, which would change connections and so
              would not show up in a list of cells. This is where the candidates of the previous page are tried.
            </p>
          ),
        },
        'ef-expect': {
          title: 'What the timer expects',
          body: (
            <p>
              Worst slack and total negative slack after the repair, as the timer sees them:{' '}
              {ns(ch.predictedWorstNs, 3, true)} here. This is the expected slack of the previous page.
            </p>
          ),
        },
        'ef-write': {
          title: 'Writing the change list',
          body: (
            <p>
              Each instance whose cell differs from the snapshot becomes one line. A timer built for signoff
              writes its change list directly, in the command language of the tool that will apply it.
            </p>
          ),
        },
      },
    },
    {
      id: 'changes',
      label: 'The change list',
      fileName: f.changes.name,
      meta: `${lines(f.changes)}. Written by the script in the first tab. This file is the change order.`,
      segments: f.changes.segments,
      notes: {
        'ch-line': {
          title: 'One edit',
          body: (
            <p>
              A command, an instance, and the library cell it should become. {first.instance} was a {first.from}.
              Nothing here says where the cell goes or which wires change. That is left to the tool that
              applies the list, and it is why applying it takes the script in the next tab.
            </p>
          ),
          readBy: 'The place and route tool',
        },
      },
    },
    {
      id: 'apply',
      label: 'Applying it',
      fileName: f.apply.name,
      meta: `${lines(f.apply)}. A script for the place and route tool, written for this course. One line makes the change, the rest restores a finished layout.`,
      segments: f.apply.segments,
      notes: {
        'ea-comment': {
          title: 'What this script is',
          body: (
            <p>
              The second half of a change order. It reads the same routed layout, applies the list, and writes a
              new set of final files under the names the flow uses, so that every later step can read them
              unchanged.
            </p>
          ),
          readBy: 'The place and route tool',
        },
        'ea-read': {
          title: 'The layout to change',
          body: <p>The routed layout again. No timing is computed in this script, so one library is enough.</p>,
        },
        'ea-settings': {
          title: 'The same router settings',
          body: (
            <p>
              Which layers signals and clock nets may use, and how much of each layer the global router holds
              back. They repeat what the flow used, so that new wires are planned by the same rules as the old.
            </p>
          ),
        },
        'ea-note': {
          title: 'Start watching',
          body: <p>From this line on, the global router keeps a note of every net that a change touches.</p>,
        },
        'ea-change': {
          title: 'The change',
          body: (
            <p>
              The {lines(f.changes)} of the change list run here. After this line the swapped cells have their new,
              wider outlines and may overlap their neighbours.
            </p>
          ),
        },
        'ea-legal': {
          title: 'Legalize',
          body: (
            <p>
              Cells are shifted until every one sits on a row, on the grid, and overlaps nothing. Here{' '}
              {count(c.moved)} moved, by {um(c.maxShiftUm)} at most. The second command checks the result.
            </p>
          ),
        },
        'ea-route': {
          title: 'Reroute',
          body: (
            <p>
              The global router plans new corridors for the nets it noted, {count(ch.reroutedNets)} of them. The
              detailed router then works on a layout that already has wires and repairs it. It ended with{' '}
              {count(c.rewired)} of {count(c.nets)} nets changed.
            </p>
          ),
        },
        'ea-antenna': {
          title: 'Antenna check',
          body: (
            <p>
              New wires can collect charge during manufacturing, like any others. The check from the Routing
              topic runs again on the whole design.
            </p>
          ),
        },
        'ea-fill': {
          title: 'Fillers',
          body: <p>The gaps in the rows are not where they were. Filler cells are placed in the gaps that remain and connected to power.</p>,
        },
        'ea-write': {
          title: 'The new final files',
          body: (
            <p>
              The layout database, the layout as a text file, and the netlist. The netlist leaves out filler and
              tap cells, which have no logic, so that it can be compared with the netlist from before the change.
              The new constraints are copied alongside to make the set complete.
            </p>
          ),
        },
        'ea-extract': {
          title: 'Extract again',
          body: (
            <p>
              The parasitics file from before the change describes wires that are gone. Extraction runs again
              and writes a new one. Only after this line can the repaired layout be timed.
            </p>
          ),
        },
      },
    },
    {
      id: 'log',
      label: 'The log',
      fileName: f.log.name,
      meta: `${lines(f.log)}. What the place and route tool printed while it ran the script in the previous tab.`,
      segments: f.log.segments,
      notes: {
        'al-legal': {
          title: 'How far cells moved',
          body: (
            <p>
              Legalization reports displacement: the distance cells were moved, in um.
              {totalMoved && ` The total of ${totalMoved} is spread over ${count(c.moved)} cells, none moved by more than ${um(c.maxShiftUm)}.`}{' '}
              This is the first number to read in such a log. A
              large maximum means a cell found no room near where it was. On {k.designName} it was{' '}
              {um(k.counts.maxShiftUm, 1)}.
            </p>
          ),
        },
        'al-reroute': {
          title: 'Nets handed to the global router',
          body: <p>The nets the global router noted since the change began. It plans a new corridor for each of them.</p>,
        },
        'al-violations': {
          title: 'The detailed router, one round',
          body: (
            <p>
              The router's own rule check, as on the Routing topic's pages. It ends its first round with no
              violations. On {k.designName}, the same step needed {count(k.change.routerRounds)} rounds.
            </p>
          ),
        },
        'al-wires': {
          title: 'The wires after the change',
          body: (
            <p>
              Totals for the whole design: {um(c.wireUmAfter, 0)} of wire and {count(c.viasAfter)} vias. Before the
              change it was {um(c.wireUmBefore, 0)} and {count(c.viasBefore)}.
            </p>
          ),
        },
        'al-antenna': {
          title: 'Antenna check',
          body: <p>No net and no pin violates the antenna rules.</p>,
        },
        'al-fill': {
          title: 'Fillers',
          body: <p>{count(ch.fillers)} filler cells went into the gaps.</p>,
        },
        'al-extract': {
          title: 'Extraction',
          body: (
            <p>
              Every net is extracted again, not only the changed ones. Comparing the result with the file from
              before the change is how this course counted {count(c.recapped)} nets with a different capacitance.
            </p>
          ),
        },
      },
    },
  ];
}

function RerunChain({ data }: { data: LateFixesData }) {
  const c = data.layout.counts;
  const ch = data.change;
  const worstSetup = Math.min(...CORNER_ORDER.map((id) => data.after.scenes[id].setup.worst));
  const worstHold = Math.min(...CORNER_ORDER.map((id) => data.after.scenes[id].hold.worst));
  const failing = CORNER_ORDER.reduce((s, id) => s + data.after.scenes[id].setup.failing + data.after.scenes[id].hold.failing, 0);
  const rows: { step: string; why: string; result: string; open?: boolean }[] = [
    {
      step: 'Legalization',
      why: 'A swapped cell has a different width.',
      result: `${count(c.moved)} cells moved, by ${um(c.maxShiftUm)} at most.`,
    },
    {
      step: 'Routing',
      why: 'Pins are in new places.',
      result: `${count(ch.reroutedNets)} nets handed to the global router, ${count(c.rewired)} with different wires in the end, ${count(ch.routerViolations)} violations after ${count(ch.routerRounds)} ${ch.routerRounds === 1 ? 'round' : 'rounds'}.`,
    },
    {
      step: 'Antenna check',
      why: 'There are new wires.',
      result: `${count(ch.antennaViolations)} violations.`,
    },
    {
      step: 'Filler cells',
      why: 'The gaps in the rows have changed.',
      result: `${count(ch.fillers)} placed.`,
    },
    {
      step: 'Extraction',
      why: 'Wires changed, and so did the neighbours of wires.',
      result: `A different capacitance on ${count(c.recapped)} of ${count(c.extractedNets)} nets.`,
    },
    {
      step: 'Timing, every scene',
      why: 'Cells and parasitics both changed.',
      result:
        failing === 0
          ? `Setup and hold pass in all ${CORNER_ORDER.length} scenes. Smallest setup slack ${ns(worstSetup, 3, true)}, smallest hold slack ${ns(worstHold, 3, true)}.`
          : `${count(failing)} checks still fail.`,
    },
    {
      step: 'Equivalence check',
      why: 'The netlist was edited after it was last proven.',
      result: data.checks.identical
        ? `The netlists before and after are identical in function, compared on ${count(data.checks.outputsCompared)} outputs.`
        : 'The netlists before and after differ.',
    },
    {
      step: 'Design-rule and layout-versus-schematic checks',
      why: 'The layout changed. The router checks its own rules, not the full set.',
      result: 'Not run for this page. In a project both run again on the whole block before the change counts as done.',
      open: true,
    },
  ];
  return (
    <section className="mt-12">
      <SectionHeading>The chain of reruns</SectionHeading>
      <p className={PROSE}>
        The change list has {lines(data.files.changes)}. Bringing the layout back to a finished, checked state
        took every step in this table, in this order. Each one consumes the output of the one before, so none
        can be skipped and none can run early.
      </p>
      <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <caption className="sr-only">Steps that ran again after the change, why each was needed and its result</caption>
          <thead>
            <tr className="border-b-[1.5px] border-ds-line bg-ds-draft font-ds-mono text-xs uppercase tracking-wide text-ds-muted">
              {['Ran again', 'Because', 'Result here'].map((h) => (
                <th key={h} scope="col" className="px-5 py-3 font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y-[1.5px] divide-ds-line">
            {rows.map((r, i) => (
              <tr key={r.step} className="align-top">
                <th scope="row" className="w-[26%] px-5 py-4 text-[15px] font-bold leading-snug text-ds-ink">
                  <span className="mr-2 font-ds-mono text-[13px] text-ds-muted">{i + 1}</span>
                  {r.step}
                </th>
                <td className="w-[30%] px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">{r.why}</td>
                <td className={`px-5 py-4 text-[14.5px] leading-relaxed ${r.open ? 'text-ds-muted' : 'text-ds-ink-body'}`}>{r.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={PROSE}>
        If timing had still failed at step 6, the answer would have been another change list and another trip
        down the table. Projects count these trips, and plan for several. Each one is short, but the last
        steps are not: on a large block, extraction and timing in every scenario take hours however small the
        change was.
      </p>
    </section>
  );
}

const NEW_SDC = `sed 's/-period 1.1000/-period 4.7000/' results/sky130hd/gcd/base/6_final.sdc > new.sdc`;

const FIND_SCRIPT = `cat > find.tcl <<'EOF'
set r results/sky130hd/gcd/base
read_liberty sky130_fd_sc_hd__ss_100C_1v60.lib
read_db $r/5_2_route.odb
read_sdc new.sdc
read_spef $r/6_final.spef
source platforms/sky130hd/setRC.tcl
report_worst_slack -max
set block [ord::get_db_block]
foreach inst [$block getInsts] { set before([$inst getName]) [[$inst getMaster] getName] }
repair_timing -setup -sequence sizeup -skip_pin_swap
report_worst_slack -max
set out [open changes.tcl w]
foreach inst [$block getInsts] {
  set name [$inst getName]
  set cell [[$inst getMaster] getName]
  if { $cell ne $before($name) } { puts $out "replace_cell $name $cell" }
}
close $out
EOF
../tools/install/OpenROAD/bin/openroad -no_init -exit find.tcl
cat changes.tcl`;

const APPLY_SCRIPT = `cat > apply.tcl <<'EOF'
set r results/sky130hd/gcd/base
read_liberty sky130_fd_sc_hd__ss_100C_1v60.lib
read_db $r/5_2_route.odb
read_sdc new.sdc
set_global_routing_layer_adjustment met1-met5 0.2
set_routing_layers -signal met1-met5 -clock met3-met5
global_route -start_incremental
source changes.tcl
detailed_placement
global_route -end_incremental -verbose
detailed_route
check_antennas
define_process_corner -ext_model_index 0 X
extract_parasitics -ext_model_file platforms/sky130hd/rcx_patterns.rules
write_spef repaired.spef
read_spef repaired.spef
report_worst_slack -max
report_worst_slack -min
EOF
../tools/install/OpenROAD/bin/openroad -no_init -exit apply.tcl`;

export function LateFixesRerunsPage({ completedChapters, onChapterCompleted }: LateFixesPageProps) {
  const { data, error } = useLateFixes();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={LATE_FIXES_TOPIC}
      page={RERUNS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A late change is small on paper. This page reads the paper: the script that found the repair of the
          last two pages, the change list it wrote, the script that applied it, and the log of that run. Then
          it counts what a two-line file set in motion.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title={`The files of one change to ${data.request.design}`}
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts. The two scripts are the ones in this course's repository that produced every number in this topic. The change list is what the first script wrote, and the log is what the place and route tool printed while running the second. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <RerunChain data={data} />

          <DependsOnThis
            intro="A late fix produces a new version of files that other people had already taken as final. Most of what depends on it is about noticing that, and repeating the right work."
            items={[
              {
                consumer: 'Timing signoff',
                reads: 'The repaired layout and its newly extracted parasitics.',
                rerun: 'Every scenario is timed again after every change list. Results from before the change describe a layout that no longer exists.',
              },
              {
                consumer: 'Physical verification',
                reads: 'The changed layout.',
                rerun: 'Design-rule and layout-versus-schematic checks run again on the block. A clean result from before the change does not carry over.',
              },
              {
                consumer: 'Equivalence checking',
                reads: 'The netlist after the change, with the netlist before it or the RTL.',
                rerun: 'The comparison runs again. For a timing repair it must find no difference. For a functional change it is run against the corrected RTL.',
              },
              {
                consumer: 'RTL and its verification',
                reads: 'For a functional change, the description of what was patched in the netlist.',
                rerun: 'The same correction is made in the RTL and simulated, so that the source and the layout describe the same circuit again.',
              },
              {
                consumer: 'The chip around this block',
                reads: 'The block as released: its layout, its netlist, its parasitics and its timing at the pins.',
                rerun: 'The block is released again. The level above takes the new version and repeats its own timing and checks.',
              },
              {
                consumer: 'Tools that track results',
                reads: 'Which change lists a layout contains, and which layout each report was made from.',
                rerun: 'Every report gains a question: before or after which change. A report filed against the wrong version is the classic late mistake.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you watched or read on the last three pages."
            terms={[
              { term: 'ECO', said: '"ee-see-oh", "engineering change order"', meaning: 'A change made in place to a finished netlist and layout, and the file that describes it.' },
              { term: 'Change list', said: '"ECO file", "ECO script"', meaning: 'The edits of one change order as commands: swap this cell, add that buffer, reconnect this pin.' },
              { term: 'Timing ECO', said: '"timing fix", "setup fix", "hold fix"', meaning: 'A change that repairs timing violations and leaves the logic as it was.' },
              { term: 'Functional ECO', said: '"logic ECO", "netlist patch"', meaning: 'A change to what the circuit does, made in the netlist because a bug was found after the layout.' },
              { term: 'Metal-only ECO', said: '"metal fix", "metal spin"', meaning: 'A change made with wires alone, so that only the masks of the metal layers are made again.' },
              { term: 'Spare cells', said: '"spares", "spare gates"', meaning: 'Unconnected cells spread over a block when it is placed, kept for metal-only changes.' },
              { term: 'Freeze', said: '"RTL freeze", "netlist freeze"', meaning: 'The date after which that kind of file changes only through a change order.' },
              { term: 'Upsize, downsize', said: '"sizing", "cell swap"', meaning: 'Replacing a cell with a stronger or weaker version of the same function.' },
              { term: 'What-if', said: '"what-if analysis"', meaning: 'Trying an edit in the timer, on its own copy of the design, to see the slack it would give.' },
              { term: 'Hold buffer', said: '"delay cell", "hold fixing"', meaning: 'A cell added to a short path to slow it down until the hold check passes.' },
              { term: 'ECO place and route', said: '"incremental placement", "ECO route"', meaning: 'Placing and wiring only what a change list touched, and leaving the rest of the layout alone.' },
              { term: 'Legalization', said: '"legalize"', meaning: 'Moving cells the smallest distance that puts every one on a row with no overlap.' },
              { term: 'Displacement', meaning: 'How far legalization moved cells. A large value warns that the change did not fit where it was aimed.' },
              { term: 'ECO loop', said: '"ECO round", "iteration"', meaning: 'One pass of finding a change, applying it, extracting and timing again. Projects plan for several.' },
            ]}
          />

          <RunItYourself
            summary="Repair a timing violation in a finished layout of gcd."
            intro="You need Docker and a network connection. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes. The clock period below is invented so that the slow library fails by a little."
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
                label: 'Fetch the slow library from the public SKY130 cell library.',
                code: 'curl -sLO https://raw.githubusercontent.com/efabless/skywater-pdk-libs-sky130_fd_sc_hd/master/timing/sky130_fd_sc_hd__ss_100C_1v60.lib',
              },
              {
                label: 'Copy the constraints of the finished layout with a new clock period.',
                code: NEW_SDC,
              },
              {
                label: 'Ask the timer for a repair and write the change list.',
                code: FIND_SCRIPT,
              },
              {
                label: 'Apply the list, reroute, extract, and time the repaired layout.',
                code: APPLY_SCRIPT,
              },
            ]}
            outro="The first report in the find step should show a worst slack of -0.04. The repair resizes 1 instance and expects 0.03, and changes.tcl holds one line: replace_cell _119_/_228_ sky130_fd_sc_hd__a221oi_4. In the apply step the global router reroutes 4 nets, the detailed router reaches 0 violations after a few rounds, the antenna check finds none, and the last two lines read worst slack max 0.02 and worst slack min 0.40."
          />
        </>
      ) : (
        <LoadingNote error={error} what="late fix files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(LATE_FIXES_TOPIC.id, RERUNS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'skip',
            prompt: 'A change list swaps two cells in a block of many thousands. Which of these may be skipped afterwards?',
            options: [
              { id: 'a', label: 'Extraction, since the wires of nearly all nets are untouched.' },
              { id: 'b', label: 'Timing in the scenes that passed before the change.' },
              { id: 'c', label: 'Neither. Wires changed, so parasitics are out of date, and a repair in one scene can break a check in another.' },
            ],
            correctId: 'c',
            explanation:
              'The size of the list says nothing about the size of what must be checked. Here two lines changed the capacitance of far more nets than they rerouted, and every scene had to be timed again.',
          },
          {
            id: 'equivalence',
            prompt: 'A timing repair only swaps cells for stronger versions of the same function. Why is the netlist still checked for equivalence afterwards?',
            options: [
              { id: 'a', label: 'A stronger cell computes a slightly different function.' },
              { id: 'b', label: 'The change list says what was intended. The check shows that what was done to the netlist is that and nothing else.' },
              { id: 'c', label: 'Filler cells change the logic of the rows they are in.' },
            ],
            correctId: 'b',
            explanation:
              'The list passes through several tools on its way into the layout. The equivalence check is the proof that none of them changed the logic, by a wrong cell name or a reconnected pin.',
          },
        ]}
      />
    </TopicShell>
  );
}
