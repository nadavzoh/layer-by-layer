# Licenses & Open-Source Attribution

Layer by Layer uses strictly public, open-source chip designs, Process Design Kits (PDKs), Electronic Design Automation (EDA) tools, and web libraries. No proprietary company data, tools, or process parameters are included.

## Bundled Chip Data & PDK Sources

| Asset | Source Project | License | How It Is Used |
| --- | --- | --- | --- |
| SkyWater SKY130 PDK (`sky130_fd_sc_hd`) | Google / SkyWater Technology Foundry (`skywater-pdk`) | Apache-2.0 | Standard-cell geometry, metal stack dimensions, Liberty timing tables, and SPICE device models used offline to generate baked visualization payloads. |
| `micro_pipe` (`Micro-Circuit`) | Authored in this repository (`eda/designs/micro_pipe/`) | MIT | Original ~25-cell 2-stage sequential Verilog circuit for microscopic inspection. |
| `gcd` (`Reference Block`) | OpenROAD-flow-scripts (`The-OpenROAD-Project/OpenROAD-flow-scripts`) | BSD-3-Clause | Open-source Greatest Common Divisor benchmark design compiled through SKY130. |
| `riscv32i` (`Core Block`) | OpenROAD-flow-scripts (`The-OpenROAD-Project/OpenROAD-flow-scripts`, 32-bit RISC-V core) | Apache-2.0 | Larger built-in open-source `sky130hd` digital block (5,527 standard cells) for macroscopic layout, clock tree, and power-grid views. |

## Offline EDA Tooling (Not Bundled in Browser)

- **OpenROAD / OpenROAD-flow-scripts** (OpenROAD, OpenSTA, OpenRCX, PDNSim) - BSD-3-Clause
- **Yosys** - ISC
- **KLayout** - GPL-2.0+ (run offline in Docker to export/inspect layout; no GPL code is linked into the web bundle)
- **gdstk** - BSL-1.0 (run offline in Python `.venv` to parse GDSII and bake JSON/glTF geometry)
- **python-sat** with the **CaDiCaL** solver - MIT (run offline in Python `.venv` to work out test patterns for the Design for Test topic)
- **ngspice** - Modified BSD / mixed permissive historical licenses (run offline in Docker to precompute parameter-sweep waveforms; no ngspice binary is bundled)

## Frontend Libraries & Fonts

- **React & React Router** - MIT
- **Three.js** - MIT
- **ELK.js** - EPL-2.0
- **Lucide Icons** - ISC
- **Tailwind CSS** - MIT
- **Source Serif 4, IBM Plex Sans, JetBrains Mono** (`@fontsource`) - SIL Open Font License 1.1 (OFL-1.1)
