import type { FlowStageId, SignoffDomainId } from '../types/chip';

export interface FlowStageMeta {
  id: FlowStageId;
  shortLabel: string;
  title: string;
  phase: 'Frontend' | 'Physical Implementation' | 'Extraction & Verification' | 'Release';
  oneLine: string;
  question: string;
  toolCategory: string;
  openTools: string;
  industryExamples: string;
  inputs: string[];
  outputs: string[];
  linkedChapter?: string;
}

export const FLOW_STAGES: FlowStageMeta[] = [
  {
    id: 'rtl',
    shortLabel: 'RTL & Spec',
    title: 'Specification & RTL',
    phase: 'Frontend',
    oneLine: 'Describe hardware behavior cycle-by-cycle in Verilog or SystemVerilog, plus target timing constraints.',
    question: 'What digital behavior should the chip compute on every clock tick, and how fast must it run?',
    toolCategory: 'Hardware Description & Constraint Authoring',
    openTools: 'Verilator, Icarus Verilog, cocotb',
    industryExamples: 'RTL simulation suites (VCS, Xcelium, Questa)',
    inputs: ['Architecture Specification', 'Microarchitecture Plan'],
    outputs: ['Verilog / SystemVerilog RTL (.v, .sv)', 'Synopsys Design Constraints (.sdc)'],
  },
  {
    id: 'synth',
    shortLabel: 'Synthesis',
    title: 'Logic Synthesis',
    phase: 'Frontend',
    oneLine: 'Compile behavioral RTL into a connected graph of real foundry standard cells.',
    question: 'Which standard-cell gates and flip-flops implement this RTL within our area and timing targets?',
    toolCategory: 'Logic Synthesis & Technology Mapping',
    openTools: 'Yosys + ABC',
    industryExamples: 'Design Compiler, Genus',
    inputs: ['Verilog RTL (.v)', 'Liberty timing library (.lib)', 'Constraints (.sdc)'],
    outputs: ['Gate-Level Netlist (.v)'],
    linkedChapter: '/chapter/lec',
  },
  {
    id: 'floorplan',
    shortLabel: 'Floorplan',
    title: 'Floorplanning & Power Grid',
    phase: 'Physical Implementation',
    oneLine: 'Set die dimensions, standard-cell rows, I/O pin locations, and the VDD/VSS power mesh.',
    question: 'How large is the silicon canvas, where do pins sit, and how does clean power reach every row?',
    toolCategory: 'Floorplanning & Power Delivery Network (PDN) Generation',
    openTools: 'OpenROAD (init_floorplan, pdngen)',
    industryExamples: 'Innovus, Fusion Compiler',
    inputs: ['Gate-Level Netlist (.v)', 'Tech & Cell LEF (.lef)', 'PDN Config'],
    outputs: ['Floorplanned DEF (.def)'],
    linkedChapter: '/explorer',
  },
  {
    id: 'place',
    shortLabel: 'Placement',
    title: 'Placement & Cell Sizing',
    phase: 'Physical Implementation',
    oneLine: 'Assign legal (x, y) silicon coordinates to every standard cell and size gates for timing.',
    question: 'Where should each gate sit on the die to keep wires short, congestion low, and timing clean?',
    toolCategory: 'Global/Detailed Placement & Timing Optimization',
    openTools: 'OpenROAD (RePlAce, OpenDP, Resizer)',
    industryExamples: 'Innovus, Fusion Compiler',
    inputs: ['Floorplanned DEF (.def)', 'Liberty (.lib)', 'Constraints (.sdc)'],
    outputs: ['Placed DEF (.def)'],
    linkedChapter: '/explorer',
  },
  {
    id: 'cts',
    shortLabel: 'Clock Tree',
    title: 'Clock Tree Synthesis (CTS)',
    phase: 'Physical Implementation',
    oneLine: 'Build a balanced buffer tree so the clock edge reaches every flip-flop nearly simultaneously.',
    question: 'How do we distribute the clock signal across the chip with minimal arrival-time skew?',
    toolCategory: 'Clock Tree Synthesis',
    openTools: 'OpenROAD (TritonCTS)',
    industryExamples: 'Innovus CCOpt, Fusion Compiler CTS',
    inputs: ['Placed DEF (.def)', 'Clock Constraints (.sdc)', 'Liberty (.lib)'],
    outputs: ['CTS DEF (.def)', 'Propagated Clock SDC'],
    linkedChapter: '/chapter/timing',
  },
  {
    id: 'route',
    shortLabel: 'Routing',
    title: 'Global & Detailed Routing',
    phase: 'Physical Implementation',
    oneLine: 'Draw legal metal wires and vias across metal layers (met1-met5) connecting every cell pin.',
    question: 'How do thousands of wires connect every pin without shorting or violating foundry spacing rules?',
    toolCategory: 'Global & Detailed Router',
    openTools: 'OpenROAD (FastRoute, TritonRoute)',
    industryExamples: 'Innovus NanoRoute, Fusion Compiler',
    inputs: ['CTS DEF (.def)', 'Technology LEF (.lef)'],
    outputs: ['Routed DEF (.def)'],
    linkedChapter: '/explorer',
  },
  {
    id: 'extract',
    shortLabel: 'Extraction',
    title: 'Parasitic Extraction',
    phase: 'Extraction & Verification',
    oneLine: 'Translate physical metal shapes and neighbor spacing into an electrical resistor-capacitor (RC) network.',
    question: 'What real wire resistances, ground capacitances, and neighbor coupling capacitances did our metal geometry create?',
    toolCategory: 'Parasitic RC Extraction',
    openTools: 'OpenROAD (OpenRCX), Magic',
    industryExamples: 'StarRC, Quantus',
    inputs: ['Routed DEF (.def) or GDSII', 'Process Extraction Rules'],
    outputs: ['Standard Parasitic Exchange Format (.spef)'],
    linkedChapter: '/chapter/extraction',
  },
  {
    id: 'signoff',
    shortLabel: 'Signoff',
    title: 'Signoff Verification Gate',
    phase: 'Extraction & Verification',
    oneLine: 'Run golden verification across timing, noise, power, reliability, physical rules, and equivalence.',
    question: 'Is this exact physical silicon guaranteed to run at target speed, survive years of operation, and manufacture cleanly?',
    toolCategory: 'Multi-Domain Signoff Verification Suite',
    openTools: 'OpenSTA, PDNSim, KLayout, Magic, Netgen, Yosys',
    industryExamples: 'PrimeTime, Tempus, Voltus, RedHawk, Calibre, Formality, Conformal',
    inputs: ['Final Netlist (.v)', 'SPEF (.spef)', 'SDC (.sdc)', 'Liberty (.lib)', 'Merged GDSII (.gds)'],
    outputs: ['Timing, Noise, Power, IR-Drop, EM, DRC, LVS & LEC Signoff Reports'],
    linkedChapter: '/chapter/timing',
  },
  {
    id: 'tapeout',
    shortLabel: 'Tapeout',
    title: 'Tapeout (Mask Release)',
    phase: 'Release',
    oneLine: 'Stream out the signed-off merged polygon database (GDSII or OASIS) to the semiconductor foundry.',
    question: 'Are all layers, metal fill, and final checksums frozen so the foundry can fabricate lithography masks?',
    toolCategory: 'GDSII / OASIS Mask Stream-Out & Tapeout Check',
    openTools: 'KLayout, Magic, gdstk',
    industryExamples: 'Calibre WORKbench, IC Validator',
    inputs: ['Signed-Off DEF (.def)', 'Standard-Cell GDSII (.gds)', 'Metal Fill'],
    outputs: ['Final Foundry GDSII (.gds) or OASIS (.oas)'],
    linkedChapter: '/explorer',
  },
];

