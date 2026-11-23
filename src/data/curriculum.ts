import type { FlowStageId } from '../types/chip';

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
    linkedChapter: '/learn/equivalence/miter',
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
    linkedChapter: '/learn/timing/paths',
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
    linkedChapter: '/learn/extraction/rc-network',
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
    linkedChapter: '/learn/timing/paths',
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
    definition: 'A verification discipline that answers a specific correctness, electrical, or manufacturing safety question before tapeout (timing, noise, power, reliability, physical verification, and logical equivalence). Earlier flow stages often run fast approximations; signoff is the final check.',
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
    term: 'NAND & NOR Gates',
    definition: 'The two basic CMOS logic gates. A NAND output is 0 only when every input is 1 (NMOS transistors in series, PMOS in parallel). A NOR output is 0 when any input is 1 (NMOS in parallel, PMOS in series). Either one alone can build any logic function.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Flip-Flop',
    shortForm: 'flop, register, FF',
    definition: 'A cell that stores one bit. It copies its data input D to its output Q at the rising edge of the clock and holds that value until the next rising edge. Cells with memory are called sequential; cells without are combinational.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Clock-to-Q Delay',
    definition: 'The time from the clock edge at a flip-flop to the new value appearing on its output Q. It is the first delay on every timing path.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Metastability',
    definition: 'The hesitation of a flip-flop whose data changed inside its setup and hold window: the internal node balances between 0 and 1 for an unpredictable time before settling. Signals unrelated to the clock are passed through two flip-flops in a row, a synchronizer, to contain it.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Standard Cell',
    definition: 'A pre-designed, pre-characterized building block (like a 2-input NAND gate, full adder, or D flip-flop) with uniform height so cells snap cleanly into horizontal rows on the chip.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Drive Strength',
    shortForm: 'X1, X2, X4',
    definition: 'The size of a cell\'s output transistors, written as a suffix on the cell name (nand2_1, nand2_4). A stronger cell charges a heavy load sooner but takes more area, leaks more, and presents a larger load to the gate before it. Choosing it per gate is called sizing.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Timing Arc',
    definition: 'One input-to-output relationship inside a cell, with its own delay and slew tables in the Liberty file. A two-input NAND has two arcs; a flip-flop has a clock-to-Q arc plus setup and hold checks.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'LEF (Library Exchange Format)',
    definition: 'A text file describing each cell as place and route sees it: its outline, the shapes of its pins, and the areas wires must avoid. The technology LEF adds the placement site and the routing layers. The full transistor-level drawing stays in the GDS file.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Characterization',
    definition: 'Producing a Liberty file by simulating every cell at the transistor level across a grid of input slews and output loads, once per process, voltage, and temperature corner.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'RTL (Register-Transfer Level)',
    shortForm: 'the RTL, the code',
    definition: 'A design described as registers that hold values and the logic that computes new ones between them, written in a hardware description language such as Verilog. It is the last form of a design written by people; everything after it is produced by tools.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Combinational Logic',
    shortForm: 'comb logic',
    definition: 'Gates with no memory: their outputs depend only on their present inputs and settle after a delay, with no clock involved. Every digital design alternates registers and combinational logic.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Pipeline Stage & Latency',
    definition: 'A pipeline stage is the logic between two ranks of registers. Latency is the number of clock cycles a result takes to come out. Adding a rank of registers shortens the logic per stage, which allows a faster clock, and adds one cycle of latency.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Critical Path',
    definition: 'The slowest path between two registers in a design. Its delay, plus the setup time of the capturing flip-flop, is the shortest clock period the design can run with.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Architecture & Microarchitecture',
    definition: 'Architecture is what a machine does as software sees it, such as the RISC-V instruction set. Microarchitecture is how one design is organised to do it: its blocks, its pipeline stages, and what is stored where. RTL is the microarchitecture made exact.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Inferred Latch',
    definition: 'A storage element a synthesis tool has to build because a block of logic with no clock leaves a signal unassigned in some branch, so the signal must keep its old value. Almost always unintended, and reported as a warning in the synthesis log.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Input & Output Delay',
    shortForm: 'I/O constraints, I/O budget',
    definition: 'The part of the clock period used by logic outside a block, before a signal arrives at an input pin or after it leaves an output pin. Stated in the SDC file against a virtual clock, a clock with no pin that stands for the registers outside the block.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Unconstrained Path',
    definition: 'A timing path that no constraint covers. Timing analysis never reports it as failing, so a missing constraint produces a clean report. Flows count unconstrained endpoints for this reason.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Logic Synthesis',
    shortForm: 'synth',
    definition: 'The step that turns RTL into a netlist of cells from one library. It reads the RTL as registers and operators, simplifies them, reduces them to generic gates, and maps those gates to library cells. Moving a design to another process means synthesizing it again.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Netlist',
    shortForm: 'the gates, gate-level',
    definition: 'A design written as instances of library cells and the wires between them, in structural Verilog. Synthesis writes the first one, and each step of implementation writes a changed copy, so a netlist is always the netlist of some step. Register and port names survive from the RTL; the names of logic cells and internal wires do not.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Technology Mapping',
    shortForm: 'mapping',
    definition: 'The part of synthesis that covers a network of generic gates, which have no size or delay, with real cells from the library. The same logic can be mapped small and slow or large and fast, and the result depends on which cells the mapper is allowed to use.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'dont_use List',
    definition: 'The library cells that synthesis and the later optimization steps are forbidden to pick, for example cells reserved for the clock network. It is one of the inputs of a design: changing it changes the netlist.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Quality of Results (QoR)',
    shortForm: 'Q-O-R',
    definition: 'The numbers by which two runs of a tool are compared: area, timing, power, and sometimes run time. The trade between them is the subject of most tool settings.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Floorplan',
    definition: 'The outline of a block and everything fixed inside it before placement: the core area, the rows, the pins, any macros, and the power grid. The rest of implementation works within it.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Utilization',
    definition: 'The area of the cells divided by the area of the core that holds them. It is set at the floorplan and rises through the flow as cells are enlarged and buffers added, so a figure always belongs to a particular step.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Row & Site',
    definition: 'A site is the smallest slot a standard cell can occupy, and a row is a line of sites one cell high. Every legal cell position is a whole number of sites along a row. Alternate rows are flipped so that neighbours share a power or ground rail.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Tap Cell',
    definition: 'A cell with no logic that connects the wells under the transistors to power and ground. Tap cells are placed at regular intervals before any logic cell, and stay fixed.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Power Grid (PDN)',
    shortForm: 'P-D-N',
    definition: 'The metal that carries power and ground to every cell: thin rails along the rows, fed by wide straps on the upper layers and joined by vias wherever two shapes of the same net cross.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Global Placement',
    definition: 'The first step of placement: finding roughly where each cell belongs by trading short wires against even spreading, with overlaps still allowed. It ends when the overflow is low enough.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Legalization',
    definition: 'Moving every cell from the free coordinates of global placement onto a site of a row, with no overlaps. Done by detailed placement, which then improves the result locally.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'HPWL',
    shortForm: 'H-P-W-L',
    definition: 'Half-perimeter wirelength, the estimate of wire length used before routing. For each net it is the width plus the height of the smallest rectangle around its pins.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Placement Density & Overflow',
    definition: 'The target density is how full the placer may make any region of the core. Overflow is the share of cell area lying in regions fuller than that, and falls toward zero as global placement proceeds.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Sizing & Buffering',
    definition: 'The two basic repairs of implementation. Sizing exchanges a cell for a stronger or weaker version of the same function. Buffering adds cells that only repeat a signal, to split a heavy load or drive a long wire.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Clock Tree Synthesis (CTS)',
    shortForm: 'C-T-S',
    definition: 'The step that builds the buffers and nets carrying the clock from its source to every flip-flop, so that each drives a small load and all flip-flops hear the edge at nearly the same time.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Insertion Delay (Clock Latency)',
    definition: 'The time a clock edge takes from the clock source to a flip-flop. Shared by all flip-flops of a block, it cancels inside the block and matters at its boundary.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Ideal & Propagated Clock',
    definition: 'Before the clock tree exists, timing uses an ideal clock that arrives everywhere after one assumed delay. Afterwards the clock is propagated: its arrival is computed through the real buffers and wires.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Global & Detailed Routing',
    definition: 'The two passes that turn nets into metal. Global routing gives every net a corridor of tiles and layers and reports whether there is room. Detailed routing draws the exact wires and vias inside the corridors, obeying the rules of the process.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'GCell & Route Guide',
    shortForm: 'gee-cell',
    definition: 'A GCell is one tile of the grid that global routing lays over the die. A route guide is a box of tiles on one layer in which a net may be routed. The guides of a net are its corridor.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Routing Track & Pitch',
    definition: 'Wires on a metal layer are drawn along evenly spaced lines called tracks, all running in the direction of that layer. The pitch is the distance from one track to the next.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Via',
    definition: 'A plug of metal through the insulator between two neighbouring metal layers. Wires on different layers connect only where a via joins them.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Routing Congestion & Overflow',
    definition: 'Congestion is an area where nets want about as many routing tracks as exist. Overflow is the number of tracks asked for beyond what is there. Overflow left after global routing means the block will not route as placed.',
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
    term: 'Corner (PVT)',
    shortForm: 'PVT',
    definition: 'One combination of process, voltage and temperature, with a cell library characterized for it. Setup is decided at the slow corners and hold at the fast ones, so a design is timed at several.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Mode & Scenario',
    shortForm: 'MMMC',
    definition: 'A mode is one way of operating the chip, with its own constraints file. A scenario, also called a view or a scene, is one mode with one cell corner and one wire corner. Timing has to pass in every scenario.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'On-Chip Variation & Derate',
    shortForm: 'OCV',
    definition: 'On-chip variation is the difference between copies of the same cell on one chip. A derate covers it by making delays on the early side of each check a little shorter and delays on the late side a little longer.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Common Path Pessimism Removal',
    shortForm: 'CRPR',
    definition: 'With derates, clock buffers that both the launch and the capture clock pass through are counted as early and late at once. The timer gives that difference back. Reports list it as clock reconvergence pessimism.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Clock Uncertainty',
    definition: 'A fixed time taken off the slack of every check on a clock. It covers jitter, the variation in when a clock edge arrives, and whatever extra margin a team keeps in hand.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Engineering Change Order',
    shortForm: 'ECO',
    definition: 'A change made in place to a finished netlist and layout, by the smallest edit that solves the problem. It is written as a short list of commands, applied by the place and route tool, and followed by rerouting, extraction, timing in every scenario and an equivalence check.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Spare Cells & Metal-Only Changes',
    shortForm: 'metal ECO',
    definition: 'Unconnected cells placed across a block and kept in reserve. A late change that uses them needs new wires only, so only the masks of the metal layers have to be made again.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Block Abstract',
    shortForm: 'abstract',
    definition: 'The outline of a finished block or macro, the position and layer of each pin, and the areas where nothing may be routed. The level above places and routes against it in place of the full layout.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Block Timing Model',
    shortForm: 'ETM',
    definition: 'A table of what a finished block needs and delivers at its pins, measured against its clock pin: when each input must arrive, when each output is ready, and how long any path straight through takes. Paths that stay inside the block are not in it.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Timing Budget',
    shortForm: 'I/O budget',
    definition: 'The division of one clock period between the blocks a path crosses. Each block receives its share as input delays and output delays in its constraints, and the shares on a path must add up to no more than the period.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Memory Macro',
    shortForm: 'hard macro',
    definition: 'A memory that arrives already laid out, written by a generator for a requested size, and placed as one very large cell. It comes as a set of views: an abstract, a timing file, a simulation model, a transistor netlist and the full layout.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Fin Transistor',
    shortForm: 'FinFET',
    definition: 'A transistor whose channel is a thin upright wall of silicon, a fin, with the gate over its top and both faces. The gate controls a very short channel far better than it can from one side. A wider transistor is made of more fins, so width comes in whole steps.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Gate-All-Around Transistor',
    shortForm: 'GAA, nanosheet',
    definition: 'The successor to the fin transistor. The channel is a stack of thin sheets of silicon, each surrounded by the gate on every side.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Technology File',
    shortForm: 'tech LEF',
    definition: 'The file from which a place and route tool reads the wiring layers of a process and the rules a router must obey: direction, track pitch, widths, spacings, and on leading processes the rules for line ends, corners and vias. It holds a subset of the complete rule list that physical verification checks.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Clock Gate',
    shortForm: 'ICG',
    definition: 'A cell that passes the clock on to a group of flip-flops only while its enable is high, so that flip-flops with nothing new to capture are not clocked. It holds a latch and an AND gate, and the enable has setup and hold checks against the clock like the data of a flip-flop.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Switching Activity',
    shortForm: 'toggle rate',
    definition: 'How often each signal in a design changes. Dynamic power scales with it, so a power figure depends on whether the activity was recorded from a simulation of real software or assumed by a default.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Power Intent',
    shortForm: 'UPF',
    definition: 'A file kept beside the code that says which logic belongs to which supply, which blocks can be switched off and how the signals at their borders are protected. Every tool reads it with the design, and tools add the cells that carry it out.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Power Gating',
    shortForm: 'power shut-off',
    definition: 'Removing the supply of an idle block through switch transistors to stop its leakage. It needs isolation cells on the outputs of the block, retention flip-flops or a reset for its state, and a controller that stays on.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Isolation Cell',
    definition: 'A cell on a signal that leaves a block that can be switched off. While the block sleeps it holds the signal at a known value, so that the undriven wire cannot disturb logic that is still on.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Level Shifter',
    definition: 'A cell with two supply pins that carries a signal between blocks running at different supply voltages.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Threshold Flavour',
    shortForm: 'multi-Vt',
    definition: 'One of several versions of a library cell that differ only in the threshold voltage of their transistors. A lower threshold is somewhat faster and leaks many times more. Tools use the fast flavours on paths that need them and the tight ones everywhere else.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Design for Test',
    shortForm: 'DFT',
    definition: 'Everything added to a design so that each manufactured chip can be tested for defects, above all scan. It does nothing in the product and is paid for in area, wire, a little speed and a second mode that every check has to know about.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Stuck-At Fault',
    shortForm: 'SA0, SA1',
    definition: 'The standard stand-in for a manufacturing defect: one pin of one gate held at 0 or at 1. A pattern exposes it by driving the pin to the opposite value and letting the difference reach an output or a flip-flop.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Fault Coverage',
    shortForm: 'test coverage',
    definition: 'The share of a list of modelled faults that a set of test patterns exposes. It says nothing about how many chips are defective or whether the design is correct. Faults proved impossible to expose are reported apart.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Scan Chain',
    shortForm: 'scan',
    definition: 'Flip-flops with a second data input, wired output to input from a scan-in pin to a scan-out pin. With scan enable high they form a shift register that a tester fills and empties. With it low the design works as before.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Pattern Generation',
    shortForm: 'ATPG',
    definition: 'Working out by program the values to shift into the scan chains so that each modelled fault is exposed, together with the answers a good chip gives. Patterns belong to one exact netlist and chain order.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Tapeout',
    shortForm: 'TO',
    definition: 'Handing the final layout of a chip to the factory. After it, any change means making masks again, so every signoff check has to pass first.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Stream-Out',
    shortForm: 'GDS merge',
    definition: 'Writing the final layout as one file of cells, shapes and placements. The drawing of every library cell and block is merged into the placements and wires that place and route produced.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Metal Fill',
    shortForm: 'fill',
    definition: 'Small unconnected shapes added to the empty stretches of a layer so that it carries an even share of metal and polishes flat. Added last, and redone when wires move.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Mask',
    shortForm: 'reticle',
    definition: 'A glass plate that carries the pattern of one layer, printed onto the wafer with light. The factory computes mask shapes that will print as the drawn ones, so the two are not the same.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Yield',
    definition: 'The share of dies on a wafer that work. It falls as the die grows, because a larger die is more likely to hold a defect.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Wafer Test',
    shortForm: 'wafer sort',
    definition: 'Testing every die through needles on its pads while it is still part of the wafer, so that defective dies are never packaged.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Handoff',
    definition: 'The moment one team gives its output to the next, with the list of files and checks that must be complete for it. On a chip project the same handoff happens many times, once for every release.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Release',
    shortForm: 'drop',
    definition: 'One named version of what a team hands on, such as a netlist or the layout of a block. A result downstream belongs to the releases it was run on.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Waiver',
    definition: 'A recorded decision to accept a violation that a signoff check reported, with the reason and who approved it.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Quality of Results',
    shortForm: 'QoR',
    definition: 'The timing, area and power that one run of a step produced, usually set beside the figures of an earlier run.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Process Design Kit',
    shortForm: 'PDK',
    definition: 'The files in which a factory describes its process to designers: transistor models, manufacturing rules, the technology file and the tables for wire resistance and capacitance.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Preferred Direction',
    shortForm: 'wrong-way routing',
    definition: 'The direction in which wires run on a wiring layer, alternating from one layer to the next. On older processes a router may make short steps against it. On the fine layers of leading processes the rules forbid it, and every turn goes through a via.',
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
    term: 'DEF (Design Exchange Format)',
    definition: 'An industry-standard ASCII physical design snapshot describing die size, routing tracks, placed cell coordinates, power rails, and routed wire segments and vias.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'OpenAccess',
    definition: 'A widely adopted binary design database standard that lets physical implementation tools share live netlist, placement, and routing data without re-parsing text interchange files between every step.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'OASIS (.oas) & GDSII (.gds)',
    definition: 'Hierarchical binary polygon stream formats handed to the foundry at tapeout, describing every transistor, contact, via, and metal shape by numeric layer and datatype. OASIS (SEMI P39) is the compact modern default for large chips; GDSII is the legacy format still common in mature nodes and open-source flows.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Electromigration (EM)',
    definition: 'Gradual movement of metal atoms pushed by high-density electron flow over years of operation, creating open-circuit voids and shorting hillocks unless wire widths, vias, and temperatures stay within foundry limits.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'Transistor Aging & Guardband',
    definition: 'Gradual slowing of transistors over a 5 to 10-year product lifetime from heat and voltage stress (chiefly BTI and HCI). Designers budget an aging guardband of extra Day-1 setup slack so chips still meet speed at end of life.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'UPF (IEEE 1801)',
    shortForm: 'Unified Power Format',
    definition: 'Industry-standard file declaring power domains, supply voltages, power switches, isolation clamps, level shifters, and retention registers separately from functional RTL.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'SAIF & VCD',
    definition: 'Switching activity files emitted by RTL or gate simulation for dynamic power and IR-drop signoff. SAIF stores compact per-net toggle counts and duty cycles; VCD records full cycle-by-cycle transition timestamps.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'STIL (IEEE 1450) & WGL',
    definition: 'Industry-standard test pattern interchange formats bridging ATPG software and automated test equipment (ATE), encoding tester pin waveforms, scan shift cycles, capture pulses, and expected pass/fail responses.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'CCS / ECSM & LVF',
    definition: 'Modern Liberty extensions beyond basic NLDM delay tables: Composite Current Source (CCS) and ECSM model nonlinear driver currents against resistive wires, while Liberty Variation Format (LVF) adds statistical delay/slew distributions for variation-aware signoff.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'DSPF (Detailed Standard Parasitic Format)',
    definition: 'Transistor-level parasitic RC netlist format preserving exact sub-node coordinates and device connections for SPICE analog simulation, critical clock/custom paths, and detailed EM/IR analysis.',
    category: 'Chip & Signoff Basics',
  },
  {
    term: 'CDL (Circuit Description Language)',
    definition: 'SPICE-like transistor-level netlist format derived from the gate netlist and standard-cell schematics, serving as the schematic reference input to Layout Versus Schematic (LVS) signoff.',
    category: 'Chip & Signoff Basics',
  },
];
