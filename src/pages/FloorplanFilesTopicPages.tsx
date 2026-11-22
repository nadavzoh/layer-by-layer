import { useMemo } from 'react';
import type { FloorplanDesignData, RtlExcerpt } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import {
  DEF_PAGE,
  FLOORPLAN_TOPIC,
  count,
  um,
  useFloorplanDesign,
  type FloorplanPageProps,
} from '../components/floorplan/shared';

/* -------------------------------------------------------------------------- */
/* 03  The files: the floorplan as a DEF                                       */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${ex.lineCount.toLocaleString('en-US')} lines`;
}

function fileName(ex: RtlExcerpt): string {
  return ex.path.split('/').pop() ?? ex.name;
}

function buildFiles(data: FloorplanDesignData): AnatomyFile[] {
  const f = data.files;
  const gcd = data.designs.find((d) => d.id === 'gcd') ?? data.designs[0];
  const small = data.designs.find((d) => d.id === 'micro_pipe') ?? data.designs[0];
  const site = data.site;
  const coreW = gcd.core[2] - gcd.core[0];
  const coreH = gcd.core[3] - gcd.core[1];
  const firstStep = gcd.steps[0];
  const rails = data.recipe.find((r) => r.followPins) ?? data.recipe[0];
  const met4 = data.recipe.find((r) => r.layer === 'met4') ?? data.recipe[0];
  const met5 = data.recipe.find((r) => r.layer === 'met5') ?? data.recipe[0];
  return [
    {
      id: 'def',
      label: 'The floorplan',
      fileName: fileName(f.def),
      meta: `${lines(f.def)}. gcd at the end of the floorplan step, as a DEF file.`,
      segments: f.def.segments,
      notes: {
        'def-header': {
          title: 'How to read every number that follows',
          body: (
            <>
              <p>
                DEF stands for Design Exchange Format. It describes one design: where things are, and what is
                connected to what. The header fixes three conventions for the rest of the file.
              </p>
              <p>
                The divider character separates levels of hierarchy in a name. The bus characters mark a bit of a
                bus. The units line says that 1000 units make one micrometre, so every coordinate in this file is a
                whole number of nanometres.
              </p>
            </>
          ),
          readBy: 'Every tool that takes a DEF. A reader that skips the units line gets every size wrong by a constant factor.',
        },
        'def-die': {
          title: 'The die, as two corners',
          body: (
            <p>
              The lower left and upper right corners of the block: {gcd.die[2]} um on each side. A die that is not
              a rectangle is written as a longer list of corners.
            </p>
          ),
        },
        'def-rows': {
          title: 'One line per row',
          body: (
            <>
              <p>
                Read left to right: the row's name, the site it is made of, the position of its first site, its
                orientation, then {gcd.sitesPerRow} sites across by 1 up, each {site.widthUm * 1000} units after the
                last.
              </p>
              <p>
                The orientation alternates. N is upright. FS is flipped top to bottom, which is what puts the rails
                of neighbouring rows back to back. There are {gcd.rowCount} such lines.
              </p>
            </>
          ),
          readBy: 'Placement. A cell may only sit on a site of a row, in the orientation of that row.',
        },
        'def-tracks': {
          title: 'Where wires may run',
          body: (
            <p>
              Tracks are the lines along which the router centres its wires. This line gives 235 of them for met1,
              at x = 170 and then every 340 units, which is the 0.34 um pitch of that layer. Each layer gets two
              lines, one for each direction. Pin positions are chosen to fall on tracks so that a wire can reach
              them.
            </p>
          ),
          readBy: 'Routing, and before it the step that places pins.',
        },
        'def-taps': {
          title: 'Components that are already in place',
          body: (
            <>
              <p>
                The components section lists every cell instance: {count(gcd.tapCount + gcd.unplacedCells + 2)} of
                them. The first {gcd.tapCount} are the tap cells. Each line gives the instance name, the library
                cell, and a status with a position and an orientation.
              </p>
              <p>
                FIXED means that no tool may move it. SOURCE DIST marks a cell that is not in the netlist and was
                added for a physical reason. The position is that of the lower left corner.
              </p>
            </>
          ),
        },
        'def-cells': {
          title: 'Components with no position yet',
          body: (
            <>
              <p>
                The logic cells from the netlist follow, {count(gcd.unplacedCells)} of them, each with a name and a
                library cell and nothing else. They exist and have no place. After placement, each of these lines
                ends in PLACED with a position, in the same way as the tap cells above.
              </p>
              <p>
                The slash is the divider from the header: _128_ is a cell inside _119_, the subtractor that this
                flow keeps as a separate module.
              </p>
            </>
          ),
          readBy: 'Placement, which fills in the positions.',
        },
        'def-power-pin': {
          title: 'A power pin with real shapes',
          body: (
            <p>
              The pins section has {gcd.pins.length + 2} entries: {gcd.pins.length} signals, and the two supplies.
              VDD is marked SPECIAL and already has geometry: two rectangles on met5, given relative to a fixed
              point. They are the two VDD straps of the top layer. This is how the level above learns where to
              connect power to this block.
            </p>
          ),
        },
        'def-pin': {
          title: 'A signal pin with none',
          body: (
            <p>
              The clock pin has a net, a direction, and a use, and no layer or position. In this flow, pins are
              placed during the placement step. The tab named Pins, placed shows this same entry afterwards.
            </p>
          ),
        },
        'def-straps': {
          title: 'The power grid is two special nets',
          body: (
            <>
              <p>
                Power and ground are kept apart from ordinary nets, in a section of their own, because they are
                drawn by a recipe and not by the signal router. The first line says what VDD connects to: the pin
                VDD of the block, and the pins named VPB and VPWR of every instance. The star stands for every
                instance.
              </p>
              <p>
                Each shape is a layer, a width, and two end points of its centre line. The first is a met5 strap{' '}
                {met5.widthUm} um wide that runs the full width of the core.
              </p>
            </>
          ),
          readBy: 'Routing, which must keep signals off these shapes, and the power analysis at signoff.',
        },
        'def-rail': {
          title: 'A rail',
          body: (
            <p>
              The same form, on met1 and {rails.widthUm * 1000} units wide. The shape type FOLLOWPIN says that this
              strip follows the power pins of a row of cells. All other shapes of the grid are of type STRIPE.
            </p>
          ),
        },
        'def-via': {
          title: 'A connection between layers',
          body: (
            <p>
              A single point and the name of a via. The via is defined once, near the top of the file, as a square
              of metal on met4, a cut through the insulator, and a square on met5. Placing it here joins a VDD
              strap on met4 to the VDD strap on met5 that crosses it.
            </p>
          ),
        },
        'def-nets': {
          title: 'Signal nets, as lists of pins',
          body: (
            <>
              <p>
                Each of the {count(gcd.netCount)} nets is a name and the pins it joins, written as instance and pin.
                There are no wires yet. Routing adds them to these same entries.
              </p>
              <p>
                The flip-flop in this line has brackets in its name. DEF reserves brackets for bits of a bus, so
                each one is written with a backslash before it. The Verilog netlist writes the same name with one
                backslash at the start and a space at the end.
              </p>
            </>
          ),
          readBy: 'Placement, which pulls connected cells together, and routing.',
        },
      },
    },
    {
      id: 'config',
      label: 'The request',
      fileName: fileName(f.config),
      meta: `${lines(f.config)}. Everything this course's flow was told about gcd.`,
      segments: f.config.segments,
      notes: {
        'cfg-name': {
          title: 'Which design, on which process',
          body: (
            <p>
              The name of the top module, and the platform: the process and the cell library together. Everything
              else about the technology comes from the platform's own files.
            </p>
          ),
        },
        'cfg-inputs': {
          title: 'The two inputs',
          body: <p>The RTL, and the constraints file that states the clock period. Both were read in the earlier topics.</p>,
        },
        'cfg-adders': {
          title: 'A synthesis setting',
          body: (
            <p>
              Not about the floorplan. It switches off the flow's use of the library's adder cells for this
              design. The comment above it is the designers' reason.
            </p>
          ),
        },
        'cfg-util': {
          title: 'The whole floorplan, in one number',
          body: (
            <>
              <p>
                Make the core large enough that the cells from synthesis fill 38 percent of it. No size, no shape,
                and no pin positions are given, so the flow uses its defaults: a square, and pins wherever they fit
                best.
              </p>
              <p>
                This is the usual way to floorplan a block whose size is still open. Changing this one number
                changes the die, the rows, the tap cells, and the power grid.
              </p>
            </>
          ),
          readBy: 'The floorplan step, which turns it into the command in the log.',
        },
        'cfg-rest': {
          title: 'Settings for later steps',
          body: (
            <p>
              How hard to work on timing, whether adders may be swapped for faster ones, and whether to keep the
              module hierarchy. One file holds the settings of every step, so a script that reads it has to know
              which step each setting belongs to.
            </p>
          ),
        },
      },
    },
    {
      id: 'configExplicit',
      label: 'A fixed size',
      fileName: fileName(f.configExplicit),
      meta: `${lines(f.configExplicit)}. The same kind of file for micro_pipe, which asks for a size directly.`,
      segments: f.configExplicit.segments,
      notes: {
        'cfx-name': {
          title: 'Which design, on which process',
          body: <p>As for gcd: a top module and a platform.</p>,
        },
        'cfx-inputs': {
          title: 'The two inputs',
          body: <p>The RTL and the constraints file of this design.</p>,
        },
        'cfx-area': {
          title: 'Two boxes in place of a percentage',
          body: (
            <>
              <p>
                The die and the core, each as two corners in micrometres. This is how a block is floorplanned once
                its size has been agreed with the level above: the outline is a given, and utilization is whatever
                results. Here it came to {(small.effectiveUtilization * 100).toFixed(0)} percent.
              </p>
              <p>
                The core in the finished floorplan runs from {small.core[0]}, {small.core[1]} to {small.core[2]},{' '}
                {small.core[3]}, not from 8, 8 to 57, 57. It was shrunk to fit a whole number of sites and rows.
              </p>
            </>
          ),
          readBy: 'The floorplan step.',
        },
        'cfx-density': {
          title: 'A placement setting',
          body: (
            <p>
              How tightly placement may pack the cells where it puts them. It does not change the floorplan. It is
              the subject of the next topic.
            </p>
          ),
        },
      },
    },
    {
      id: 'log',
      label: 'The log',
      fileName: fileName(f.log),
      meta: `${lines(f.log)}. What the tool printed while it built gcd's floorplan.`,
      segments: f.log.segments,
      notes: {
        'log-command': {
          title: 'The request, as a command',
          body: (
            <p>
              The 38 from the settings file arrives here, joined by the defaults: an aspect ratio of 1, which is a
              square, and one micrometre of space between the core and the edge of the die. The site named is the
              placement site of this library.
            </p>
          ),
        },
        'log-snap': {
          title: 'The core moved onto the grid',
          body: (
            <p>
              One micrometre in from the corner is not a legal place for a row to start. The tool moved the corner
              of the core to {gcd.core[0]} and {gcd.core[1]}: three site widths of {site.widthUm} um across, and one
              row height of {site.heightUm} um up. It is a warning, and an expected one. A log with no warnings is
              rare, and knowing which ones are routine is part of reading logs.
            </p>
          ),
        },
        'log-rows': {
          title: 'The rows',
          body: (
            <p>
              {gcd.rowCount} rows of {gcd.sitesPerRow} sites: the ROW lines of the DEF, counted. The message number,
              IFP-0001, identifies this exact message. Scripts that read logs match on these numbers, not on the
              wording.
            </p>
          ),
        },
        'log-boxes': {
          title: 'The result, as two boxes',
          body: (
            <p>
              The die and the core in micrometres. The core is {um(coreW, 2)} by {um(coreH, 2)} um: {gcd.sitesPerRow}{' '}
              sites of {site.widthUm} and {gcd.rowCount} rows of {site.heightUm}.
            </p>
          ),
        },
        'log-area': {
          title: 'Asked for 38 percent, got 39.3',
          body: (
            <>
              <p>
                The die was sized so that {um(gcd.instanceAreaUm2, 0)} um2 of cells would fill 38 percent of the
                core. Moving the core onto the grid then made it a little smaller, so the same cells fill{' '}
                {(gcd.effectiveUtilization * 100).toFixed(1)} percent of what is left.
              </p>
              <p>
                The instance area is the chip area from the synthesis report, to the last digit. This is the hand
                over from one step to the next.
              </p>
            </>
          ),
          readBy: 'Dashboards. These four lines are the ones most often collected from a floorplan log.',
        },
        'log-end': {
          title: 'The same figure, at the end of the log',
          body: (
            <p>
              The last report of the step: {um(firstStep.areaUm2, 0)} um2 and {firstStep.utilizationPct.toFixed(0)}{' '}
              percent. Between the lines above and this one, the step swapped the subtractor for a faster circuit
              and enlarged cells on slow paths. Two utilization figures from one log file can both be right. They
              describe different moments.
            </p>
          ),
        },
      },
    },
    {
      id: 'pdn',
      label: 'The grid recipe',
      fileName: fileName(f.pdn),
      meta: `${lines(f.pdn)}. The power grid of every SKY130 design in this flow, as a script.`,
      segments: f.pdn.segments,
      notes: {
        'pdn-domain': {
          title: 'One supply',
          body: (
            <p>
              A voltage domain is a region fed by one pair of supplies. This flow has one, named CORE, with VDD for
              power and VSS for ground. A chip with several supplies has several of these lines.
            </p>
          ),
        },
        'pdn-grid': {
          title: 'A grid, with its pins on the top layer',
          body: (
            <p>
              Names the grid and says that its met5 shapes are also the power pins of the block. That is the VDD
              pin seen in the DEF.
            </p>
          ),
        },
        'pdn-rails': {
          title: 'The rails',
          body: (
            <p>
              Strips of met1, {rails.widthUm} um wide, that follow the power pins of the cells. The pitch of{' '}
              {rails.pitchUm} um is two row heights: each net returns every second row boundary.
            </p>
          ),
        },
        'pdn-straps': {
          title: 'The straps',
          body: (
            <p>
              The two upper layers, each with a width, a pitch, and an offset from the edge of the core. The pitch
              on met4 is {met4.pitchUm} um, which is 59 site widths. On met5 it is {met5.pitchUm} um, which is 10
              row heights. The straps of a net therefore sit at the same place relative to the rows and sites all
              the way across the block.
            </p>
          ),
        },
        'pdn-connect': {
          title: 'Which layers are joined',
          body: (
            <p>
              Two rules: join met1 to met4, and met4 to met5, wherever shapes of the same net overlap. Each rule
              became the via stacks of one kind on the previous page.
            </p>
          ),
        },
        'pdn-macro': {
          title: 'Rules for blocks these designs do not have',
          body: (
            <p>
              The rest of the file describes how to connect macros, such as memories, to the grid. With no macro
              in the design, the tool prints a warning that it found nothing for those rules to apply to, and
              carries on.
            </p>
          ),
        },
      },
    },
    {
      id: 'placedPins',
      label: 'Pins, placed',
      fileName: fileName(f.placedPins),
      meta: `${lines(f.placedPins)}. The same design one step later, where the pins have positions.`,
      segments: f.placedPins.segments,
      notes: {
        'pin-clk': {
          title: 'The clock pin, now with a shape',
          body: (
            <p>
              The entry that was one line in the floorplan DEF has gained a layer, a rectangle, and a position. The
              rectangle is 0.8 by 0.3 um of met3, centred 0.4 um from the left edge of the die. It lies on the left
              side, where the horizontal met3 wires can reach it.
            </p>
          ),
          readBy: 'Routing, which ends the clock net on this shape, and the level above, which starts its own wire there.',
        },
        'pin-bit': {
          title: 'One bit of a bus',
          body: (
            <p>
              A met2 pin on the bottom edge. The brackets in this name are not escaped, because req_msg is a real
              bus and this is its bit 0. Compare the flip-flop name in the nets of the floorplan DEF, where the
              brackets are part of a name and carry a backslash.
            </p>
          ),
        },
      },
    },
  ];
}