export interface ChapterMeta {
  id: SignoffDomainId;
  path: string;
  title: string;
  shortTitle: string;
  category: 'Signoff Domain' | 'Modeling Bridge';
  question: string;
  ready: boolean;
  summary: string;
  keyFormats: string[];
}

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 'timing',
    path: '/chapter/timing',
    title: 'Timing Verification (Static Timing Analysis)',
    shortTitle: 'Timing (STA)',
    category: 'Signoff Domain',
    question: 'Does every signal arrive neither too late (setup) nor too early (hold) for the target clock frequency?',
    ready: true,
    summary: 'Trace real OpenSTA register-to-register paths, read SKY130 Liberty delay tables and SDC constraints, and manipulate clock period, skew, and buffers in a live setup/hold sandbox.',
    keyFormats: ['SDC', 'Liberty (.lib)', 'SPEF', 'Gate Netlist (.v)'],
  },
  {
    id: 'extraction',
    path: '/chapter/extraction',
    title: 'Parasitic Extraction',
    shortTitle: 'Extraction',
    category: 'Modeling Bridge',
    question: 'What electrical resistance, ground capacitance, and neighbor coupling capacitance do our metal wires introduce?',
    ready: true,
    summary: 'Highlight a real routed SKY130 net on silicon beside its OpenRCX SPEF RC network graph and neighbor coupling capacitors.',
    keyFormats: ['DEF / GDSII', 'Extraction Rules', 'SPEF'],
  },
  {
    id: 'noise',
    path: '/chapter/noise',
    title: 'Noise Verification (Signal Integrity)',
    shortTitle: 'Noise & Crosstalk',
    category: 'Signoff Domain',
    question: 'Can a fast-switching neighbor wire inject a voltage glitch or shift a victim wire delay enough to break logic?',
    ready: true,
    summary: 'Inspect real SKY130 coupling capacitances alongside ngspice aggressor-victim crosstalk glitch and delay pushout simulations.',
    keyFormats: ['SPEF (Coupled)', 'Liberty (.lib)', 'SDC'],
  },
  {
    id: 'power',
    path: '/chapter/power',
    title: 'Power & IR-Drop Verification',
    shortTitle: 'Power & IR Drop',
    category: 'Signoff Domain',
    question: 'How much power does the chip burn, and does voltage drop across the power grid starve any gates of clean VDD?',
    ready: true,
    summary: 'Explore real OpenSTA internal/switching/leakage power breakdowns and PDNSim 2D spatial voltage-drop heat maps.',
    keyFormats: ['Liberty (.lib)', 'SPEF', 'DEF Power Grid', 'Switching Activity'],
  },
  {
    id: 'reliability',
    path: '/chapter/reliability',
    title: 'Reliability Verification (EM & Aging)',
    shortTitle: 'Reliability (EM/Aging)',
    category: 'Signoff Domain',
    question: 'Will metal wires wear out from electromigration or transistors drift from aging over a 10-year product lifetime?',
    ready: true,
    summary: 'Connect real SKY130 wire widths and grid currents to Black\'s electromigration equation, BTI transistor aging, and self-heating margins.',
    keyFormats: ['Power Grid Currents', 'Metal Tech Rules', 'Aging Models'],
  },
  {
    id: 'physical',
    path: '/chapter/physical',
    title: 'Physical Verification (DRC, LVS & Antenna)',
    shortTitle: 'Physical Verification',
    category: 'Signoff Domain',
    question: 'Does the drawn silicon obey every foundry geometry rule (DRC), match the circuit schematic (LVS), and avoid plasma gate damage (antenna)?',
    ready: true,
    summary: 'Trigger and fix real SKY130 DRC rules on an interactive grid, debug LVS netlist-vs-layout mismatches, and visualize antenna ratios.',
    keyFormats: ['GDSII / OASIS', 'DRC Rule Deck', 'SPICE / CDL Netlist'],
  },
  {
    id: 'lec',
    path: '/chapter/lec',
    title: 'Logical Equivalence Checking (LEC)',
    shortTitle: 'Equivalence (LEC)',
    category: 'Signoff Domain',
    question: 'Does the synthesized and physically optimized gate netlist compute the exact same Boolean function as the original RTL?',
    ready: true,
    summary: 'Step through a miter-circuit formal proof comparing RTL against a synthesized netlist, inject a logic bug, and inspect the counterexample.',
    keyFormats: ['RTL Verilog (.v)', 'Post-Route Gate Netlist (.v)', 'Cell Functional Models'],
  },
];

