# Domain Glossary

Canonical terms for the Layer by Layer project.

## Flow Stage

A sequential phase in the digital chip implementation lifecycle that transforms or freezes the design between specification and tapeout (for example synthesis, floorplanning, placement, clock tree synthesis, routing, and signoff).

## Signoff Domain

A verification discipline that answers a specific correctness, electrical, or manufacturing safety question before tapeout (timing, noise, power, reliability, physical verification, and logical equivalence). Earlier flow stages often run fast approximations of these checks; formal signoff is the final gate.

## Parasitic Extraction

The modeling step that translates physical transistor and metal geometry into an electrical resistance-capacitance (RC) network feeding electrical signoff domains, rather than a pass/fail check of its own. Short form: **Extraction**.

## Physical Verification

The signoff domain that checks manufactured geometry and connectivity rules against foundry requirements, including Design Rule Check (DRC), Layout Versus Schematic (LVS), and antenna checks.

_Avoid_: layout verification (reserve "layout" for the physical geometry itself).

## Layout

The physical geometric representation of standard cells, transistors, and metal and via interconnect layers (for example in DEF or GDSII files), distinct from the verification checks run on it.

## Logical Equivalence Checking (LEC)

The signoff domain that mathematically proves two logic representations (for example RTL and a post-synthesis or post-routing gate netlist) implement the same Boolean function.

_Avoid_: formal equivalence checking (use Logical Equivalence Checking or LEC consistently).

## Micro-Circuit

A custom sequential circuit of roughly 15 to 30 standard cells run through the full SKY130 implementation flow so every gate, flip-flop, pin, and routed wire can be inspected directly without clutter.

## Reference Block

A medium digital block (`gcd`, roughly 400 to 600 standard cells from OpenROAD-flow-scripts) run through the SKY130 flow to demonstrate floorplanning, cell rows, clock trees, routing tracks, and power-grid IR drop.

_Avoid_: macro (in chip design, a macro is a pre-hardened black-box block such as an SRAM or PLL).

## Core Block

A larger real digital block (roughly 2,000 to 10,000 standard cells from OpenROAD-flow-scripts on SKY130) used for chip-scale 2D and 3D layout exploration, deep clock trees, congestion, and power-grid realism.

_Avoid_: macro (reserve macro for pre-hardened black-box IP blocks).

## Flow Output

Data provenance label for values or geometry produced directly by running the open-source SKY130 EDA flow (OpenROAD, OpenSTA, OpenRCX, PDNSim, Magic, KLayout, Netgen, or Yosys) on a specimen.

## Physics Simulation

Data provenance label for waveforms or electrical metrics computed by running `ngspice` against SKY130 transistor models and extracted parasitic values.

## Educational Model

Data provenance label for a simplified interactive grid or textbook analytical formula (such as Black's equation for electromigration) used where no open-source signoff tool exists or where simplification makes the mechanism clearer.
