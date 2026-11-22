# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Software engineers learning digital chip design, semiconductor device physics, and physical signoff verification from first principles, one focused topic at a time, at a desktop workstation.

## Product Purpose

Layer by Layer is an interactive visual field guide that demystifies how digital software becomes fabricated silicon and passes tape-out signoff. Success means a software engineer who has never run EDA tools can manipulate real physics and real silicon geometry to build deep, durable mental models rather than memorizing textbook formulas.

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
