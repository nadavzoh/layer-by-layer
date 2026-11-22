import { useMemo } from 'react';
import type { RoutingDesignData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import { FILES_PAGE, ROUTING_TOPIC, byId, count, useRoutingDesign, type RoutingPageProps } from '../components/routing/shared';

/* -------------------------------------------------------------------------- */
/* 03  The files: the routed layout                                            */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function fileName(ex: RtlExcerpt): string {
  return ex.path.split('/').pop() ?? ex.name;
}

function buildFiles(data: RoutingDesignData): AnatomyFile[] {
  const f = data.files;
  const gcd = byId(data, 'gcd');
  const g = gcd.global;
  const d = gcd.detailed;
  const rounds = d.runs[0].iterations;
  const first = rounds[0];
  const kind = (name: string) => first.kinds.find((k) => k.kind === name)?.count ?? 0;
  const met1 = g.congestion.find((c) => c.layer === 'met1') ?? g.congestion[0];
  const pinVias = d.viasByLayer.find((v) => v.from === 'li1')?.count ?? 0;
  const cuts = d.viasByLayer.find((v) => v.from === 'met1')?.count ?? 0;
  const net = gcd.net;
  return [
    {
      id: 'grtLog',
      label: 'The global routing log',
      fileName: fileName(f.grtLog),
      meta: `${lines(f.grtLog)}. What the tool printed while it planned the routing of gcd and repaired timing on that plan.`,
      segments: f.grtLog.segments,
      notes: {
        'gr-command': {
          title: 'The command',
          body: (
            <p>
              Global routing, with a file to write congestion to if any is left, and permission for up to 30 extra
              rounds of detours. As in every step of this flow, the command is printed before it runs.
            </p>
          ),
        },
        'gr-layers': {
          title: 'Which layers may be used',
          body: (
            <p>
              Signals may use {g.minLayer} to {g.maxLayer}. li1, below them, is left to the insides of cells. An
              adjustment is a share of the tracks that the router is told to leave free, as a reserve. The global
              one is zero. This flow sets its reserve layer by layer instead, and it shows in the table further
              down.
            </p>
          ),
        },
        'gr-pitch': {
          title: 'The pitch of each layer',
          body: (
            <p>
              The distance from one track to the next, in um. It grows on the way up: {gcd.grid.layers[0].pitchUm} on
              met1, {gcd.grid.layers[4].pitchUm} on met5. The upper layers are thicker and their wires wider, so
              fewer of them fit side by side.
            </p>
          ),
        },
        'gr-nets': {
          title: 'What there is to route',
          body: (
            <p>
              No macros. The blockages are shapes already on the routing layers that wires must avoid, the power
              grid among them. {g.clockNets} nets belong to the clock. The degree of a net is the number of pins it joins: at
              least 2, at most {g.maxDegree}.
            </p>
          ),
        },
        'gr-resources': {
          title: 'How much room there is',
          body: (
            <>
              <p>
                Room is counted in tracks that cross from one tile to the next, summed over the die. Original is
                what the shapes already on a layer, the power grid above all, leave free.
              </p>
              <p>
                Derated is what remains after the reserve this flow asks for, a fifth of every layer. The
                reduction comes out above 20 percent because the tracks of a crossing are whole numbers, and far
                above it on met5, where a crossing has only one or two. Derated is what the nets can have.
              </p>
            </>
          ),
        },
        'gr-congestion': {
          title: 'The result to look for',
          body: (
            <>
              <p>
                Resource is the room from the table above. Demand is what the corridors of all nets ask for. On
                met1 that is {count(met1.demand)} of {count(met1.resource)}, or {met1.usagePct} percent.
              </p>
              <p>
                The three numbers at the end are overflow: the worst horizontal crossing, the worst vertical one,
                and the total. Three zeros mean every net has a corridor with room in it.
              </p>
            </>
          ),
          readBy: 'Anyone deciding whether a block can go on to detailed routing. A script that parses this table should read the last column first.',
        },
        'gr-length': {
          title: 'A first length',
          body: (
            <p>
              {count(g.nets)} nets, and {count(g.wirelengthUm)} um of wire. This length is measured along the
              corridors, from tile to tile, so it is coarse: the real wires of the next log add up to{' '}
              {count(d.wirelengthUm)} um. Compare it only with the same line of another run.
            </p>
          ),
        },
        'gr-repair': {
          title: 'Timing repair, on the plan',
          body: (
            <p>
              The parasitics of every net are estimated again, now from its corridor, and the same repair command
              as after placement and after the clock tree runs on those numbers.
            </p>
          ),
        },
        'gr-incremental': {
          title: 'Routing only what changed',
          body: (
            <p>
              Between the two global_route lines, the repaired cells were fitted back into the rows, which took{' '}
              {count(g.repair.moves)} moves. The router then plans again only the nets whose pins moved. This is
              incremental routing, and its congestion report goes to a file of its own.
            </p>
          ),
        },
        'gr-antenna': {
          title: 'Antennas, checked on the plan',
          body: (
            <p>
              The corridors are enough to estimate which nets would have long wires hanging on a gate during
              manufacturing. gcd has none. For the processor core the same line reads {byId(data, 'riscv32i').global.antenna.found}.
            </p>
          ),
        },
      },
    },
    {
      id: 'guide',
      label: 'The guides',
      fileName: fileName(f.guide),
      meta: `${lines(f.guide)}. The plan itself: for every net, the boxes it may be routed in. Written by the global router, read by the detailed router.`,
      segments: f.guide.segments,
      notes: {
        'gd-net': {
          title: 'One block per net',
          body: (
            <p>
              The name of a net, then its boxes between parentheses. This is net {net.name}, the one drawn on the
              previous page.
            </p>
          ),
        },
        'gd-box': {
          title: 'A box and a layer',
          body: (
            <p>
              Two corners in nanometres, lower left then upper right, and the layer the box is on. This one runs
              from x 55200 to 69000, two tiles of 6900 wide, on met1. Its height, 69000 to 80025, is the top row of
              tiles, which is taller than the others because the die is not a whole number of tiles high.
            </p>
          ),
          readBy: 'The detailed router. Also any script that draws where a net is allowed to go.',
        },
        'gd-pins': {
          title: 'Where the pins are',
          body: (
            <p>
              Boxes on li1 are single tiles that hold one or more pins of the net. They tell the detailed router
              where it has to come down to the cells.
            </p>
          ),
        },
        'gd-more': {
          title: 'More of the same',
          body: <p>Another stretch on met1, then one more tile with a pin and the met1 above it. Boxes may overlap. Together they cover the corridor.</p>,
        },
        'gd-met2': {
          title: 'The vertical part',
          body: (
            <p>
              One tile wide and two tall, on met2. This is the part of the corridor that carries the net from one
              group of rows to another, since met1 only runs across.
            </p>
          ),
        },
        'gd-end': {
          title: 'End of the net',
          body: <p>A last box, and the closing parenthesis. The next line is the name of the next net.</p>,
        },
      },
    },
    {
      id: 'drtLog',
      label: 'The detailed routing log',
      fileName: fileName(f.drtLog),
      meta: `${lines(f.drtLog)}. What the tool printed while it turned the plan for gcd into wires.`,
      segments: f.drtLog.segments,
      notes: {
        'dr-command': {
          title: 'The command',
          body: (
            <p>
              Detailed routing, with the file to write remaining violations to, and a limit of 64 rounds. A run that
              reaches the limit stops with violations left.
            </p>
          ),
        },
        'dr-access': {
          title: 'Can every pin be reached',
          body: (
            <>
              <p>
                Before any wire, the router works out for each pin where a via may land on it. Those places are
                called access points. It does this once for each distinct kind of cell and the way it is turned,
                the second line, and not for every cell of the first.
              </p>
              <p>
                The line to check is the last one: no pin without an access point. A pin that cannot be reached
                makes a block unroutable however empty it is.
              </p>
            </>
          ),
        },
        'dr-guides': {
          title: 'The plan, read back',
          body: <p>The boxes of the guide file, after the router merged and split them for its own use.</p>,
        },
        'dr-grid': {
          title: 'The same tiles',
          body: (
            <p>
              11 columns and 11 rows, 6900 nm apart. The detailed router uses the tiles of the global router, and the
              DEF carries the same two lines.
            </p>
          ),
        },
        'dr-assign': {
          title: 'A first track for every piece',
          body: (
            <p>
              Each piece of corridor is given a track. This is a first, rough version of the wiring that looks at
              few rules. The rounds that follow repair what it leaves.
            </p>
          ),
        },
        'dr-first': {
          title: 'The first round',
          body: <p>Rounds are counted from zero. Each ends with the three blocks that follow: violations, wire length, vias.</p>,
        },
        'dr-table': {
          title: 'What is wrong, and where',
          body: (
            <>
              <p>
                {count(first.violations)} violations after the first round, by kind and by layer. {kind('Short')} are
                shorts, all on met1, where most of the wire is. {kind('Metal Spacing')} are shapes too close together.
              </p>
              <p>Recheck is the router's own bookkeeping for places it wants to look at again. It is not a rule of the process.</p>
            </>
          ),
          readBy: 'A dashboard that follows a long routing run. The trend of this number tells early whether the run will finish clean.',
        },
        'dr-length': {
          title: 'Wire so far',
          body: (
            <p>
              The total and the share of each layer. li1 stays at zero in every round: the router never draws wire
              on it.
            </p>
          ),
        },
        'dr-last': {
          title: 'The fourth round',
          body: (
            <p>
              The router changes its strategy from round to round, and the log names the strategy. What matters to a
              reader is the count that follows.
            </p>
          ),
        },
        'dr-clean': {
          title: 'Clean',
          body: (
            <p>
              Zero. The counts of the four rounds were {rounds.map((r) => r.violations).join(', ')}. The file named in
              the command for remaining violations is written empty.
            </p>
          ),
        },
        'dr-done': {
          title: 'The finished wiring',
          body: (
            <p>
              {count(d.wirelengthUm)} um in all. These are the numbers that the flow copies into its metrics file,
              and the ones a report on the block should quote.
            </p>
          ),
        },
        'dr-vias': {
          title: 'Vias, by the layer they start from',
          body: (
            <p>
              {count(d.vias)} vias. {count(pinVias)} go up from li1, which means from a pin. {count(cuts)} join met1 and
              met2. Very few go higher. The first row is the level below li1, where this router places nothing.
            </p>
          ),
        },
        'dr-antenna': {
          title: 'Antennas, checked on the wires',
          body: (
            <p>
              The same check as in the global routing log, now on the real wires. Nothing to repair in gcd.
            </p>
          ),
        },
      },
    },
    {
      id: 'def',
      label: 'The DEF',
      fileName: fileName(f.def),
      meta: `${lines(f.def)}. The layout of gcd after routing: the same components as before, and now a route for every net.`,
      segments: f.def.segments,
      notes: {
        'df-tracks': {
          title: 'The tracks',
          body: (
            <p>
              Each line declares a family of tracks: where the first one is, how many there are, and how far apart,
              in nanometres. X lines are vertical tracks at those x positions, Y lines are horizontal ones. Every
              layer has both. Its wires mostly follow the family that matches its direction.
            </p>
          ),
        },
        'df-grid': {
          title: 'The tiles',
          body: <p>The grid of the global router, kept in the file so that later tools can use the same one.</p>,
        },
        'df-viadefs': {
          title: 'Vias this design defines',
          body: (
            <p>
              Four via shapes made for this layout. They are the wide, many-cut vias of the power grid. The small
              vias that signals use are defined in the technology file and only named here.
            </p>
          ),
        },
        'df-net': {
          title: 'The net, as before',
          body: (
            <p>
              Name, pins and use, exactly as in the DEF after placement. What is new is everything that follows it.
            </p>
          ),
        },
        'df-wires': {
          title: 'The wires',
          body: (
            <>
              <p>
                ROUTED opens the wiring and each NEW starts another piece: a layer, then points in nanometres. An
                asterisk repeats the coordinate of the point before it.
              </p>
              <p>
                So the first line is a short piece of met1 from y 74630 up to 74970: 340 nm, the step from one
                track to the next. These{' '}
                {net.wires.length} lines are the {net.wires.length} pieces of wire drawn on the previous page.
              </p>
            </>
          ),
          readBy: 'Extraction, which turns each piece into resistance and capacitance. Layout viewers. Scripts that measure or trace nets.',
        },
        'df-plugs': {
          title: 'The vias',
          body: (
            <p>
              A layer, one point, and the name of a via in place of a second point. L1M1 lifts from li1 to met1, at
              a pin. M1M2 joins met1 and met2. The exact shapes of each named via, on the two metals and the cut
              between them, are in the technology file. The semicolon ends the net.
            </p>
          ),
        },
        'df-clock': {
          title: 'A clock net',
          body: (
            <>
              <p>
                The net from the root of the clock tree to the four buffers below it. It is marked USE CLOCK and
                asks for the routing rule that the Clock Tree topic found in the DEF: wider spacing on met1.
              </p>
              <p>
                It runs on met3 and met4: this flow tells the router to keep clock nets on met3 and above. TAPER
                marks the ends where the wire comes down and goes back to the ordinary rule so that it can reach a
                pin.
              </p>
            </>
          ),
        },
      },
    },
  ];
}

function ReadingNotes() {
  return (
    <section className="mt-12">
      <SectionHeading>Three zeros</SectionHeading>
      <p className={PROSE}>
        Whether routing succeeded is written in three places. The global routing log ends its congestion table with
        zero overflow. The detailed routing log ends its rounds with zero violations. And the violations report
        named in the detailed routing command is empty. They are checked in that order, because each depends on
        the one before: a block with overflow left will rarely route clean, and a run that stops with violations
        has not produced a layout that can go on.
      </p>
    </section>
  );
}

export function RoutingFilesPage({ completedChapters, onChapterCompleted }: RoutingPageProps) {
  const { data, error } = useRoutingDesign();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={ROUTING_TOPIC}
      page={FILES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Routing leaves two logs, one for each pass, and a file that carries the plan from the first pass to the
          second. Its result is in the DEF, where every net now has wires. This page reads all four for gcd.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="The routing of gcd, as the flow recorded it"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the global routing log, the guide file, the detailed routing log and the routed DEF that this course's run of the flow wrote for gcd. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <ReadingNotes />

          <DependsOnThis
            intro="The routed layout is what every signoff check works on. From here on, a change to one wire is a change to the thing being signed off."
            items={[
              {
                consumer: 'Parasitic extraction',
                reads: 'Every piece of wire and every via: its layer, length and width, and what runs beside it.',
                rerun: 'A rerouted net has a new resistance and capacitance, and so do its neighbours. Extraction is repeated after any routing change.',
              },
              {
                consumer: 'Timing signoff',
                reads: 'The extracted parasitics of the real wires, in place of the estimates used so far.',
                rerun: 'Slack follows the wires. Timing closed on corridors has to be confirmed on metal, and repaired again if it moved.',
              },
              {
                consumer: 'Signal integrity',
                reads: 'Which wires run side by side, on which layer, and for how long.',
                rerun: 'Coupling between two nets exists only once both are routed. A reroute can remove one problem and create another.',
              },
              {
                consumer: 'Power grid and reliability analysis',
                reads: 'The widths of the wires and the number of vias that carry each current.',
                rerun: 'Current density limits are checked on the final shapes. A narrower wire or a single via where two were planned changes the answer.',
              },
              {
                consumer: 'Physical verification',
                reads: 'All shapes of the finished layout, checked against the complete rules of the process, and compared with the netlist.',
                rerun: 'Every change to the layout, however small, is checked again. A router that reports zero violations has checked only the rules it knows.',
              },
              {
                consumer: 'Late changes',
                reads: 'The existing routes, so that a small change to the netlist disturbs as few of them as possible.',
                rerun: 'Only the nets touched are ripped up and routed again. Everything above this list is then repeated for them.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you watched or read in this topic."
            terms={[
              { term: 'Global routing', said: '"global route", "GR"', meaning: 'The first pass. It gives every net a corridor of tiles and layers and reports whether there is room.' },
              { term: 'Detailed routing', said: '"detail route", "DR"', meaning: 'The second pass. It draws the exact wires and vias inside the corridors, obeying the rules of the process.' },
              { term: 'GCell', said: '"gee-cell", "global cell", "routing tile"', meaning: 'One tile of the grid that global routing lays over the die.' },
              { term: 'Guide', said: '"route guide"', meaning: 'A box on one layer in which a net may be routed. The guides of a net are its corridor.' },
              { term: 'Track', meaning: 'One of the evenly spaced lines on a layer along which wires are drawn.' },
              { term: 'Pitch', said: '"track pitch", "metal pitch"', meaning: 'The distance from one track to the next. It sets how many wires fit side by side on a layer.' },
              { term: 'Preferred direction', meaning: 'The direction in which the wires of a layer run. It alternates from each layer to the next.' },
              { term: 'Via', said: '"cut", "via stack"', meaning: 'A plug of metal that joins two neighbouring layers. Going up several layers takes a stack of them.' },
              { term: 'Congestion', said: '"congested", "hot spot"', meaning: 'An area where nets want about as many tracks as exist, or more.' },
              { term: 'Overflow', meaning: 'Tracks asked for beyond what a tile crossing has. The number that says global routing did not succeed.' },
              { term: 'Detour', meaning: 'A route longer than the direct one, taken to avoid a full area.' },
              { term: 'Rip-up and reroute', meaning: 'Removing the wires of nets that cause violations and routing them again. The loop inside a detailed router.' },
              { term: 'Short and open', meaning: 'A short is two different nets touching. An open is one net left in pieces. Both mean the layout is not the circuit.' },
              { term: 'Routing clean', said: '"DRC clean", "it routed"', meaning: 'Detailed routing finished with zero violations by its own count.' },
              { term: 'Pin access', meaning: 'Whether, and where, a via can land on each pin of a cell. Checked before any wire is drawn.' },
              { term: 'Antenna diode and jumper', said: '"diode insertion", "layer hopping"', meaning: 'Two repairs for the antenna effect: a small cell that drains the charge, or a hop to a higher layer that breaks a long wire.' },
            ]}
          />

          <RunItYourself
            summary="Route gcd with the flow, then read the same lines in its files."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes. Running gcd from the start to the end of routing took under a minute here."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the flow for gcd on SKY130 as far as routing.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk route',
              },
              {
                label: 'The congestion table of the global router.',
                code: 'grep -A12 "Final congestion report" logs/sky130hd/gcd/base/5_1_grt.log',
              },
              {
                label: 'The corridor of one net in the guide file.',
                code: 'grep -A10 "^_020_$" results/sky130hd/gcd/base/route.guide',
              },
              {
                label: 'The violations left after each round of detailed routing, and the report of what remains.',
                code: 'grep -E "Start .* iteration|Number of violations" logs/sky130hd/gcd/base/5_2_route.log\nwc -l reports/sky130hd/gcd/base/5_route_drc.rpt',
              },
              {
                label: 'Write the routed DEF and read the wires of that net.',
                code: 'printf "read_db results/sky130hd/gcd/base/5_2_route.odb\\nwrite_def gcd_route.def\\n" > route.tcl\n../tools/install/OpenROAD/bin/openroad -no_init -exit route.tcl\ngrep -A16 -- "- _020_ " gcd_route.def',
              },
            ]}
            outro="You should see zero overflow, then 92, 27, 33 and 0 violations, an empty report, and eight pieces of wire followed by eight vias for net _020_. The flow keeps its layout in a database file and writes no DEF at this step, which is why the last step asks for one."
          />
        </>
      ) : (
        <LoadingNote error={error} what="routing files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(ROUTING_TOPIC.id, FILES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'asterisk',
            prompt: 'A routed net in a DEF contains the line: NEW met2 ( 61410 74630 ) ( * 78030 ). What does it describe?',
            options: [
              { id: 'a', label: 'A via from met2 to the layer above.' },
              { id: 'b', label: 'A vertical piece of met2 at x 61410, from y 74630 to y 78030.' },
              { id: 'c', label: 'A horizontal piece of met2, 78030 nm long.' },
            ],
            correctId: 'b',
            explanation:
              'The asterisk repeats the x of the first point, so only y changes: the piece is vertical and 3,400 nm long. A via line has one point and a via name.',
          },
          {
            id: 'order',
            prompt: 'A run finished overnight. Which line do you look for first to know whether the block routed?',
            options: [
              { id: 'a', label: 'The total wire length.' },
              { id: 'b', label: 'The overflow in the global routing congestion table, then the last violation count of detailed routing.' },
              { id: 'c', label: 'The number of vias.' },
            ],
            correctId: 'b',
            explanation:
              'Length and via counts describe a routing. Overflow and the violation count say whether there is one. With overflow left, the detailed result is rarely clean.',
          },
        ]}
      />
    </TopicShell>
  );
}