export interface AdjacentDiscipline {
  id: string;
  title: string;
  sitsAt: string;
  question: string;
  signoffTouchpoint: string;
}

export const OVERVIEW_ONLY_DISCIPLINES: AdjacentDiscipline[] = [
  {
    id: 'func-verif',
    title: 'Functional Verification (RTL Simulation)',
    sitsAt: 'Specification & RTL (before Synthesis)',
    question: 'Does the RTL actually compute the right answer across normal and corner-case test scenarios?',
    signoffTouchpoint: 'Proves the golden RTL intent; later, Logical Equivalence Checking (LEC) proves the physical gates still match that verified RTL.',
  },
  {
    id: 'cdc-rdc',
    title: 'Clock & Reset Domain Crossing (CDC / RDC)',
    sitsAt: 'RTL and Gate-Level Signoff',
    question: 'Are signals crossing between unrelated clocks or asynchronous resets properly synchronized to prevent metastability?',
    signoffTouchpoint: 'Static Timing Analysis cannot time asynchronous crossings directly; CDC verifies synchronizers and validates false-path / max-delay SDC exceptions.',
  },
  {
    id: 'dft',
    title: 'Design for Test (DFT & Scan Chains)',
    sitsAt: 'Synthesis & Placement (with Signoff Timing Mode)',
    question: 'Can factory automated test equipment detect physical manufacturing defects (stuck-at shorts or opens) on every packaged chip?',
    signoffTouchpoint: 'Replaces flip-flops with scan flip-flops stitched into shift chains, creating a dedicated "scan shift" timing mode that STA must also sign off (especially for hold time).',
  },
];

