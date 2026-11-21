# ADR-0001: Bake Offline EDA Outputs and SPICE Sweeps Instead of In-Browser WASM Simulators

**Status**: Accepted

**Decision**: In v1, all heavy Electronic Design Automation (EDA) runs (OpenROAD, OpenSTA, OpenRCX, PDNSim, Magic, KLayout, Netgen, Yosys) and `ngspice` parameter sweeps run offline in pinned Docker containers and are baked into compact static JSON and glTF payloads, rather than shipping WebAssembly runtimes (YoWASP Yosys or `ngspice` WASM) in the browser. Although the original brief suggested live WASM widgets, baking offline guarantees instant 60fps interactivity, zero browser isolation-header (`COOP`/`COEP`) deployment friction, and clean open-source licensing on a static site, at the trade-off of limiting v1 widgets to precomputed specimens and parameter grids rather than arbitrary user-typed Verilog or SPICE netlists.
