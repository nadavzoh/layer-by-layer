# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Engineers from outside chip design who work near chip teams or want to: software, CAD and tooling, systems, and test engineers. They read at a desktop workstation, one focused topic at a time, and come back to look things up rather than reading front to back once.

- Assumed knowledge: basic electricity (voltage, current, resistance, capacitance) and Boolean logic. Nothing else: no Verilog, no EDA tools, only a faint memory of how a processor pipeline works.
- What they want to be able to do: follow chip designers' conversations and reports, and build better tools for them because they understand what the designers are doing.
- Where their friction is: the vocabulary, what is inside the files and reports designers mention, and how the flow stages depend on each other.
- Tie-breaker for emphasis: when depth has to be rationed, Implementation (place and route) and Signoff get the most, because those are the teams this reader most often serves.

## Product Purpose

Layer by Layer is an interactive visual field guide that demystifies how digital software becomes fabricated silicon and passes tape-out signoff. Success means an engineer who has never run EDA tools can manipulate real physics and real silicon geometry to build deep, durable mental models rather than memorizing textbook formulas, and can then read a real netlist, constraint file, or timing report and know what it is for.

## Positioning

Every signoff chapter is backed by real open-source SkyWater SKY130 silicon artifacts (OpenROAD, OpenSTA, OpenRCX, PDNSim, `ngspice`, Yosys) alongside live, interactive 2D/3D physical simulations built directly in the browser, with explicit provenance distinguishing Flow Output, Physics Simulation, and Educational Model.

## Operating Context

Vite + React + TypeScript + Three.js + Tailwind CSS static web application served locally or statically deployed. Zero backend required; heavy EDA flows run offline in Docker and bake static JSON and binary glTF (`.glb`) payloads.

## Capabilities and Constraints

- Strictly public, open-source PDKs, designs, and tools (zero proprietary names, internal hosts, or confidential data).
- Every interactive artifact carries explicit provenance (`Flow Output`, `Physics Simulation`, or `Educational Model`).
- Plain, complete English with semiconductor jargon spelled out clearly on first use.
- Never use the em dash character anywhere in copy, docs, UI labels, or comments (use plain hyphens, colons, commas, or parentheses).
- All dependencies installed strictly inside the project repository (never globally).
- Domain vocabulary governed by `CONTEXT.md`.
- Level: high-level but professional and technical, for engineers rather than students. Intuition and real numbers first; a formula appears only where engineers use it day to day, without derivations.
- Labs stay on the open 130 nm SKY130 process. Content about modern processes and very large chips is built from public material only and labelled as such; nothing employer-specific or confidential appears anywhere.
- Desktop first. Phone layouts are out of scope until the course is published.
- Before any public release: review by a practicing chip designer, and every claim marked unverified is checked or removed.

## Brand Commitments

- Name: **Layer by Layer**.
- Voice: Calm, lucid, rigorous engineering guide written for curious builders; never salesy, gamified, or condescending.
- Visual system locked in `DESIGN.md` and `src/design-system/`: bright cool-sage drafting surface, crisp ink-outlined tactile cards, and pastel semiconductor layer semantics.

## Evidence on Hand

- Baked SKY130 artifacts in `public/data/{micro_pipe,gcd,riscv32i}/` and `public/models/{micro_pipe,gcd,riscv32i}.glb`.
- Real `ngspice-36` RC wire and crosstalk sweeps in `public/data/physics/spice_sweeps.json`.
- Real Yosys formal LEC proofs in `public/data/lec/yosys_proof.json`.
- Committed baseline app on `main` (`94d4854`) with Lifecycle Map, 7 signoff/extraction chapters, and 2D/3D Silicon Explorer.

## Product Principles

1. Show the physics directly: interactive manipulation beats static diagrams and walls of prose.
2. Honest provenance always: distinguish real silicon flow outputs, SPICE physics, and educational models clearly.
3. One concept per focus: earn attention through spatial clarity and calm pacing, never visual clutter.
4. Real-world grounding: every equation connects to physical dimensions, voltages, and real foundry geometry.
5. One page, one question, one lab: pages stay short, and every page of every topic shares the same shell.
6. Teach the working day, not the textbook: every topic carries three fixed elements.
   - The files: the real file the stage produces, explained field by field.
   - What depends on this: what must rerun downstream when the stage changes.
   - Words you will hear: the working vocabulary, each term tied to something the reader just manipulated.
7. Computer architecture appears only as far as implementation needs it: registers, the logic between them, the clock, and a design as a hierarchy of blocks.

## Course Outline