export interface GlossaryEntry {
  term: string;
  shortForm?: string;
  definition: string;
  avoid?: string;
  category: 'Project Vocabulary' | 'Chip & Signoff Basics';
}

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    term: 'Flow Stage',
    definition: 'A sequential phase in the digital chip implementation lifecycle that transforms or freezes the design between specification and tapeout (for example synthesis, floorplanning, placement, clock tree synthesis, routing, and signoff).',
    category: 'Project Vocabulary',
  },
  {
    term: 'Signoff Domain',
    definition: 'A verification discipline that answers a specific correctness, electrical, or manufacturing safety question before tapeout (timing, noise, power, reliability, physical verification, and logical equivalence). Earlier flow stages often run fast approximations; formal signoff is the final gate.',
    category: 'Project Vocabulary',
  },
  {
    term: 'Parasitic Extraction',
    shortForm: 'Extraction',
    definition: 'The modeling step that translates physical transistor and metal geometry into an electrical resistance-capacitance (RC) network feeding electrical signoff domains, rather than a pass/fail check of its own.',
    category: 'Project Vocabulary',
  },
  {
    term: 'Physical Verification',
    definition: 'The signoff domain that checks manufactured geometry and connectivity rules against foundry requirements, including Design Rule Check (DRC), Layout Versus Schematic (LVS), and antenna checks.',
    avoid: 'layout verification (reserve "layout" for the physical geometry itself)',
    category: 'Project Vocabulary',
  },
  {
    term: 'Layout',
    definition: 'The physical geometric representation of standard cells, transistors, and metal and via interconnect layers (for example in DEF or GDSII files), distinct from the verification checks run on it.',
    category: 'Project Vocabulary',
  },
  {
    term: 'Logical Equivalence Checking (LEC)',
    definition: 'The signoff domain that mathematically proves two logic representations (for example RTL and a post-synthesis or post-routing gate netlist) implement the same Boolean function.',
    avoid: 'formal equivalence checking (use Logical Equivalence Checking or LEC consistently)',
    category: 'Project Vocabulary',
  },
  {
    term: 'Micro-Circuit',
    definition: 'A custom sequential circuit of roughly 15 to 35 standard cells run through the full SKY130 implementation flow so every gate, flip-flop, pin, and routed wire can be inspected directly without clutter.',
    category: 'Project Vocabulary',
  },
  {
    term: 'Reference Block',
    definition: 'A medium digital block (gcd, roughly 400 to 600 standard cells from OpenROAD-flow-scripts) run through the SKY130 flow to demonstrate floorplanning, cell rows, clock trees, routing tracks, and power-grid IR drop.',
    avoid: 'macro (in chip design, a macro is a pre-hardened black-box block such as an SRAM or PLL)',
    category: 'Project Vocabulary',
  },
  {
    term: 'Core Block',
    definition: 'A larger real digital block (such as the 32-bit RISC-V processor core from OpenROAD-flow-scripts on SKY130) used for chip-scale 2D and 3D layout exploration, deep clock trees, congestion, and power-grid realism.',
    avoid: 'macro (reserve macro for pre-hardened black-box IP blocks)',
    category: 'Project Vocabulary',
  },
  {
    term: 'Flow Output',
    definition: 'Data provenance label for values or geometry produced directly by running the open-source SKY130 EDA flow (OpenROAD, OpenSTA, OpenRCX, PDNSim, Magic, KLayout, Netgen, or Yosys) on a specimen.',
    category: 'Project Vocabulary',
  },
  {
    term: 'Physics Simulation',
    definition: 'Data provenance label for waveforms or electrical metrics computed by running ngspice against SKY130 transistor models and extracted parasitic values.',
    category: 'Project Vocabulary',
  },
  {
    term: 'Educational Model',
    definition: 'Data provenance label for a simplified interactive grid or textbook analytical formula (such as Black\'s equation for electromigration) used where no open-source signoff tool exists or where simplification makes the mechanism clearer.',
    category: 'Project Vocabulary',
  },
  {
    term: 'Transistor (MOSFET)',
    definition: 'A voltage-controlled switch built into silicon. A voltage on its gate terminal decides whether current can flow between its source and drain. Digital chips use two kinds: NMOS, which conducts when the gate is high, and PMOS, which conducts when the gate is low.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Threshold Voltage',
    shortForm: 'Vth',
    definition: 'The gate voltage at which enough charge gathers under the gate oxide to form a conducting channel. Below it the transistor is off apart from leakage; above it the transistor conducts.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Channel',
    definition: 'The thin sheet of mobile charge that forms at the silicon surface under the gate when the gate voltage exceeds the threshold, bridging source and drain.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Leakage Current',
    definition: 'The small current that still flows through a transistor that is switched off. It falls exponentially as the gate voltage drops below threshold but never reaches zero, and it sets the standby power of a chip.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'CMOS',
    definition: 'Complementary metal-oxide-semiconductor: the circuit style that pairs NMOS and PMOS transistors so that, with steady inputs, one of them always blocks the path from supply to ground. A CMOS gate draws significant current only while it switches.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Inverter',
    definition: 'The simplest logic gate: one PMOS and one NMOS sharing an input. Its output is the logical opposite of its input.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Standard Cell',
    definition: 'A pre-designed, pre-characterized building block (like a 2-input NAND gate, full adder, or D flip-flop) with uniform height so cells snap cleanly into horizontal rows on the chip.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Setup Time & Setup Slack',
    definition: 'Setup time is the minimum window before a capturing clock edge during which a flip-flop\'s data input (D) must stay stable. Setup slack equals Required Arrival Time minus Actual Arrival Time; positive means pass, negative means the signal arrived too late.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Hold Time & Hold Slack',
    definition: 'Hold time is the minimum window after a capturing clock edge during which the old data must stay stable before the next launch overwrites it. Hold slack equals Actual Arrival Time minus Required Hold Time; negative means a signal raced through too fast.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Clock Skew',
    definition: 'The difference in arrival time of the same clock edge at the capturing flip-flop minus the launching flip-flop. Positive skew helps setup time (more time to arrive) but hurts hold time (greater risk of racing ahead).',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Slew (Transition Time)',
    definition: 'How long a voltage waveform takes to swing from logic low to logic high (or vice versa), typically measured between 20% and 80% of VDD. Slower input slew increases the next gate\'s propagation delay.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Liberty (.lib)',
    definition: 'An industry-standard text file characterizing every standard cell\'s timing delays, output slews, setup/hold constraints, pin capacitances, and power across lookup tables at a specific Process-Voltage-Temperature (PVT) corner.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'SDC (Synopsys Design Constraints)',
    definition: 'A Tcl-based text file telling synthesis, place-and-route, and timing tools the target clock periods, external I/O arrival budgets, clock uncertainties, and timing exceptions.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'SPEF (Standard Parasitic Exchange Format)',
    definition: 'An IEEE standard file emitted by parasitic extraction tools containing the exact distributed resistor and capacitor (RC) network for every routed wire on the chip.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'DEF & GDSII',
    definition: 'Design Exchange Format (DEF) is an ASCII physical design file describing die size, placed cell coordinates, and routed wire segments. Graphic Data System II (GDSII) is the final binary polygon file describing every transistor and metal shape for foundry mask fabrication.',
    category: 'Chip & Signoff Basics',
  },
];
