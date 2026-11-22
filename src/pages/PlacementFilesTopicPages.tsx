import { useMemo } from 'react';
import type { PlacementDesignData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import {
  LOGS_PAGE,
  PLACEMENT_TOPIC,
  count,
  fixed,
  usePlacementDesign,
  type PlacementPageProps,
} from '../components/placement/shared';

/* -------------------------------------------------------------------------- */
/* 03  The files: placement logs and metrics                                   */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function fileName(ex: RtlExcerpt): string {
  return ex.path.split('/').pop() ?? ex.name;
}

function buildFiles(data: PlacementDesignData): AnatomyFile[] {
  const f = data.files;
  const gcd = data.designs.find((d) => d.id === 'gcd') ?? data.designs[0];
  const r = gcd.repair;
  const l = gcd.legalization;
  const first = r.passes[0];
  const end = gcd.snapshots.find((s) => s.id === 'global') ?? gcd.snapshots[0];
  const placed = gcd.stages.find((s) => s.id === '3_3_place_gp') ?? gcd.stages[0];
  return [
    {
      id: 'gpLog',
      label: 'Global placement',
      fileName: fileName(f.gpLog),
      meta: `${lines(f.gpLog)}. What the tool printed while it spread the cells of gcd.`,
      segments: f.gpLog.segments,
      notes: {
        'gp-ports': {
          title: 'Before placing, a buffer on every port',
          body: (
            <p>
              The first change to the netlist in this step: {r.inputBuffers} buffers behind the inputs and{' '}
              {r.outputBuffers} in front of the outputs. gcd has {r.inputBuffers + r.outputBuffers + 1} signal pins, and
              the one left alone is the clock. From here on the instance count of the design no longer matches
              the synthesis report.
            </p>
          ),
        },
        'gp-command': {
          title: 'The command, with every setting spelled out',
          body: (
            <>
              <p>
                The flow prints each command before it runs it, so the log shows the values that were actually
                used. Here: a target density of {gcd.targetDensity}, and two modes switched on. Routability-driven
                means the placer watches for regions where the wires would not fit. Timing-driven means it stops
                along the way to repair slow paths.
              </p>
              <p>
                When two runs differ, this line is the first thing to compare. A setting can come from the
                design, from the platform, or from a default, and only the log shows which one won.
              </p>
            </>
          ),
          readBy: 'Anyone comparing two runs.',
        },
        'gp-area': {
          title: 'The room, and what has to fit in it',
          body: (
            <p>
              The core area is the one the floorplan log reported, to the last digit. The movable area is the
              total of the cells that placement is free to position.
            </p>
          ),
        },
        'gp-counts': {
          title: 'Who can move',
          body: (
            <p>
              {count(r.instancesAtStart)} instances: {count(r.movableAtStart)} to place, and {count(r.fixedAtStart)}{' '}
              that are fixed. The fixed ones are the tap cells of the floorplan. On a block with macros, those
              would be counted here too.
            </p>
          ),
        },
        'gp-util': {
          title: 'Utilization, as the placer counts it',
          body: (
            <p>
              {gcd.startUtilizationPct.toFixed(1)} percent, where the floorplan log ended at 47. Three things
              changed. The port buffers were added. The placer added an allowance of 162 um2 for cells whose
              pins are crowded, a few lines earlier in this log. And it took the area under the tap cells out
              of the room. Each tool counts utilization its own way, so figures from two steps cannot be
              compared directly.
            </p>
          ),
        },
        'gp-density': {
          title: 'The target',
          body: (
            <p>
              How full any region may become. It has to be above the utilization on the line before, or the
              cells could not all fit.
            </p>
          ),
        },
        'gp-bins': {
          title: 'The grid that density is measured on',
          body: (
            <p>
              {gcd.bins.nx} by {gcd.bins.ny} bins of {gcd.bins.widthUm} by {gcd.bins.heightUm} um, a little under two
              rows high. Overflow is counted bin by bin: the cell area in each bin beyond what the target
              allows.
            </p>
          ),
        },
        'gp-table': {
          title: 'The progress table',
          body: (
            <>
              <p>
                One row every ten iterations. Overflow is the share of the cell area that lies in bins already
                too full. HPWL is the estimated wirelength. The run starts at 84 percent overflow and stops
                below 10.
              </p>
              <p>
                This table is the health check of a placement. Overflow that stops falling, or wirelength that
                grows without end, means the run is not converging, and usually that the density target cannot
                be met.
              </p>
            </>
          ),
          readBy: 'Dashboards and people, for the same reason: to see whether the run converged.',
        },
        'gp-timing': {
          title: 'A pause to repair',
          body: (
            <p>
              At iteration {first.iteration}, with overflow at {(first.overflow * 100).toFixed(0)} percent, the placer
              hands the half-spread design to the repair step. There are two such pauses in this run. The
              positions are rough, and already good enough to tell which wires will be long.
            </p>
          ),
        },
        'gp-rebuffer': {
          title: 'The repair, as a table',
          body: (
            <p>
              The repair step reports its own progress: how many of the pins it still has to visit, and what it
              has changed so far. On the last row it has inserted {first.buffersForTiming} buffers and the area of
              the cells has grown by a quarter.
            </p>
          ),
        },
        'gp-slack': {
          title: 'Where timing stands',
          body: (
            <p>
              The worst slack after this round, in seconds: {first.worstSlackNs.toFixed(2)} ns. It is still
              negative. The second line is the cost: {fixed(first.areaDeltaUm2)} um2 of new cells that the placer
              now has to find room for, which is why overflow jumps at this point in the chart on the first
              page.
            </p>
          ),
        },
        'gp-route': {
          title: 'A check for crowded wires',
          body: (
            <p>
              The placer estimates how many wires would cross each small tile and compares that with the tracks
              available. Here 1 tile in 101 came out too full. It responds by pretending the cells in that tile
              are larger than they are, which pushes them apart, and placing again.
            </p>
          ),
        },
        'gp-done': {
          title: 'Finished',
          body: <p>The iteration at which overflow fell below the stopping point.</p>,
        },
        'gp-final': {
          title: 'The summary',
          body: (
            <p>
              Cell area grew by about a quarter during placement, nearly all of it from timing repair. The last
              line is the estimated wirelength, {fixed(end.hpwlUm, 1)} um, the number that the next step starts
              from.
            </p>
          ),
          readBy: 'Dashboards. These lines also appear, as numbers, in the metrics file.',
        },
      },
    },
    {
      id: 'dpLog',
      label: 'Detailed placement',
      fileName: fileName(f.dpLog),
      meta: `${lines(f.dpLog)}. The step that makes the placement legal.`,
      segments: f.dpLog.segments,
      notes: {
        'dp-command': {
          title: 'One command, no settings',
          body: <p>Legalization takes the positions it is given and has one goal: a legal placement, with as little movement as possible.</p>,
        },
        'dp-table': {
          title: 'Conflicts, counted',
          body: (
            <p>
              At the start the legalizer counts {l.illegalCellsBefore} illegal cells and{' '}
              {l.violationsBefore - l.illegalCellsBefore} illegal sites, {l.violationsBefore} violations in all.
              One round later every column reads zero. A legalizer that needs many rounds, or cannot reach
              zero, is a sign of a core that is too full.
            </p>
          ),
        },
        'dp-analysis': {
          title: 'How far the cells had to move',
          body: (
            <>
              <p>
                {count(l.moves)} moves, {l.averageDisplacementUm} um on average and {l.maxDisplacementUm} um at most.
                The unit u in this report is the micrometre. Small displacements mean that global placement left
                little to fix.
              </p>
              <p>
                The price is in the last three lines: estimated wirelength went from {fixed(l.hpwlBeforeUm, 1)} to{' '}
                {fixed(l.hpwlLegalizedUm, 1)} um.
              </p>
            </>
          ),
          readBy: 'Anyone judging a placement. A large maximum displacement points to a crowded region.',
        },
        'dp-improve': {
          title: 'Then, small improvements',
          body: (
            <p>
              With the placement legal, a second command tries local changes that keep it legal. The lines
              not shown name them in turn: swapping cells, reordering neighbours, random moves, and flipping
              cells left to right, {l.flips} of them. The goal of each is shorter wires.
            </p>
          ),
        },
        'dp-checks': {
          title: 'The checks that must read zero',
          body: (
            <p>
              Five checks, each with its own message number: cells in the wrong region, cells off a row, cells
              off a site, overlaps, and spacing. Any number other than zero here means the placement cannot go on
              to routing.
            </p>
          ),
          readBy: 'Scripts that decide whether a run passed.',
        },
        'dp-summary': {
          title: 'What the improvements bought',
          body: (
            <p>
              {count(l.relocated)} cells relocated, and wirelength back down from {fixed(l.hpwlLegalizedUm, 1)} to{' '}
              {fixed(l.hpwlImprovedUm, 1)} um. Most of what legalization cost has been recovered.
            </p>
          ),
        },
        'dp-mirror': {
          title: 'A last pass of mirroring',
          body: (
            <p>
              {l.mirrored} cells flipped left to right where that brings their pins closer to what they connect
              to. The figure after it, {fixed(l.hpwlFinalUm, 1)} um, is the wirelength of the finished placement.
            </p>
          ),
        },
      },
    },
    {
      id: 'metrics',
      label: 'The metrics file',
      fileName: fileName(f.metrics),
      meta: `${lines(f.metrics)}. The same step as numbers, written next to the log.`,
      segments: f.metrics.segments,
      notes: {
        'mt-gpl': {
          title: 'A flat list of named numbers',
          body: (
            <>
              <p>
                Next to each log, the flow writes a small JSON file. Each name is built from parts joined by two
                underscores: the step, the area of concern, and the measurement. This one says that global
                placement converged at iteration {end.iteration}, the number in the log.
              </p>
              <p>
                This is the file to read from software. A log is written for people and its wording changes
                between versions. These names are meant to stay.
              </p>
            </>
          ),
          readBy: 'Dashboards, regression checks, and anything that compares runs.',
        },
        'mt-area': {
          title: 'The summary lines of the log',
          body: (
            <p>
              The cell area at the start, what routability and timing each added, and the result. Compare with
              the last part of the global placement log: the same figures, with more digits.
            </p>
          ),
        },
        'mt-wire': {
          title: 'Estimated wirelength',
          body: <p>The HPWL at the end of the step, in micrometres. The word estimated in the name is a warning to whoever plots it next to a routed length.</p>,
        },
        'mt-timing': {
          title: 'Timing, in four numbers',
          body: (
            <p>
              For setup and for hold: ws is the worst slack, and tns is the total of all negative slacks, both in
              nanoseconds. Setup is {placed.wsNs.toFixed(2)} ns at worst and {placed.tnsNs.toFixed(1)} ns in total,
              so many paths fail, not one. Hold has no failing path, so its total is zero.
            </p>
          ),
          readBy: 'Every timing dashboard. These two pairs are the headline numbers of a run.',
        },
        'mt-fmax': {
          title: 'The same slack, as a frequency',
          body: (
            <p>
              The fastest clock this placement could run at, in hertz: 427 MHz, a period of 2.34 ns where
              1.1 ns was asked for.
            </p>
          ),
        },
        'mt-power': {
          title: 'Power, estimated',
          body: (
            <p>
              In watts: 3.9 mW. Like the timing, it is computed from estimated wires and an assumed amount of
              switching, and will be computed again at every later step.
            </p>
          ),
        },
        'mt-count': {
          title: 'How many cells, and how much area',
          body: (
            <p>
              {count(placed.instances ?? 0)} instances and {fixed(placed.areaUm2)} um2. The count includes the tap
              cells. Plotted step by step, these two lines show where a design grows.
            </p>
          ),
        },
        'mt-util': {
          title: 'Utilization, as a fraction',
          body: (
            <p>
              {placed.utilizationPct.toFixed(1)} percent, written as 0.66. The same file gives a percentage a few
              lines earlier. A reader has to check, for every field, which of the two it is.
            </p>
          ),
        },
        'mt-warn': {
          title: 'Warnings and errors',
          body: (
            <p>
              One warning and no errors in this step. The next line of the file names the message, by its
              number. A count that changes from one run to the next is worth a look even when the run passes.
            </p>
          ),
        },
      },
    },
    {
      id: 'placedDef',
      label: 'The placed DEF',
      fileName: fileName(f.placedDef),
      meta: `${lines(f.placedDef)}. The floorplan DEF of the last topic, with the positions filled in.`,
      segments: f.placedDef.segments,
      notes: {
        'pd-count': {
          title: 'More components than before',
          body: (
            <p>
              The floorplan DEF listed 341 components. This one lists {count(end.instances)}: the port buffers and
              the buffers that repair added are now part of the design.
            </p>
          ),
        },
        'pd-logic': {
          title: 'A cell with a position',
          body: (
            <p>
              The same line that ended after the cell name in the floorplan DEF. PLACED means the tools may still
              move it, unlike the FIXED of a tap cell. The position is the lower left corner, in nanometres, and
              FS says the cell is flipped top to bottom, as its row is.
            </p>
          ),
          readBy: 'Clock tree synthesis and routing, and every viewer that draws the layout.',
        },
        'pd-flop': {
          title: 'A flip-flop, by its RTL name',
          body: (
            <p>
              Bit 0 of the register a_reg, still under the name synthesis gave it, with the brackets escaped as
              DEF requires. This is how a position in the layout is traced back to a line of the RTL.
            </p>
          ),
        },
        'pd-port': {
          title: 'A buffer on a port',
          body: (
            <p>
              One of the buffers added at the start of this step. SOURCE TIMING marks a cell that a tool added
              for electrical or timing reasons. It is in no netlist that synthesis wrote.
            </p>
          ),
        },
        'pd-added': {
          title: 'A buffer added by repair',
          body: (
            <p>
              A large buffer, drive strength 12, that the timing repair placed on a slow path. Its name is a
              prefix and a running number. Like the numbered names from synthesis, it will be different in the
              next run.
            </p>
          ),
        },
      },
    },
  ];
}

function LogFindings() {
  return (
    <section className="mt-12">
      <SectionHeading>Reading a flow from the outside</SectionHeading>
      <p className={PROSE}>
        Placement is the first step whose result cannot be judged by looking at one number. Three habits carry
        over to every later step. Read the command line in the log before anything else, since it holds the
        settings that were really used. Take numbers from the metrics file, and use the log to explain them. And
        compare like with like: a slack, an area, or a utilization means little without the name of the step it
        was measured at.
      </p>
    </section>
  );
}

export function PlacementLogsPage({ completedChapters, onChapterCompleted }: PlacementPageProps) {
  const { data, error } = usePlacementDesign();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={PLACEMENT_TOPIC}
      page={LOGS_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Placement writes no new kind of file. Its result is the DEF of the floorplan with positions filled in.
          What it does produce is a long log, and learning to read that log is most of what it takes to tell a
          good placement from a bad one. This page reads the two logs of gcd, the metrics file written beside
          them, and a few lines of the placed DEF.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="The placement of gcd, as the flow recorded it"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the global and detailed placement logs of gcd, of the metrics file the flow wrote beside the first, and of the DEF after placement, all from this course's run of the flow. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <LogFindings />

          <DependsOnThis
            intro="Placement fixes where everything is. The steps after it add wires and clock buffers around those positions, and only nudge them."
            items={[
              {
                consumer: 'Clock tree synthesis',
                reads: 'The position of every flip-flop, to decide where clock buffers go and how to group the flip-flops under them.',
                rerun: 'A new placement means a new tree. The tree also needs free sites near the flip-flops, so a crowded placement makes a worse clock.',
              },
              {
                consumer: 'Routing',
                reads: 'The position of every pin of every cell. Routing can only connect what placement has put down.',
                rerun: 'Regions that placement left too dense show up here as congestion. The cure is usually to place again with other settings, not to route harder.',
              },
              {
                consumer: 'Timing analysis',
                reads: 'Cell positions, to estimate the length and so the delay of every wire before it is routed.',
                rerun: 'Every timing figure between placement and routing rests on these estimates. A new placement changes all of them.',
              },
              {
                consumer: 'Equivalence checking',
                reads: 'The netlist as repair left it, with its resized cells and added buffers.',
                rerun: 'Repair must not change what the logic computes. A formal check can compare the netlist after it with the one before, and has to be run again whenever repair is.',
              },
              {
                consumer: 'Late fixes',
                reads: 'The free sites that are left, and which cells sit next to which.',
                rerun: 'A small change to the logic late in a project is fitted into the existing placement. How much room was left decides whether that is possible.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you watched or read in this topic."
            terms={[
              { term: 'Global placement', said: '"global place", "GP"', meaning: 'The first step: finding roughly where each cell belongs, with overlaps still allowed.' },
              { term: 'Detailed placement and legalization', said: '"detail place", "DP", "legalize"', meaning: 'Moving every cell onto a site of a row with no overlaps, then improving locally without breaking that.' },
              { term: 'HPWL', said: '"half-perimeter wirelength", "wirelength"', meaning: 'The estimate of wire length used before routing: for each net, half the perimeter of the box around its pins.' },
              { term: 'Overflow', said: '"density overflow"', meaning: 'The share of cell area lying in regions fuller than the target. Global placement runs until it is low enough.' },
              { term: 'Target density', said: '"place density"', meaning: 'How full the placer may make any region. The main setting of a placement, always above the utilization.' },
              { term: 'Displacement', meaning: 'How far legalization moved a cell from where global placement put it. Large values point to a crowded region.' },
              { term: 'Congestion', said: '"routability", "hot spot"', meaning: 'More wires wanting to cross a region than it has tracks for. Estimated during placement, confirmed during routing.' },
              { term: 'Timing-driven', said: '"timing-driven placement"', meaning: 'Placement that weighs slow paths more heavily and repairs them as it goes, instead of minimizing wirelength alone.' },
              { term: 'Sizing', said: '"upsize", "downsize", "drive strength"', meaning: 'Exchanging a cell for a stronger or weaker version of the same function.' },
              { term: 'Buffering', said: '"buffer insertion", "rebuffer"', meaning: 'Adding cells that only repeat a signal, to split a heavy load or drive a long wire.' },
              { term: 'Slew', said: '"transition", "edge rate"', meaning: 'How long a signal takes to switch. The library sets a limit on it for every input.' },
              { term: 'Max slew, max cap, max fanout', said: '"DRVs", "max tran", "electrical rules"', meaning: 'The limits repair fixes first. DRV stands for design rule violation, used here for electrical rules, not layout rules.' },
              { term: 'WNS and TNS', said: '"worst slack", "total negative slack"', meaning: 'The slack of the worst path, and the sum of all failing slacks. The first says how bad, the second how widespread.' },
              { term: 'Timing closure', said: '"closing timing", "timing is clean"', meaning: 'The work of getting every path to meet its clock, spread over placement, clock tree, and routing.' },
              { term: 'Placement status', said: '"placed", "fixed", "unplaced"', meaning: 'Whether a component has a position, and whether tools may change it. Written on every component line of a DEF.' },
            ]}
          />

          <RunItYourself
            summary="Place gcd with the flow, read the same lines in its logs, then ask for a tighter placement."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes. Placing gcd took under a minute here, synthesis and floorplan included."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the flow for gcd on SKY130 as far as placement.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk place',
              },
              {
                label: 'From the global placement log: the port buffers, the last iteration, and the estimated wirelength.',
                code: 'grep -E "RSZ-002[78]|GPL-1001|GPL-1018" logs/sky130hd/gcd/base/3_3_place_gp.log',
              },
              {
                label: 'From the detailed placement log: how far the cells moved.',
                code: 'grep -A9 "^Detailed Placement Analysis" logs/sky130hd/gcd/base/3_5_place_dp.log',
              },
              {
                label: 'From the metrics file: worst slack, instance count, and wirelength.',
                code: 'grep -E "setup__ws|instance__count\\"|wirelength" logs/sky130hd/gcd/base/3_3_place_gp.json',
              },
              {
                label: 'Place again with a target density of 0.8 in place of 0.6, and compare.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk PLACE_DENSITY=0.8 clean_place place\ngrep -E "^global_placement|GPL-1001|GPL-1018" logs/sky130hd/gcd/base/3_3_place_gp.log\ngrep -E "legalized HPWL|DPL-0022" logs/sky130hd/gcd/base/3_5_place_dp.log',
              },
            ]}
            outro="In the run made for this course, the tighter target took 739 iterations to converge where the looser one took 449, and its estimate after global placement was a little shorter: 4,985.95 um against 5,006.79. Legalization then cost more. Wirelength rose to 6,076.8 um and ended at 5,440.6 um, where the looser placement ended at 5,206.6. Packing tighter did not give shorter wires."
          />
        </>
      ) : (
        <LoadingNote error={error} what="placement logs" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(PLACEMENT_TOPIC.id, LOGS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'tns',
            prompt: 'A metrics file reports a worst setup slack of -1.25 ns and a total negative slack of -56 ns. What does the pair tell you?',
            options: [
              { id: 'a', label: 'One path fails by 56 ns.' },
              { id: 'b', label: 'The worst path fails by 1.25 ns, and many other paths fail too: their misses add up to 56 ns.' },
              { id: 'c', label: 'The design passes, since the two numbers cancel.' },
            ],
            correctId: 'b',
            explanation:
              'Worst slack says how far the slowest path is from its target. Total negative slack says how widespread the problem is. A design with one bad path and a design with hundreds can share the same worst slack.',
          },
          {
            id: 'source',
            prompt: 'A script needs the instance count after placement for a dashboard. Where should it read it from?',
            options: [
              { id: 'a', label: 'From the wording of a line in the log.' },
              { id: 'b', label: 'From the synthesis report, since placement adds no cells.' },
              { id: 'c', label: 'From the metrics file of the placement step, by the name of the field.' },
            ],
            correctId: 'c',
            explanation:
              'Placement and repair add cells, so the synthesis count is out of date. The metrics file holds the figure under a stable name. Log text is for people and changes between tool versions.',
          },
        ]}
      />
    </TopicShell>
  );
}
