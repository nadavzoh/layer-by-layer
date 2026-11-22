/**
 * End-to-end course arc: topics in bottom-up order, each split into short pages.
 * A topic is "ready" once at least one of its pages is interactive. Planned
 * topics stay visible on the course map so the full arc is always in view.
 */

export interface CoursePage {
  slug: string;
  path: string;
  /** Short label used on the page rail and in menus */
  label: string;
  title: string;
  summary: string;
  minutes: number;
}

export interface CourseTopic {
  id: string;
  number: string;
  title: string;
  question: string;
  status: 'ready' | 'planned';
  pages: CoursePage[];
  /** What a planned topic will cover, shown until its pages exist */
  plannedPages?: string[];
  /** Existing material that already touches this topic */
  related?: { label: string; path: string }[];
}

export const TRANSISTOR_PAGES: CoursePage[] = [
  {
    slug: 'switch',
    path: '/learn/transistors/switch',
    label: 'The Switch',
    title: 'A chip is a city of switches',
    summary: 'Why every digital chip reduces to one component: a switch that another switch can flip.',
    minutes: 4,
  },
  {
    slug: 'build',
    path: '/learn/transistors/build',
    label: 'Build One',
    title: 'Build a transistor, layer by layer',
    summary: 'Stack doped silicon, a 4 nm glass oxide, and a polysilicon gate into an NMOS transistor.',
    minutes: 5,
  },
  {
    slug: 'operate',
    path: '/learn/transistors/operate',
    label: 'Switch It On',
    title: 'Threshold, channel, current',
    summary: 'Drive the gate and drain of a real SKY130 transistor and watch the channel form, conduct, and saturate.',
    minutes: 7,
  },
  {
    slug: 'cmos-pair',
    path: '/learn/transistors/cmos-pair',
    label: 'The CMOS Pair',
    title: 'Two transistors, zero idle current',
    summary: 'Pair an NMOS with a PMOS to get the inverter, the seed of every logic gate on the chip.',
    minutes: 6,
  },
];

export const COURSE_TOPICS: CourseTopic[] = [
  {
    id: 'transistors',
    number: '01',
    title: 'Transistors',
    question: 'How does a sliver of silicon become a switch that electricity can flip?',
    status: 'ready',
    pages: TRANSISTOR_PAGES,
  },
  {
    id: 'gates',
    number: '02',
    title: 'Logic Gates & Standard Cells',
    question: 'How do a handful of transistors compute NAND, NOR, and remember a bit?',
    status: 'planned',
    pages: [],
    plannedPages: ['NAND and NOR from switches', 'Latches and flip-flops', 'Inside a SKY130 standard cell'],
  },
  {
    id: 'rtl',
    number: '03',
    title: 'Specification & RTL',
    question: 'How do engineers describe what millions of gates should do on every clock tick?',
    status: 'planned',
    pages: [],
    plannedPages: ['From idea to spec', 'Reading Verilog as hardware', 'Simulation and constraints'],
  },
  {
    id: 'synthesis',
    number: '04',
    title: 'Logic Synthesis',
    question: 'How does a compiler turn Verilog into a netlist of real foundry cells?',
    status: 'planned',
    pages: [],
    plannedPages: ['Elaboration and optimization', 'Technology mapping', 'Reading a gate netlist'],
    related: [{ label: 'Equivalence (LEC)', path: '/chapter/lec' }],
  },
  {
    id: 'physical',
    number: '05',
    title: 'Physical Implementation',
    question: 'Where does every cell sit on the die, and how do the wires find their way?',
    status: 'planned',
    pages: [],
    plannedPages: ['Floorplan and power grid', 'Placement', 'Clock tree', 'Routing'],
    related: [{ label: 'Silicon Explorer', path: '/explorer' }],
  },
  {
    id: 'signoff',
    number: '06',
    title: 'Extraction & Signoff',
    question: 'Is this exact silicon fast enough, quiet enough, cool enough, and manufacturable?',
    status: 'ready',
    pages: [],
  },
  {
    id: 'tapeout',
    number: '07',
    title: 'Tapeout & Fabrication',
    question: 'How do drawn polygons become masks, wafers, and packaged chips?',
    status: 'planned',
    pages: [],
    plannedPages: ['GDSII stream-out', 'Lithography and masks', 'Wafer test and packaging'],
  },
];

export function findTransistorPage(slug: string): CoursePage | undefined {
  return TRANSISTOR_PAGES.find((p) => p.slug === slug);
}
