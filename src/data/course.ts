/**
 * The course in one place: parts group topics, topics hold short pages.
 * A page answers one question with one lab. Topics without pages are planned
 * and stay visible so the full arc is always in view.
 *
 * Reader: an engineer from outside chip design who works near chip teams.
 * Assumed: basic electricity and Boolean logic, nothing else.
 *
 * Every topic carries three fixed elements:
 *   1. The files: the real file the stage produces, explained field by field.
 *   2. What depends on this: what must rerun downstream when the stage changes.
 *   3. Words you will hear: the working vocabulary, tied to something the reader just manipulated.
 */

export interface CoursePage {
  slug: string;
  path: string;
  /** Short label used on the page rail and in menus */
  label: string;
  /** Page heading */
  title: string;
  summary: string;
  minutes: number;
}

export interface CourseTopic {
  id: string;
  /** Two-digit position in the whole course, assigned from the order below */
  number: string;
  partId: string;
  partTitle: string;
  title: string;
  /** Short name for menus when the full title is long */
  shortTitle: string;
  question: string;
  status: 'ready' | 'planned';
  pages: CoursePage[];
  /** What a planned topic will cover, shown until its pages exist */
  plannedPages?: string[];
  /** Existing material that already touches this topic */
  related?: { label: string; path: string }[];
}

export interface CoursePart {
  id: string;
  title: string;
  summary: string;
  topics: CourseTopic[];
}

type PageSeed = [slug: string, label: string, title: string, summary: string, minutes: number];

interface TopicSeed {
  id: string;
  title: string;
  shortTitle?: string;
  question: string;
  pages?: PageSeed[];
  plannedPages?: string[];
  related?: { label: string; path: string }[];
}

interface PartSeed {
  id: string;
  title: string;
  summary: string;
  topics: TopicSeed[];
}