const HANDLING: { term: string; text: string }[] = [
  {
    term: 'Coordinates are integers in the file\'s own unit',
    text: 'The units line says how many make a micrometre: 1000 here, and other values in other files. Read it before any coordinate, and keep positions as integers. Comparing rounded micrometre values is a common source of shapes that almost line up.',
  },
  {
    term: 'A DEF is a snapshot of one step',
    text: 'Every step can write one, with the same sections and more of them filled in. In this one the cells have no positions and the nets no wires. A script has to know which step it is looking at before it draws conclusions from what is missing.',
  },
  {
    term: 'Names follow DEF rules, not Verilog rules',
    text: 'The same instance is written differently in the netlist and in the DEF: other escape characters, and a divider for hierarchy that the header can change. Matching the two files means converting names, not comparing text.',
  },
  {
    term: 'The file is not complete on its own',
    text: 'A DEF names library cells and gives their positions. Their outlines and pin shapes are in the LEF files of the library. Drawing a floorplan, or measuring how full it is, needs both.',
  },
];

function DefFindings() {
  return (
    <section className="mt-12">
      <SectionHeading>Handling a DEF in software</SectionHeading>
      <p className={PROSE}>
        The flow keeps the design in a binary database between steps. DEF is the text form of the same content,
        and the form in which a floorplan is passed between tools and teams. Four properties matter to anything
        that reads one.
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

export function FloorplanDefPage({ completedChapters, onChapterCompleted }: FloorplanPageProps) {
  const { data, error } = useFloorplanDesign();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  return (
    <TopicShell
      topic={FLOORPLAN_TOPIC}
      page={DEF_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A floorplan goes in as a few settings and comes out as a DEF file: the die, the rows, the tap cells, the
          power grid, and every cell and net still waiting for a place. DEF is the file in which a layout travels
          through implementation, and each later step adds to it. This page reads the floorplan of gcd from the
          request to the result.
        </p>
      }
    >
      {data && files ? (
        <>
          <LabFrame
            title="A floorplan, from request to result"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the settings files of gcd and micro_pipe, of the floorplan log and floorplan DEF of gcd, of its DEF after placement, and of the power grid script that ships with the flow for SKY130. The log and DEF files are from this course's run of the flow. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <DefFindings />

          <DependsOnThis
            intro="The floorplan is the frame that the rest of implementation works inside. A change to it restarts placement, the clock tree, and routing, which is why it is settled early and changed with reluctance."
            items={[
              {
                consumer: 'Placement',
                reads: 'The rows and sites, as the only legal positions, and the tap cells and any macros, as obstacles.',
                rerun: 'Any change to the core or the rows makes every existing position invalid. Placement starts again.',
              },
              {
                consumer: 'Clock tree and timing repair',
                reads: 'The empty space. Every buffer they add has to fit on a free site near where it is needed.',
                rerun: 'A fuller floorplan leaves them less room. Timing that closed at one utilization may not close at a higher one.',
              },
              {
                consumer: 'Routing',
                reads: 'The tracks, the pin positions, and the power grid, which it must route around on every layer the grid uses.',
                rerun: 'A denser grid or a smaller die leaves fewer tracks. Congestion is often cured at the floorplan, not in the router.',
              },
              {
                consumer: 'The level above',
                reads: 'The outline of the block, the positions of its pins, and the shapes of its power pins.',
                rerun: 'A moved pin or a changed outline affects the neighbours and the wiring between blocks. Such changes are agreed between teams, not made alone.',
              },
              {
                consumer: 'Power signoff',
                reads: 'Every rail, strap, and via of the grid, to compute the voltage that reaches each cell.',
                rerun: 'A failure here that buffering cannot fix leads back to the grid recipe, and so back to the floorplan.',
              },
              {
                consumer: 'Physical verification',
                reads: 'The tap cells and the die boundary, against the rules of the process.',
                rerun: 'Changing the tap spacing or the outline means these checks run again on the whole block.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you built or read in this topic. The last few belong to floorplans larger than the ones here."
            terms={[
              { term: 'Floorplan', said: '"the FP", "floorplanning"', meaning: 'The outline of a block and everything fixed before placement: core, rows, pins, macros, and the power grid. Also the step that produces it.' },
              { term: 'Die and core', said: '"die area", "core area", "the boundary"', meaning: 'The die is the whole area of the block. The core is the part of it where standard cells may be placed.' },
              { term: 'Utilization', said: '"util", "density"', meaning: 'Cell area divided by the area available for cells. Always the utilization at some step: it rises through the flow as cells grow and buffers are added.' },
              { term: 'Aspect ratio', meaning: 'Height divided by width. Square by default, and seldom square on a real chip, where a block takes the shape its neighbours leave it.' },
              { term: 'Row and site', said: '"placement rows", "the site grid"', meaning: 'A site is the smallest slot a cell can occupy. A row is a line of sites, one cell high. Cells are legal only on this grid.' },
              { term: 'Orientation', said: '"N", "FS", "flipped", "mirrored"', meaning: 'Which way up a cell or row sits. N is upright, and FS is flipped top to bottom. Rows alternate between the two.' },
              { term: 'Tap cell', said: '"well tap", "tap"', meaning: 'A cell with no logic that ties the wells to power and ground, placed at regular intervals before anything else.' },
              { term: 'Pin', said: '"port", "terminal", "pin assignment"', meaning: 'The piece of metal on the edge of a block where one of its signals crosses to the outside. Pin assignment is the choice of where each one goes.' },
              { term: 'Power grid', said: '"PDN", "PG", "the mesh"', meaning: 'All the metal that carries power and ground. PDN stands for power delivery network, and PG for power and ground.' },
              { term: 'Rail, strap, and stripe', said: '"followpins", "straps"', meaning: 'A rail is the thin strip along a row that the cells connect to. Straps or stripes are the wide lines on upper layers that feed the rails.' },
              { term: 'VDD and VSS', said: '"power and ground", "the supplies"', meaning: 'The usual names of the two supply nets. Cell libraries often use other names for the same pins: in SKY130 they are VPWR and VGND.' },
              { term: 'Special net', said: '"PG nets"', meaning: 'The term in DEF for a net that is drawn by a recipe and kept apart from the signal nets. In practice, power and ground.' },
              { term: 'DEF', said: 'said as one word', meaning: 'Design Exchange Format: a text file of one design, with its outline, rows, components, pins, and nets. Its partner, LEF, describes the library.' },
              { term: 'Database unit', said: '"DBU"', meaning: 'The integer unit of a layout file. How many make a micrometre is stated in the file itself.' },
              { term: 'Macro', said: '"hard macro", "hard block"', meaning: 'A large block that arrives already laid out, such as a memory, and is placed as one piece. None of the three designs here has one.' },
              { term: 'Blockage', said: '"keepout", "halo"', meaning: 'An area where the tools are told not to place cells or not to route. A halo is a blockage drawn around a macro.' },
            ]}
          />

          <RunItYourself
            summary="Floorplan gcd with the flow, write it out as a DEF, then ask for a fuller core and compare."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes. The floorplan of gcd takes about twenty seconds, synthesis included."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the flow for gcd on SKY130 as far as the floorplan.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk floorplan',
              },
              {
                label: 'Collect the size, the utilization, and the tap cell count from the logs.',
                code: 'grep -h -E "IFP-01|TAP-0005|^Design area" logs/sky130hd/gcd/base/2_*.log',
              },
              {
                label: 'The flow keeps the result in a binary database. Write it out as a DEF.',
                code: 'echo "read_db results/sky130hd/gcd/base/2_floorplan.odb; write_def gcd_floorplan.def" > dump.tcl\n../tools/install/OpenROAD/bin/openroad -no_init -exit dump.tcl',
              },
              {
                label: 'Print the size of each section of the DEF, and count the rails.',
                code: 'grep -E "^(DIEAREA|COMPONENTS|PINS|SPECIALNETS|NETS)" gcd_floorplan.def\ngrep -c FOLLOWPIN gcd_floorplan.def',
              },
              {
                label: 'Ask for a core that starts 60 percent full, and collect the same numbers again.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk CORE_UTILIZATION=60 clean_floorplan floorplan\ngrep -h -E "IFP-01|TAP-0005|^Design area" logs/sky130hd/gcd/base/2_*.log',
              },
            ]}
            outro="The first run reports a die of 80.025 um, an effective utilization of 0.393, 75 tap cells, and 49 percent utilization once they are in. The DEF lists 341 components, 56 pins, 2 special nets, and 302 nets, and has 29 rails. At 60 percent the die shrinks to 64.095 um with 48 tap cells, and utilization is already at 77 percent before placement has begun."
          />
        </>
      ) : (
        <LoadingNote error={error} what="floorplan files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(FLOORPLAN_TOPIC.id, DEF_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'units',
            prompt: 'A DEF file says "UNITS DISTANCE MICRONS 1000" and has a row that starts at "1380 2720". Where does that row start?',
            options: [
              { id: 'a', label: 'At 1380 um across and 2720 um up.' },
              { id: 'b', label: 'At 1.38 um across and 2.72 um up. A thousand units make one micrometre.' },
              { id: 'c', label: 'It cannot be known without the library file.' },
            ],
            correctId: 'b',
            explanation:
              'Every coordinate in a DEF is an integer in the unit that the header declares. Here that unit is a nanometre. The header is the first thing to read.',
          },
          {
            id: 'unplaced',
            prompt: 'In a floorplan DEF, a line in the components section gives an instance name and a library cell, and no position. What does that mean?',
            options: [
              { id: 'a', label: 'The cell is part of the design and has not been placed yet.' },
              { id: 'b', label: 'The cell was removed during floorplanning.' },
              { id: 'c', label: 'The file is damaged. Every component must have a position.' },
            ],
            correctId: 'a',
            explanation:
              'A DEF is a snapshot. At the floorplan, only the cells the floorplan itself added, such as tap cells, have positions. Placement fills in the rest.',
          },
        ]}
      />
    </TopicShell>
  );
}