The outline lives in `src/data/course.ts` (parts, topics, written pages, planned pages) and is the single source for the home page index and the Topics menu. The Topics menu lists the parts on the left and, for the selected part, every topic with its pages as direct links; parts switch on click, never on hover. Gates & Standard Cells is written (five pages: gates from pairs, the flip-flop, setup and hold, inside a standard cell, the library files) and is the reference for how the three fixed elements appear on a topic's last page. Specification & RTL is written (four pages: registers and logic, a processor core, reading Verilog, constraints); its second page is the computer architecture refresher, and its labs replay Icarus Verilog simulations of the unmodified RTL of the course designs. Logic Synthesis is written (three pages: synthesis paused at five steps, mapping to library cells, reading a gate netlist); its first lab re-runs the flow's own synthesis recipe with pauses and is checked against the flow's report, and its second compares circuits that the flow's synthesis wrote. Floorplan & Power Grid, the first of the four Implementation topics, is written (three pages: die, rows, and pins; the power grid; reading a DEF); both of its labs draw the floorplan DEF files of the course designs to scale. Placement & Optimization is written (three pages: from a heap to rows, resizing and buffering, reading the logs); its first lab shows the flow's placement at four moments, two of them from re-running the flow's own command and stopping it early, and its second times small circuits with the flow's timing engine. Clock Tree is written (three pages: why a tree, skew and insertion delay, reading the reports); its labs draw the clock tree the flow built on the real placement and plot the arrival time of the clock edge at every flip-flop as OpenSTA computes it. Routing, the last Implementation topic, is written (three pages: global routing and congestion, detailed routing and vias, reading the routed layout); its first lab draws the tiles of the global router with the track counts stored in the flow's database, and its second follows one net of each design from its corridor to the wires and vias of the routed DEF. The Timing topic has three added pages (corners and modes, variation margins, the scene files); they time the finished layouts with the slow, typical and fast SKY130 libraries in the open-source timer, with derates chosen for the course and labelled as such. Late Fixes, the last Signoff topic, is written (three pages: change orders, timing repair, reruns and files); it tightens the clock of a finished layout by a period chosen for the course and labelled as such, lets the open-source timer write a two-line change list, applies it in the place and route tool, and compares the layouts, parasitics and timing before and after. It also shows the same scripts failing to help on a design with larger violations. Building a Big Chip from Blocks, the first topic of Scale & the Leading Edge, is written (four pages: blocks, memories and macros, budgets, handoff files); it writes the abstract and the timing model of the finished processor core with the open-source tools, compares an OpenRAM memory macro with the same memory synthesized from flip-flops (synthesized only, with its placed area labelled as an estimate), and re-times the paths across the pins of two finished designs for several shares of the clock period. Modern Transistors & Manufacturing Rules is written (four pages: fins, scaling, rules, the technology file); it puts gcd through the open-source flow on SKY130 and on ASAP7, a predictive 7 nm kit from Arizona State University and Arm that no factory makes and that every page labels as such, times both layouts with a typical library, and compares one NAND cell, the routed wires and one wiring layer of the two technology files. Its transistor cross-sections are an Educational Model and not to scale. Low-Power Techniques is written (four pages: clock gating, power gating and multiple supplies, fast or low-leakage cells, the power files); it builds the processor core with and without clock gating, places a small design whose power intent makes one block switchable, simulates one inverter at eight supply voltages, and builds gcd on ASAP7 from three threshold flavours. Its limits are stated on the pages: power figures use the timer's default activity and say so, the public SKY130 library has no power switch or retention cell so the switchable design stops at placement with real isolation cells only, and ASAP7 is labelled as a predictive kit. Design for Test is written (four pages: why every chip is tested, scan chains, what test adds to area and timing, the scan files); it builds gcd and the processor core with scan through the place and route tool's own commands and traces the chains in the layouts, and it counts stuck-at faults with a simulator written for the course (`eda/scripts/fault_sim.py`) and an open-source solver. Its limits are stated on the pages: the fault figures are labelled as the course's own model, know nothing about timing, and compare scan with random values on the pins and not with a written test program; on both course designs that test through the pins does well early, and the pages say so. Tapeout & Fabrication is written (four pages: stream-out, masks, wafer to package, the files of stream-out); its first lab and its last page read the layout stream that the flow wrote for gcd, record by record and shape by shape, and its other two labs are labelled models: a blur with a threshold in place of the optics of a real machine, and the simplest yield formula. The Design Flow has a second page, who does what: a labelled model of the teams on a chip project, what each receives and produces, and what a new release from each sets off, with three handoff problems that the course's own builds ran into. Every planned page of the outline is now written.