const PART_SEEDS: PartSeed[] = [
  {
    id: 'orientation',
    title: 'Orientation',
    summary: 'The whole flow, and who runs it, before the details.',
    topics: [
      {
        id: 'flow',
        title: 'The Design Flow',
        question: 'Which steps turn a hardware description into a mask set, and what does each one hand to the next?',
        pages: [
          [
            'overview',
            'Flow at a Glance',
            'The Flow at a Glance',
            'Nine flow stages from RTL to tapeout, each with its inputs, outputs, tools, and a real SKY130 file excerpt.',
            5,
          ],
          [
            'teams',
            'Who Does What',
            'Who does what, and what each team hands to the next',
            'The same flow by the teams that run it: what each one receives, what it produces and where its work goes.',
            6,
          ],
        ],
      },
    ],
  },
  {
    id: 'devices',
    title: 'Devices',
    summary: 'The switch everything else is built from.',
    topics: [
      {
        id: 'transistors',
        title: 'Transistors',
        question: 'How does a sliver of silicon become a switch that electricity can flip?',
        pages: [
          [
            'switch',
            'The Switch',
            'A chip is a city of switches',
            'Why every digital chip reduces to one component: a switch that another switch can flip.',
            4,
          ],
          [
            'build',
            'Build One',
            'Build a transistor, layer by layer',
            'Stack doped silicon, a 4 nm glass oxide, and a polysilicon gate into an NMOS transistor.',
            5,
          ],
          [
            'operate',
            'Switch It On',
            'Threshold, channel, current',
            'Drive the gate and drain of a real SKY130 transistor and watch the channel form, conduct, and saturate.',
            7,
          ],
          [
            'cmos-pair',
            'The CMOS Pair',
            'Two transistors, zero idle current',
            'Pair an NMOS with a PMOS to get the inverter, the seed of every logic gate on the chip.',
            6,
          ],
        ],
      },
      {
        id: 'gates',
        title: 'Logic Gates & Standard Cells',
        shortTitle: 'Gates & Cells',
        question: 'How do a handful of transistors compute NAND, NOR, and remember a bit?',
        pages: [
          [
            'pairs',
            'Build a Gate',
            'Gates from transistor pairs',
            'Flip the inputs of a NAND and a NOR built from four SKY130 transistors and read the simulated output edge.',
            5,
          ],
          [
            'flip-flop',
            'Remember a Bit',
            'The flip-flop: remembering a bit',
            'Scrub through a simulated clock waveform and watch two latches hand one bit across the clock edge.',
            5,
          ],
          [
            'capture-window',
            'Setup and Hold',
            'Setup and hold: the deadline inside every flip-flop',
            'Slide a data edge toward the clock edge until the flip-flop misses it, then compare with the library limits.',
            5,
          ],
          [
            'cell',
            'Standard Cell',
            'Inside a standard cell',
            'Peel the drawn layers of real SKY130 cells, then trade area for drive strength.',
            5,
          ],
          [
            'library-files',
            'The Files',
            'The files: how a cell library describes itself to tools',
            'One NAND gate described four ways, in Liberty, LEF, CDL, and a netlist, read field by field.',
            7,
          ],
        ],
      },
    ],
  },
  {
    id: 'design',
    title: 'Design',
    summary: 'From intent to a netlist of foundry cells.',
    topics: [
      {
        id: 'rtl',
        title: 'Specification & RTL',
        shortTitle: 'Spec & RTL',
        question: 'How do engineers describe what millions of gates should do on every clock tick?',
        pages: [
          [
            'registers',
            'Registers & Logic',
            'Registers, logic, and the clock',
            'Clock a real two-stage circuit by hand and watch values wait in registers while logic recomputes between them.',
            5,
          ],
          [
            'processor-core',
            'A Processor Core',
            'A real processor core, block by block',
            'Step a real RISC-V core through a short program, one clock cycle at a time, and see which blocks each instruction uses.',
            7,
          ],
          [
            'reading-verilog',
            'Reading Verilog',
            'Reading Verilog as a software engineer',
            'Read five real source files a few lines at a time, and set aside the habits that make hardware code look like a program.',
            7,
          ],
          [
            'constraints',
            'Constraints',
            'Constraints: saying what fast enough means',
            'Read the timing constraints of two real designs, before and after the flow, and find the one-character slip in one of them.',
            6,
          ],
        ],
      },
      {
        id: 'synthesis',
        title: 'Logic Synthesis',
        question: 'How does a compiler turn Verilog into a netlist of real foundry cells?',
        pages: [
          [
            'stages',
            'From Code to Gates',
            'From code to gates, in five steps',
            'Pause the synthesis of a small design five times and watch 62 lines of Verilog become 35 library cells.',
            6,
          ],
          [
            'mapping',
            'Mapping to Cells',
            'Mapping to library cells',
            'Compare four circuits that compute the same subtraction, and see what speed costs in area.',
            6,
          ],
          [
            'netlist',
            'Reading a Netlist',
            'The files: reading a gate netlist',
            'Read a real netlist and its report, then find what place and route added to it.',
            6,
          ],
        ],
      },
      {
        id: 'equivalence',
        title: 'Logical Equivalence Checking',
        shortTitle: 'Equivalence (LEC)',
        question:
          'Does the synthesized and physically optimized gate netlist compute the exact same Boolean function as the original RTL?',
        pages: [
          [
            'miter',
            'Miter Circuit',
            'How Formal Proof Works: The Miter XOR Circuit',
            'Compare a golden and a revised netlist through a miter, inject a bug, and jump to the counterexample.',
            6,
          ],
          [
            'proof',
            'Yosys Proof',
            'Real Yosys Formal Proof on Our SKY130 Micro-Circuit',
            'Read the real proof log for the clean post-route netlist and for a netlist with one gate changed.',
            4,
          ],
        ],
      },
    ],
  },
  {
    id: 'implementation',
    title: 'Implementation',
    summary: 'Placing the cells and drawing the wires.',
    topics: [
      {
        id: 'floorplan',
        title: 'Floorplan & Power Grid',
        shortTitle: 'Floorplan & Grid',
        question: 'How large is the die, where do the pins sit, and how does power reach every cell?',
        pages: [
          [
            'die-rows-pins',
            'Die, Rows, and Pins',
            'Die, rows, and pins',
            'Build the floorplan of a real block in the order the flow does, and see how full it ends up.',
            6,
          ],
          [
            'power-grid',
            'The Power Grid',
            'The power grid',
            'Add the rails and straps that bring power to every cell, and count what they cost.',
            5,
          ],
          [
            'def',
            'Reading a DEF',
            'The files: the floorplan as a DEF',
            'Read the settings, the log, and the DEF file that together are the floorplan of a block.',
            6,
          ],
        ],
      },
      {
        id: 'placement',
        title: 'Placement & Optimization',
        shortTitle: 'Placement',
        question: 'Where should each cell sit so that wires stay short and timing still closes?',
        pages: [
          [
            'spreading',
            'From a Heap to Rows',
            'From a heap of cells to legal rows',
            'Watch the placement of a real block at four moments, from every cell in the middle to every cell on a site.',
            6,
          ],
          [
            'repair',
            'Resizing and Buffering',
            'Resizing and buffering',
            'See what a larger gate or an added buffer buys, and what the flow changed once the wires had lengths.',
            6,
          ],
          [
            'logs',
            'Reading the Logs',
            'The files: placement logs and metrics',
            'Read the logs of global and detailed placement, the metrics file beside them, and the placed DEF.',
            6,
          ],
        ],
        related: [{ label: 'Silicon Explorer', path: '/explorer' }],
      },
      {
        id: 'clock-tree',
        title: 'Clock Tree',
        question: 'How does one clock edge reach thousands of flip-flops at nearly the same instant?',
        pages: [
          [
            'tree',
            'Why a Tree',
            'Why the clock needs a tree',
            'See the clock of a real block as one net, then as the tree of buffers the flow built for it.',
            6,
          ],
          [
            'skew',
            'Skew and Insertion Delay',
            'Skew and insertion delay',
            'Follow one clock edge through the tree and see when it reaches every flip-flop.',
            6,
          ],
          [
            'reports',
            'Reading the Reports',
            'The files: clock reports and constraints',
            'Read the clock tree log, the skew report, the constraints after the tree, and the clock nets in the DEF.',
            6,
          ],
        ],
      },
      {
        id: 'routing',
        title: 'Routing',
        question: 'How do thousands of wires find their way without touching or breaking a foundry rule?',
        pages: [
          [
            'global',
            'Global Routing',
            'Global routing and congestion',
            'See the die cut into tiles, the corridor one net is given, and how full every tile is on each metal layer.',
            6,
          ],
          [
            'detailed',
            'Detailed Routing',
            'Detailed routing and vias',
            'Follow one net from its corridor to real wires and vias, and watch the violations fall round by round.',
            6,
          ],
          [
            'files',
            'Reading the Routed Layout',
            'The files: the routed layout',
            'Read the two routing logs, the guide file between them, and a routed net in the DEF.',
            6,
          ],
        ],
        related: [{ label: 'Silicon Explorer', path: '/explorer' }],
      },
    ],
  },
  {
    id: 'signoff',
    title: 'Signoff',
    summary: 'Proving this exact layout is fast, quiet, cool, durable, and manufacturable.',
    topics: [
      {
        id: 'extraction',
        title: 'Parasitic Extraction',
        shortTitle: 'Extraction',
        question:
          'What electrical resistance, ground capacitance, and neighbor coupling capacitance do our metal wires introduce?',
        pages: [
          [
            'rc-network',
            'Metal to RC',
            'From Routed Metal Polygons to an RC Graph',
            'Pick a routed net and see its wires beside the resistor-capacitor network OpenRCX extracted from them.',
            5,
          ],
          [
            'wire-delay',
            'Wire Delay',
            'Why Metal Layer and Wire Length Matter: Quadratic RC Delay',
            'Compare near-end and far-end waveforms across SKY130 metal layers and wire lengths.',
            5,
          ],
        ],
      },
      {
        id: 'timing',
        title: 'Timing Verification (Static Timing Analysis)',
        shortTitle: 'Timing (STA)',
        question:
          'Does every signal arrive neither too late (setup) nor too early (hold) for the target clock frequency?',
        pages: [
          [
            'paths',
            'Timing Paths',
            'Anatomy of a Register-to-Register Timing Path',
            'Trace real OpenSTA register-to-register paths cell by cell and see them routed on the die.',
            5,
          ],
          [
            'setup-hold',
            'Setup vs Hold',
            'Setup vs. Hold: Why Fixing One Can Break the Other',
            'Move clock period, skew, drive strength, and buffers and watch setup and hold slack trade off.',
            6,
          ],
          [
            'constraints',
            'SDC & Liberty',
            'Where Do STA Numbers Come From? SDC and Liberty (.lib)',
            'Read the real constraints and the foundry delay table every timing number is interpolated from.',
            4,
          ],
          [
            'slack',
            'Chip-Wide Slack',
            'Reading Chip-Wide Health: WNS, TNS, and Slack Distribution',
            'Summarize every timed endpoint with two headline numbers and a slack histogram.',
            3,
          ],
          [
            'corners',
            'Corners & Modes',
            'Corners and modes: one design, timed many times',
            'Time the same finished layouts with slow, typical and fast cells, and see which corner decides which check.',
            6,
          ],
          [
            'variation',
            'Variation',
            'Variation margins',
            'Add derates to one real path, watch its slack move, and see what the timer gives back for a shared clock path.',
            6,
          ],
          [
            'files',
            'Scene Files',
            'The files: scenes, margins and the report',
            'Read the script that defines the scenes, a library header, and a report with every margin on its own line.',
            6,
          ],
        ],
      },
      {
        id: 'noise',
        title: 'Noise Verification (Signal Integrity)',
        shortTitle: 'Noise & Crosstalk',
        question:
          'Can a fast-switching neighbor wire inject a voltage glitch or shift a victim wire delay enough to break logic?',
        pages: [
          [
            'crosstalk',
            'Crosstalk',
            'Two Ways Crosstalk Breaks a Chip: Glitches and Delta-Delay',
            'Watch an aggressor wire inject a glitch into a quiet victim, or shift its delay, in ngspice waveforms.',
            6,
          ],
          [
            'coupling',
            'Coupling in Real Nets',
            'Real Neighbor Coupling Inside Our SKY130 Designs',
            'Rank real nets by how much of their capacitance couples to neighbors instead of ground.',
            4,
          ],
        ],
      },
      {
        id: 'power',
        title: 'Power & IR-Drop Verification',
        shortTitle: 'Power & IR Drop',
        question:
          'How much power does the chip burn, and does voltage drop across the power grid starve any gates of clean VDD?',
        pages: [
          [
            'ir-drop',
            'IR Drop',
            'Mapping Voltage Sag Across Real Silicon (IR Drop)',
            'Hover a PDNSim heat map to see how far VDD sags at each point of the die.',
            5,
          ],
          [
            'breakdown',
            'Where Power Goes',
            'Where Does Chip Power Go? Dynamic vs. Leakage Power',
            'Read a real OpenSTA power report, then scale voltage, frequency, activity, and temperature.',
            5,
          ],
        ],
      },
      {
        id: 'reliability',
        title: 'Reliability Verification (EM & Aging)',
        shortTitle: 'Reliability',
        question:
          'Will metal wires wear out from electromigration or transistors drift from aging over a 10-year product lifetime?',
        pages: [
          [
            'electromigration',
            'Electromigration',
            'Electromigration: How Current Wears Out Metal Wires',
            "Apply Black's equation to SKY130 metal and keep a wire alive for ten years.",
            5,
          ],
          [
            'aging',
            'Transistor Aging',
            '10-Year Transistor Aging and Timing Guardbands',
            'Watch a real critical path slow down over ten years and see the guardband it needs.',
            5,
          ],
        ],
      },
      {
        id: 'physical-verification',
        title: 'Physical Verification (DRC, LVS & Antenna)',
        shortTitle: 'Physical Verification',
        question:
          'Does the drawn silicon obey every foundry geometry rule (DRC), match the circuit schematic (LVS), and avoid plasma gate damage (antenna)?',
        pages: [
          [
            'drc',
            'DRC',
            'Design Rule Check (DRC): Manufacturable Geometry',
            'Change drawn metal and via geometry and watch violations appear against real SKY130 limits.',
            5,
          ],
          [
            'lvs',
            'LVS',
            'Layout Versus Schematic (LVS): Proving Electrical Identity',
            'Inject layout faults and see how the extracted netlist stops matching the schematic.',
            5,
          ],
          [
            'antenna',
            'Antenna',
            'Antenna Effect and Our Real SKY130 Physical Signoff Results',
            'Fix an antenna ratio violation, then read the real DRC and antenna results for all three specimens.',
            5,
          ],
        ],
      },
      {
        id: 'late-fixes',
        title: 'Late Fixes (Engineering Change Orders)',
        shortTitle: 'Late Fixes (ECO)',
        question: 'How is a violation repaired on a nearly finished design without restarting the whole flow?',
        pages: [
          [
            'change-orders',
            'Change Orders',
            'What an engineering change order is',
            'Follow one late change through a finished layout: two cells swapped, two moved, and what that disturbs.',
            6,
          ],
          [
            'repair',
            'Timing Repair',
            'Repairing a timing violation in place',
            'Try stronger cells in the timer, apply the two that help, and measure the repaired layout in every scene.',
            6,
          ],
          [
            'reruns',
            'Reruns & Files',
            'What has to rerun',
            'Read the change list, the script that applies it and its log, and count what had to be checked again.',
            6,
          ],
        ],
      },
    ],
  },
  {
    id: 'scale',
    title: 'Scale & the Leading Edge',
    summary: 'What changes on very large chips and modern processes. Built from public material only.',
    topics: [
      {
        id: 'hierarchy',
        title: 'Building a Big Chip from Blocks',
        shortTitle: 'Big Chips from Blocks',
        question: 'How do many teams build one chip in parallel, and what do they hand each other?',
        pages: [
          [
            'blocks',
            'Blocks',
            'Why big chips are split into blocks',
            'See one finished block from inside and from outside: its cells, then the outline, pins and timing model that the level above works with.',
            6,
          ],
          [
            'macros',
            'Memories & Macros',
            'Memories and other pre-built blocks',
            'Compare a generated memory with the same memory built from flip-flops, and see what a macro asks of the layout around it.',
            6,
          ],
          [
            'budgets',
            'Budgets',
            'Sharing a clock period across a boundary',
            'Time the paths that cross the pins of a block for several ways of sharing the clock period between the two sides.',
            6,
          ],
          [
            'handoffs',
            'Handoff Files',
            'What teams hand each other',
            'Read the constraints of a block, its abstract, its timing model and the timing file of a memory.',
            6,
          ],
        ],
      },
      {
        id: 'modern-processes',
        title: 'Modern Transistors & Manufacturing Rules',
        shortTitle: 'Modern Processes',
        question: 'What changed when transistors became three-dimensional, and why did the rule books grow so large?',
        pages: [
          [
            'fins',
            'Fins',
            'From planar transistors to fins and beyond',
            'See why the transistor was stood on its edge, and what that did to the widths a cell designer can choose.',
            6,
          ],
          [
            'scaling',
            'Scaling',
            'The same design at 130 nm and at 7 nm',
            'Put one design through the flow on two processes and compare what shrank, what sped up and what got worse.',
            6,
          ],
          [
            'rules',
            'Rules',
            'Why manufacturing rules multiplied',
            'Compare the wires one router drew under two rule books, and meet the rules the older process never needed.',
            6,
          ],
          [
            'tech-file',
            'Technology File',
            'Reading a technology file',
            'Read one wiring layer in the technology file of each process, rule by rule.',
            5,
          ],
        ],
      },
      {
        id: 'low-power',
        title: 'Low-Power Techniques',
        shortTitle: 'Low Power',
        question: 'How do designers cut power without giving up speed where it matters?',
        pages: [
          [
            'clock-gating',
            'Clock Gating',
            'Clock gating',
            'See where a processor core spends its power, and what stopping the clock of idle registers saves.',
            6,
          ],
          [
            'power-domains',
            'Power Domains',
            'Power gating and multiple supplies',
            'Switch a block off, hold its outputs steady, and see what a lower supply voltage buys and costs.',
            7,
          ],
          [
            'cell-choice',
            'Cell Choice',
            'Choosing fast or low-leakage cells',
            'Build one design from fast leaky cells, from slow tight ones, and from a mix chosen path by path.',
            5,
          ],
          [
            'power-files',
            'Power Files',
            'Reading power intent and a power report',
            'Read a power intent file, a power report and a clock gating cell, part by part.',
            5,
          ],
        ],
      },
      {
        id: 'test',
        title: 'Design for Test',
        question: 'How does a factory tell a good chip from a defective one in a few seconds?',
        pages: [
          [
            'why-test',
            'Why Test',
            'Why every chip is tested',
            'Put a defect into a small circuit, find the input that exposes it, and count what a test catches in a real netlist.',
            6,
          ],
          [
            'scan-chains',
            'Scan Chains',
            'Scan chains',
            'Follow one test pattern through the scan chain of a real layout: shift in, capture, shift out.',
            6,
          ],
          [
            'test-cost',
            'The Cost',
            'What test adds to area and timing',
            'Compare two designs built with and without scan, and see which checks have to be told about it.',
            5,
          ],
          [
            'test-files',
            'Test Files',
            'Reading scan in the files',
            'Read the script that inserts scan, the chain report, the chain section of a layout file and a scan flip-flop.',
            5,
          ],
        ],
      },
    ],
  },
  {
    id: 'manufacturing',
    title: 'Manufacturing',
    summary: 'From drawn polygons to packaged parts.',
    topics: [
      {
        id: 'tapeout',
        title: 'Tapeout & Fabrication',
        shortTitle: 'Tapeout & Fab',
        question: 'How do drawn polygons become masks, wafers, and packaged chips?',
        pages: [
          [
            'stream-out',
            'Stream-Out',
            'From placed cells to drawn shapes',
            'See one corner of a real layout as place and route knows it, then with the drawing of every cell merged in.',
            6,
          ],
          [
            'masks',
            'Masks',
            'From drawing to mask to silicon',
            'Blur real shapes the way light does, and see why a mask is not the drawing and where the rules come from.',
            5,
          ],
          [
            'wafer-to-package',
            'Wafer to Package',
            'From wafer to packaged chip',
            'Set the size of the die and the defect density, count the good dies on a wafer, and follow them through test and packaging.',
            5,
          ],
          [
            'tapeout-files',
            'Tapeout Files',
            'Reading the files of stream-out',
            'Read the merge script, follow one flip-flop and one wire from the layout file into the layout stream, and read the merge log.',
            5,
          ],
        ],
      },
    ],
  },
];

