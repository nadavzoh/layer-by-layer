#!/usr/bin/env python3
"""
Simulate one SKY130 inverter at a range of supply voltages with ngspice and
bake the results into public/data/physics/supply_sweeps.json.

The circuit is a chain of sky130_fd_sc_hd__inv_1 cells in which every stage
drives four inverters: the next stage and three more that only act as load.
The third stage has a supply source of its own, so its delay, the energy it
draws for one rising and one falling output edge, and its leakage can each be
read for that one gate.

Transistor netlists come from the CDL file shipped with the OpenROAD flow
platform, and the device models from the SKY130 open PDK (typical corner,
25 C). The CDL has no wiring parasitics, so the gate is somewhat faster here
than in the library's own characterization.

Invoked inside the Docker image built from eda/docker/Dockerfile.ngspice:
  docker run --rm -v "$(pwd):/repo" layer-by-layer-ngspice \
      python3 /repo/eda/scripts/run_supply_sweeps.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from liberty_lite import read_cdl_cell  # noqa: E402
from run_mosfet_sweeps import MODEL_LIB, REPO_ROOT, crossing, ngspice_version, run_deck, sig  # noqa: E402

CDL_PATH = REPO_ROOT / "eda" / "work" / "pdk" / "sky130hd.cdl"
OUT_PATH = REPO_ROOT / "public" / "data" / "physics" / "supply_sweeps.json"

CELL = "sky130_fd_sc_hd__inv_1"
TEMP_C = 25
DIFF_EXT_UM = 0.265  # drawn source / drain extension beyond the gate (the CDL "sa" value)
SUPPLIES_V = [1.0, 1.1, 1.2, 1.35, 1.5, 1.65, 1.8, 1.95]
NOMINAL_V = 1.8
STAGES = 5
MEASURED = 3  # the stage with its own supply source
FANOUT = 4
HALF_PERIOD_NS = 40.0
EDGE_NS = 0.1
STEP_NS = 0.005


def inverter(cell, tag: str, a: str, y: str, supply: str) -> str:
    """One inverter of the chain as top-level SPICE instances."""
    nodes = {"A": a, "Y": y, "VPWR": supply, "VPB": supply, "VGND": "0", "VNB": "0"}
    lines = []
    for d in cell.devices:
        area = d.width_um * DIFF_EXT_UM
        perim = d.width_um + 2 * DIFF_EXT_UM
        lines.append(
            f"X{tag}{d.name} {nodes[d.drain]} {nodes[d.gate]} {nodes[d.source]} {nodes[d.body]} "
            f"sky130_fd_pr__{d.model} w={d.width_um} l={d.length_um} m={d.fingers} "
            f"ad={area:.4f} as={area:.4f} pd={perim:.3f} ps={perim:.3f}"
        )
    return "\n".join(lines)


def chain(cell) -> str:
    """STAGES inverters in a row, each loaded by FANOUT inverters."""
    parts = []
    for s in range(1, STAGES + 1):
        supply = "vm" if s == MEASURED else "vdd"
        parts.append(inverter(cell, f"s{s}", f"n{s - 1}", f"n{s}", supply))
        for k in range(1, FANOUT):
            parts.append(inverter(cell, f"s{s}l{k}", f"n{s}", f"l{s}_{k}", "vdd"))
    # The last stage also sees a full load, so that every stage is alike.
    parts.append(inverter(cell, "end", f"n{STAGES}", "lend", "vdd"))
    return "\n".join(parts)


def simulate(cell, vdd: float) -> dict:
    t_stop = 2 * HALF_PERIOD_NS + 10
    head = f"""* {CELL} chain at {vdd} V
.lib "{MODEL_LIB}" tt
.temp {TEMP_C}
.option gmin=1e-15
Vdd vdd 0 {vdd}
Vm vm 0 {vdd}
"""
    body = chain(cell)

    # One rising and one falling edge at the input of the chain.
    tran = (
        head
        + f"Vin n0 0 PULSE(0 {vdd} 5n {EDGE_NS}n {EDGE_NS}n {HALF_PERIOD_NS}n {2 * HALF_PERIOD_NS + 20}n)\n"
        + body
        + f"""
.control
tran {STEP_NS}n {t_stop}n
wrdata __DIR__/t.dat v(n{MEASURED - 1}) v(n{MEASURED}) i(Vm)
.endc
.end
"""
    )
    rows = run_deck(tran, ["t.dat"])["t.dat"]
    t = [r[0] for r in rows]
    vin = [r[1] for r in rows]
    vout = [r[3] for r in rows]
    cur = [-r[5] for r in rows]  # current drawn from the supply of the measured stage

    half = vdd / 2
    split = next(i for i, x in enumerate(t) if x >= 5e-9 + HALF_PERIOD_NS * 1e-9 / 2)
    delays = []
    for lo, hi in ((0, split), (split, len(t))):
        t_in = crossing(t[lo:hi], vin[lo:hi], half)
        t_out = crossing(t[lo:hi], vout[lo:hi], half)
        if t_in is None or t_out is None:
            raise RuntimeError(f"no edge found at {vdd} V")
        delays.append(t_out - t_in)

    # Static current with the output of the measured stage high, then low.
    static = (
        head
        + "Vin n0 0 0\n"
        + body
        + f"""
.control
op
wrdata __DIR__/lo.dat i(Vm) v(n{MEASURED})
alter Vin dc = {vdd}
op
wrdata __DIR__/hi.dat i(Vm) v(n{MEASURED})
.endc
.end
"""
    )
    out = run_deck(static, ["lo.dat", "hi.dat"])
    leak_a = [abs(out[name][0][1]) for name in ("lo.dat", "hi.dat")]
    leak_w = sum(leak_a) / 2 * vdd

    charge = sum((cur[i] + cur[i - 1]) / 2 * (t[i] - t[i - 1]) for i in range(1, len(t)))
    energy = charge * vdd - leak_w * (t[-1] - t[0])

    return {
        "supplyV": vdd,
        "delayPs": sig(sum(delays) / 2 * 1e12),
        "delayEdgesPs": [sig(d * 1e12) for d in delays],
        "energyFj": sig(energy * 1e15),
        "leakagePw": sig(leak_w * 1e12),
    }


def main() -> None:
    cell = read_cdl_cell(CDL_PATH, CELL)
    points = []
    for v in SUPPLIES_V:
        p = simulate(cell, v)
        points.append(p)
        print(f"  {v:.2f} V: delay {p['delayPs']} ps, energy {p['energyFj']} fJ, leakage {p['leakagePw']} pW")
    nominal = next(p for p in points if p["supplyV"] == NOMINAL_V)
    for p in points:
        p["delayRatio"] = sig(p["delayPs"] / nominal["delayPs"])
        p["energyRatio"] = sig(p["energyFj"] / nominal["energyFj"])
        p["leakageRatio"] = sig(p["leakagePw"] / nominal["leakagePw"])
    data = {
        "source": {
            "tool": ngspice_version(),
            "script": "eda/scripts/run_supply_sweeps.py",
            "models": "SKY130 open PDK device models, typical corner",
            "note": "Transistor netlist from the library's CDL file, without wiring parasitics.",
        },
        "cell": CELL,
        "temperatureC": TEMP_C,
        "nominalV": NOMINAL_V,
        "fanout": FANOUT,
        "devices": [
            {"model": d.model, "widthUm": d.width_um, "lengthUm": d.length_um} for d in cell.devices
        ],
        "points": points,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_PATH}")


if __name__ == "__main__":
    main()