function buildParts(seeds: PartSeed[]): CoursePart[] {
  let index = 0;
  return seeds.map((part) => ({
    id: part.id,
    title: part.title,
    summary: part.summary,
    topics: part.topics.map((seed) => {
      const pages = (seed.pages ?? []).map(
        ([slug, label, title, summary, minutes]): CoursePage => ({
          slug,
          path: `/learn/${seed.id}/${slug}`,
          label,
          title,
          summary,
          minutes,
        })
      );
      const topic: CourseTopic = {
        id: seed.id,
        number: String(index).padStart(2, '0'),
        partId: part.id,
        partTitle: part.title,
        title: seed.title,
        shortTitle: seed.shortTitle ?? seed.title,
        question: seed.question,
        status: pages.length > 0 ? 'ready' : 'planned',
        pages,
        plannedPages: seed.plannedPages,
        related: seed.related,
      };
      index += 1;
      return topic;
    }),
  }));
}

export const COURSE_PARTS: CoursePart[] = buildParts(PART_SEEDS);

export const COURSE_TOPICS: CourseTopic[] = COURSE_PARTS.flatMap((part) => part.topics);

export interface CoursePageRef {
  topic: CourseTopic;
  page: CoursePage;
}

/** Every written page in reading order, across topic boundaries. */
export const COURSE_PAGES: CoursePageRef[] = COURSE_TOPICS.flatMap((topic) =>
  topic.pages.map((page) => ({ topic, page }))
);

export const LEGACY_CHAPTER_REDIRECTS: Record<string, string> = {
  '/chapter/timing': '/learn/timing/paths',
  '/chapter/extraction': '/learn/extraction/rc-network',
  '/chapter/noise': '/learn/noise/crosstalk',
  '/chapter/power': '/learn/power/ir-drop',
  '/chapter/reliability': '/learn/reliability/electromigration',
  '/chapter/physical': '/learn/physical-verification/drc',
  '/chapter/lec': '/learn/equivalence/miter',
};

export function findTopic(topicId: string): CourseTopic {
  const topic = COURSE_TOPICS.find((t) => t.id === topicId);
  if (!topic) throw new Error(`Unknown course topic: ${topicId}`);
  return topic;
}

/** Resolve a topic page; an unknown slug falls back to the topic's first page. */
export function findTopicPage(topicId: string, slug: string): CoursePageRef & { isFirst: boolean } {
  const topic = findTopic(topicId);
  const page = topic.pages.find((p) => p.slug === slug) ?? topic.pages[0];
  return { topic, page, isFirst: page === topic.pages[0] };
}

export function findPageByPath(pathname: string): CoursePageRef | undefined {
  return COURSE_PAGES.find((ref) => ref.page.path === pathname);
}

export interface PageNeighbors {
  prev?: CoursePageRef;
  next?: CoursePageRef;
  /** Planned topics that sit between this page and the next written one */
  skipped: CourseTopic[];
}

/** Previous and next written pages in course order, crossing topic boundaries. */
export function pageNeighbors(path: string): PageNeighbors {
  const idx = COURSE_PAGES.findIndex((ref) => ref.page.path === path);
  if (idx < 0) return { skipped: [] };
  const current = COURSE_PAGES[idx];
  const prev = idx > 0 ? COURSE_PAGES[idx - 1] : undefined;
  const next = idx < COURSE_PAGES.length - 1 ? COURSE_PAGES[idx + 1] : undefined;
  let skipped: CourseTopic[] = [];
  if (next && next.topic.id !== current.topic.id) {
    const from = COURSE_TOPICS.indexOf(current.topic);
    const to = COURSE_TOPICS.indexOf(next.topic);
    skipped = COURSE_TOPICS.slice(from + 1, to).filter((t) => t.status === 'planned');
  }
  return { prev, next, skipped };
}

/** Storage and completion id for a topic page's self-check. */
export function topicPageCheckId(topicId: string, slug: string): string {
  return `${topicId}-${slug}`;
}

const LAST_PAGE_KEY = 'layer-by-layer:last-page';

/** Remember the last course page opened in this browser (no account needed). */
export function rememberLastPage(path: string): void {
  try {
    localStorage.setItem(LAST_PAGE_KEY, path);
  } catch {
    // Storage can be unavailable in private browsing; the continue link is then simply absent
  }
}

export function readLastPage(): CoursePageRef | undefined {
  try {
    const path = localStorage.getItem(LAST_PAGE_KEY);
    return path ? findPageByPath(path) : undefined;
  } catch {
    return undefined;
  }
}
