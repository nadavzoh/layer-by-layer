#!/usr/bin/env python3
"""
Run real ngspice simulations of SKY130 standard cells at the transistor level
and bake the results into public/data/physics/gate_sweeps.json.

Cells simulated (sky130_fd_sc_hd, typical corner, 1.8 V, 25 C):
  inv_1, nand2_1, nor2_1   static states, leakage, and every single-input transition
  dfxtp_1                  a clocked waveform, and a sweep of the data edge across
                           the clock edge that exposes the setup / hold window

Transistor netlists come from the CDL file shipped with the OpenROAD flow
platform (the same file the flow uses for layout-versus-schematic checks):
  docker run --rm -v "$(pwd)/eda/work/pdk:/out" openroad/orfs:26Q4-529-gf5504444e \
      cp /OpenROAD-flow-scripts/flow/platforms/sky130hd/cdl/sky130hd.cdl /out/

The CDL lists each transistor's width and length but no wiring parasitics, and
source / drain areas are estimated from the drawn diffusion extension. Results
are therefore somewhat faster than the library's own characterization, which
includes the extracted wiring inside each cell. Loads and input edges are
chosen on the Liberty table grid so the two can be compared directly.

Invoked inside the Docker image built from eda/docker/Dockerfile.ngspice:
  docker run --rm -v "$(pwd):/repo" layer-by-layer-ngspice \
      python3 /repo/eda/scripts/run_gate_sweeps.py

The full run takes about a quarter of an hour, because every ngspice run reloads
the SKY130 models. Add `--only story,hold` (any of gates, story, window, hold) to
re-run just those parts and keep the rest of the existing output file.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from liberty_lite import CellNetlist, cell_block, interpolate, parse_group, read_cdl_cell, read_table  # noqa: E402
from run_mosfet_sweeps import MODEL_LIB, REPO_ROOT, VDD, crossing, ngspice_version, run_deck, sig  # noqa: E402

PDK_DIR = REPO_ROOT / "eda" / "work" / "pdk"
CDL_PATH = PDK_DIR / "sky130hd.cdl"
LIB_PATH = PDK_DIR / "sky130_fd_sc_hd__tt_025C_1v80.lib"
OUT_PATH = REPO_ROOT / "public" / "data" / "physics" / "gate_sweeps.json"

PREFIX = "sky130_fd_sc_hd__"
TEMP_C = 25
DIFF_EXT_UM = 0.265          # drawn source / drain extension beyond the gate (the CDL "sa" value)
SLEW_NS = 0.0531329          # Liberty input-transition grid point (20% to 80%)
RAMP_NS = SLEW_NS / 0.6      # full 0% to 100% ramp that has that 20% to 80% slew
GATE_LOAD_PF = 0.0091278680  # Liberty load grid point of the *_1 gates
HALF = VDD / 2

POWER_NODES = {"VGND": "0", "VNB": "0", "VPWR": "vdd", "VPB": "vdd"}


def node(name: str) -> str:
    return POWER_NODES.get(name, name.lower())


def devices_spice(cell: CellNetlist) -> str:
    """Top-level SPICE instances for one cell, with power pins tied to vdd / ground."""
    lines = []
    for d in cell.devices:
        area = d.width_um * DIFF_EXT_UM
        perim = d.width_um + 2 * DIFF_EXT_UM
        lines.append(
            f"X{d.name} {node(d.drain)} {node(d.gate)} {node(d.source)} {node(d.body)} "
            f"sky130_fd_pr__{d.model} w={d.width_um} l={d.length_um} m={d.fingers} "
            f"ad={area:.4f} as={area:.4f} pd={perim:.3f} ps={perim:.3f}"
        )
    return "\n".join(lines)


def header(title: str) -> str:
    return f"""* {title}
.lib "{MODEL_LIB}" tt
.temp {TEMP_C}
.option gmin=1e-15
Vdd vdd 0 {VDD}
"""


def ramp(name: str, net: str, v0: float, v1: float, t_mid_ns: float, ramp_ns: float = RAMP_NS) -> str:
    """A voltage source that crosses 50% at t_mid_ns."""
    t0 = t_mid_ns - ramp_ns / 2
    return f"V{name} {net} 0 PWL(0 {v0} {t0:.5f}n {v0} {t0 + ramp_ns:.5f}n {v1})"


# --------------------------------------------------------------------------- #
# Combinational gates
# --------------------------------------------------------------------------- #


def liberty_cell(lib_text: str, cell: str):
    return parse_group(cell_block(lib_text, PREFIX + cell))


def liberty_leakage_pa(lib_cell, state: dict[str, int]) -> float | None:
    """Liberty state-dependent leakage, converted from nW at 1.8 V to pA."""
    want = {("" if v else "!") + k for k, v in state.items()}
    for g in lib_cell.find("leakage_power"):
        terms = set(g.attrs.get("when", "").replace(" ", "").split("&"))
        if terms == want:
            return sig(float(g.attrs["value"]) / VDD * 1000)
    return None


def liberty_arc(lib_cell, out_pin: str, in_pin: str):
    pin = next(p for p in lib_cell.find("pin") if p.args == [out_pin])
    return next(t for t in pin.find("timing") if t.attrs.get("related_pin") == in_pin)


def simulate_gate(cell_name: str, inputs: list[str], internal: list[str], lib_text: str) -> dict:
    cell = read_cdl_cell(CDL_PATH, PREFIX + cell_name)
    lib_cell = liberty_cell(lib_text, cell_name)
    body = devices_spice(cell)
    n_in = len(inputs)
    states = [{name: (code >> (n_in - 1 - i)) & 1 for i, name in enumerate(inputs)} for code in range(2 ** n_in)]

    # Static operating point of every input combination
    probes = " ".join(["v(y)", "i(Vdd)"] + [f"v({n.lower()})" for n in internal])
    ctrl = []
    for idx, st in enumerate(states):
        for name in inputs:
            ctrl.append(f"alter V{name} dc = {st[name] * VDD}")
        ctrl += ["op", f"wrdata __DIR__/s{idx}.dat {probes}"]
    deck = header(f"{cell.name} static states") + body + "\n"
    deck += "".join(f"V{name} {name.lower()} 0 0\n" for name in inputs)
    deck += ".control\n" + "\n".join(ctrl) + "\n.endc\n.end\n"
    out = run_deck(deck, [f"s{i}.dat" for i in range(len(states))])

    static = []
    for idx, st in enumerate(states):
        row = out[f"s{idx}.dat"][0]
        # wrdata writes (scale, value) pairs; with `op` the scale column repeats the first value
        vals = row[1::2]
        static.append(
            {
                "inputs": st,
                "outV": round(vals[0], 4),
                "leakagePa": sig(abs(vals[1]) * 1e12),
                "libertyLeakagePa": liberty_leakage_pa(lib_cell, st),
                "internalV": {n: round(vals[2 + i], 4) for i, n in enumerate(internal)},
            }
        )

    # Every single-input transition, into the Liberty grid load
    t_edge = 0.15
    t_stop = 0.9
    transitions = []
    for st in states:
        for name in inputs:
            after = dict(st, **{name: 1 - st[name]})
            srcs = []
            for other in inputs:
                if other == name:
                    srcs.append(ramp(other, other.lower(), st[other] * VDD, after[other] * VDD, t_edge))
                else:
                    srcs.append(f"V{other} {other.lower()} 0 {st[other] * VDD}")
            tran = header(f"{cell.name}: {name} {st[name]} to {after[name]}") + body + "\n" + "\n".join(srcs)
            tran += f"\nCl y 0 {GATE_LOAD_PF}p\n.control\ntran 0.001n {t_stop}n\n"
            tran += f"wrdata __DIR__/t.dat v({name.lower()}) v(y)\n.endc\n.end\n"
            rows = run_deck(tran, ["t.dat"])["t.dat"]
            t_ns = [r[0] * 1e9 for r in rows]
            v_in = [r[1] for r in rows]
            v_out = [r[3] for r in rows]
            t_in = crossing(t_ns, v_in, HALF)
            t_out = crossing(t_ns, v_out, HALF)
            switched = (v_out[0] > HALF) != (v_out[-1] > HALF)
            delay = (t_out - t_in) * 1000 if (switched and t_in is not None and t_out is not None) else None

            liberty_ps = None
            if switched:
                arc = liberty_arc(lib_cell, "Y", name)
                table = read_table(arc.first("cell_rise" if v_out[-1] > HALF else "cell_fall"))
                if table:
                    liberty_ps = round(interpolate(table, SLEW_NS, GATE_LOAD_PF) * 1000, 1)

            stride = max(1, len(t_ns) // 150)
            transitions.append(
                {
                    "from": st,
                    "to": after,
                    "pin": name,
                    "outputSwitches": switched,
                    "delayPs": round(delay, 1) if delay is not None else None,
                    "libertyDelayPs": liberty_ps,
                    "tPs": [round(t * 1000, 1) for t in t_ns[::stride]],
                    "vIn": [round(v, 3) for v in v_in[::stride]],
                    "vOut": [round(v, 3) for v in v_out[::stride]],
                }
            )

    return {
        "cell": cell.name,
        "inputs": inputs,
        "internalNodes": internal,
        "devices": [
            {
                "name": d.name,
                "type": "pmos" if d.model.startswith("pfet") else "nmos",
                "model": f"sky130_fd_pr__{d.model}",
                "gate": d.gate,
                "drain": d.drain,
                "source": d.source,
                "widthUm": d.width_um,
                "lengthUm": d.length_um,
                "fingers": d.fingers,
            }
            for d in cell.devices
        ],
        "static": static,
        "transitions": transitions,
    }


# --------------------------------------------------------------------------- #
# Flip-flop
# --------------------------------------------------------------------------- #

FF_CELL = "dfxtp_1"
FF_LOAD_PF = 0.0090016200   # Liberty load grid point of dfxtp_1
FF_SLEW_NS = 0.01           # Liberty constraint-table grid point for both CLK and D
FF_RAMP_NS = FF_SLEW_NS / 0.6


def clock_source(period_ns: float, first_rise_ns: float, ramp_ns: float = FF_RAMP_NS) -> str:
    high = period_ns / 2 - ramp_ns
    return f"Vclk clk 0 PULSE(0 {VDD} {first_rise_ns - ramp_ns / 2:.5f}n {ramp_ns:.5f}n {ramp_ns:.5f}n {high:.5f}n {period_ns}n)"


def pwl_source(name: str, net: str, v_init: float, edges: list[tuple[float, float]], ramp_ns: float) -> str:
    """edges: (time of the 50% crossing in ns, new level in volts)."""
    pts = [f"0 {v_init}"]
    level = v_init
    for t_mid, new in edges:
        pts.append(f"{t_mid - ramp_ns / 2:.5f}n {level}")
        pts.append(f"{t_mid + ramp_ns / 2:.5f}n {new}")
        level = new
    return f"V{name} {net} 0 PWL({' '.join(pts)})"


def simulate_flop_story(body: str) -> dict:
    """Four clock cycles with data edges placed in both clock phases.

    One extra cycle runs first with the data low, so the displayed window
    starts from a known stored 0 instead of the arbitrary power-up state.
    """
    period = 1.6
    prime = period                      # simulated time hidden before the displayed window
    first_rise = 0.8
    edges = [(0.30, VDD), (1.20, 0.0), (2.70, VDD), (3.00, 0.0), (3.50, VDD), (4.40, 0.0), (5.00, VDD)]
    t_stop = 6.4
    deck = header(f"{PREFIX}{FF_CELL} clocked waveform") + body + "\n"
    deck += clock_source(period, first_rise) + "\n"
    deck += pwl_source("d", "d", 0.0, [(t + prime, v) for t, v in edges], RAMP_NS) + "\n"
    deck += f"Cl q 0 {FF_LOAD_PF}p\n.control\ntran 0.002n {t_stop + prime}n\n"
    deck += "wrdata __DIR__/w.dat v(clk) v(d) v(m1) v(s0) v(q)\n.endc\n.end\n"
    rows = run_deck(deck, ["w.dat"])["w.dat"]

    # Resample on a uniform 8 ps grid so the page can index by time directly
    step = 0.008
    n = int(round(t_stop / step)) + 1
    t_src = [r[0] * 1e9 - prime for r in rows]
    cols = {"clk": 1, "d": 3, "master": 5, "slave": 7, "q": 9}
    out: dict[str, list[float]] = {k: [] for k in cols}
    j = 0
    for i in range(n):
        t = i * step
        while j < len(t_src) - 2 and t_src[j + 1] < t:
            j += 1
        span = t_src[j + 1] - t_src[j] or 1e-12
        f = min(1.0, max(0.0, (t - t_src[j]) / span))
        for key, col in cols.items():
            out[key].append(round(rows[j][col] + (rows[j + 1][col] - rows[j][col]) * f, 3))
    rising = [first_rise + k * period for k in range(int((t_stop - first_rise) / period) + 1)]
    return {
        "periodNs": period,
        "stepNs": step,
        "stopNs": t_stop,
        "risingEdgesNs": [round(t, 3) for t in rising],
        "dataEdgesNs": [{"tNs": t, "to": 1 if v > 0 else 0} for t, v in edges],
        "signals": out,
    }


def flop_capture_run(body: str, offset_ps: float, rising: bool) -> dict:
    """One capture attempt: the data edge crosses 50% at offset_ps relative to the clock edge."""
    period = 2.0
    first_rise = 1.0
    t_clk = first_rise + period          # the edge under test
    old = 0.0 if rising else VDD
    new = VDD if rising else 0.0
    t_data = t_clk + offset_ps / 1000
    deck = header(f"{PREFIX}{FF_CELL} capture, data edge {offset_ps:+.0f} ps from clock") + body + "\n"
    deck += clock_source(period, first_rise) + "\n" + pwl_source("d", "d", old, [(t_data, new)], FF_RAMP_NS) + "\n"
    deck += f"Cl q 0 {FF_LOAD_PF}p\n.control\ntran 0.001n {t_clk + 0.95:.3f}n\n"
    deck += "wrdata __DIR__/c.dat v(clk) v(d) v(m1) v(q)\n.endc\n.end\n"
    rows = run_deck(deck, ["c.dat"])["c.dat"]
    t_ns = [r[0] * 1e9 for r in rows]
    q = [r[7] for r in rows]
    start = next(i for i, t in enumerate(t_ns) if t >= t_clk - 0.05)
    captured = (q[-1] > HALF) == rising
    t_q = crossing(t_ns[start:], q[start:], HALF) if captured else None
    delay = (t_q - t_clk) * 1000 if t_q is not None else None

    # Window around the edge on a uniform 8 ps grid, in volts * 100 to keep the file small
    w0, w1, step = t_clk - 0.36, t_clk + 0.76, 0.008
    n = int(round((w1 - w0) / step)) + 1
    j = 0
    master: list[int] = []
    q_out: list[int] = []
    for i in range(n):
        t = w0 + i * step
        while j < len(t_ns) - 2 and t_ns[j + 1] < t:
            j += 1
        span = t_ns[j + 1] - t_ns[j] or 1e-12
        f = min(1.0, max(0.0, (t - t_ns[j]) / span))
        master.append(int(round((rows[j][5] + (rows[j + 1][5] - rows[j][5]) * f) * 100)))
        q_out.append(int(round((rows[j][7] + (rows[j + 1][7] - rows[j][7]) * f) * 100)))
    return {
        "offsetPs": round(offset_ps, 1),
        "captured": captured,
        "clkToQPs": round(delay, 1) if delay is not None else None,
        "masterCv": master,
        "qCv": q_out,
    }


def flop_hold_run(body: str, offset_ps: float, rising: bool) -> dict:
    """The library's hold experiment: the flop must capture the OLD value while the data edge arrives.

    The flop first stores the opposite of the old value, so a correct capture makes Q switch
    and its clock-to-Q delay can be measured.
    """
    period = 2.0
    first_rise = 1.0
    t_clk = first_rise + period
    old = 0.0 if rising else VDD
    new = VDD if rising else 0.0
    t_data = t_clk + offset_ps / 1000
    deck = header(f"{PREFIX}{FF_CELL} hold, data edge {offset_ps:+.0f} ps from clock") + body + "\n"
    deck += clock_source(period, first_rise) + "\n"
    deck += pwl_source("d", "d", new, [(first_rise + 0.5, old), (t_data, new)], FF_RAMP_NS) + "\n"
    deck += f"Cl q 0 {FF_LOAD_PF}p\n.control\ntran 0.001n {t_clk + 0.95:.3f}n\n"
    deck += "wrdata __DIR__/h.dat v(q)\n.endc\n.end\n"
    rows = run_deck(deck, ["h.dat"])["h.dat"]
    t_ns = [r[0] * 1e9 for r in rows]
    q = [r[1] for r in rows]
    start = next(i for i, t in enumerate(t_ns) if t >= t_clk - 0.05)
    kept_old = (q[-1] > HALF) != rising
    t_q = crossing(t_ns[start:], q[start:], HALF) if kept_old else None
    return {
        "offsetPs": round(offset_ps, 1),
        "capturedOld": kept_old,
        "clkToQPs": round((t_q - t_clk) * 1000, 1) if t_q is not None else None,
    }


def simulate_flop_hold(body: str, boundary_ps: float, rising: bool) -> dict:
    offsets = [round(boundary_ps - 5 + 2.5 * k, 1) for k in range(0, 23)] + [200.0]
    runs = [flop_hold_run(body, o, rising) for o in offsets]
    nominal = runs[-1]["clkToQPs"]
    hold_ps = None
    for r in reversed(runs):
        if r["clkToQPs"] is not None and nominal is not None and r["clkToQPs"] <= nominal * 1.1:
            hold_ps = r["offsetPs"]
        else:
            break
    return {"nominalClkToQPs": nominal, "measuredHoldPs": hold_ps, "runs": runs}


def simulate_flop_window(body: str, lib_cell, rising: bool) -> dict:
    coarse = [float(o) for o in range(-300, 201, 25)]
    runs = {o: flop_capture_run(body, o, rising) for o in coarse}
    ordered = sorted(runs)
    last_pass = max(o for o in ordered if runs[o]["captured"])
    first_fail = min(o for o in ordered if not runs[o]["captured"])
    # Refine around the boundary, where clock-to-Q stretches before the capture fails
    for o in [last_pass - 20 + 2.5 * k for k in range(0, int((first_fail - last_pass + 30) / 2.5) + 1)]:
        o = round(o, 1)
        if o not in runs:
            runs[o] = flop_capture_run(body, o, rising)
    ordered = sorted(runs)
    nominal = runs[ordered[0]]["clkToQPs"]

    # Latest arrival whose clock-to-Q is within 10% of nominal: the criterion the library uses
    setup_ps = None
    for o in ordered:
        d = runs[o]["clkToQPs"]
        if d is not None and nominal is not None and d <= nominal * 1.1:
            setup_ps = -o
        else:
            break
    last_capture = max(o for o in ordered if runs[o]["captured"])

    d_pin = next(p for p in lib_cell.find("pin") if p.args == ["D"])
    kind = "rise_constraint" if rising else "fall_constraint"

    def constraint(timing_type: str) -> float | None:
        for t in d_pin.find("timing"):
            if t.attrs.get("timing_type") == timing_type:
                table = read_table(t.first(kind))
                if table:
                    return round(interpolate(table, FF_SLEW_NS, FF_SLEW_NS) * 1000, 1)
        return None

    q_arc = liberty_arc(lib_cell, "Q", "CLK")
    table = read_table(q_arc.first("cell_rise" if rising else "cell_fall"))
    return {
        "dataEdge": "rising" if rising else "falling",
        "nominalClkToQPs": nominal,
        "measuredSetupPs": round(setup_ps, 1) if setup_ps is not None else None,
        "lastCapturedOffsetPs": last_capture,
        "libertySetupPs": constraint("setup_rising"),
        "libertyHoldPs": constraint("hold_rising"),
        "libertyClkToQPs": round(interpolate(table, FF_SLEW_NS, FF_LOAD_PF) * 1000, 1) if table else None,
        "runs": [runs[o] for o in ordered],
    }


def flop_context(lib_text: str):
    cell = read_cdl_cell(CDL_PATH, PREFIX + FF_CELL)
    return cell, liberty_cell(lib_text, FF_CELL), devices_spice(cell)


def simulate_flop(lib_text: str, sections: set[str], previous: dict | None) -> dict:
    cell, lib_cell, body = flop_context(lib_text)
    period, first_rise = 2.0, 1.0
    flop = dict(previous or {})
    flop.update(
        {
            "cell": cell.name,
            "transistorCount": len(cell.devices),
            "loadCapFf": round(FF_LOAD_PF * 1000, 2),
            "edgeSlewPs": FF_SLEW_NS * 1000,
        }
    )
    if "story" in sections or "story" not in flop:
        flop["story"] = simulate_flop_story(body)
    if "window" in sections or "window" not in flop:
        flop["window"] = {
            "startPs": -360,
            "stepPs": 8,
            "clockEdgeRampPs": round(FF_RAMP_NS * 1000, 2),
            "dataEdgeRampPs": round(FF_RAMP_NS * 1000, 2),
            "clockFallPs": round((period / 2) * 1000, 1),
            "testEdgeNs": first_rise + period,
            "rising": simulate_flop_window(body, lib_cell, True),
            "falling": simulate_flop_window(body, lib_cell, False),
        }
    if "hold" in sections or "hold" not in flop["window"]["rising"]:
        for key, rising in (("rising", True), ("falling", False)):
            win = flop["window"][key]
            win["hold"] = simulate_flop_hold(body, win["lastCapturedOffsetPs"], rising)
    return flop


def main() -> None:
    for path in (MODEL_LIB, CDL_PATH, LIB_PATH):
        if not path.exists():
            raise SystemExit(f"Missing {path}. See the header of this script.")
    # Optional: --only gates,story,window,hold re-runs just those parts and keeps the rest of the file
    all_sections = {"gates", "story", "window", "hold"}
    sections = set(all_sections)
    if "--only" in sys.argv:
        sections = set(sys.argv[sys.argv.index("--only") + 1].split(","))
        if not sections <= all_sections:
            raise SystemExit(f"--only accepts a comma-separated subset of {sorted(all_sections)}")
    previous = json.loads(OUT_PATH.read_text(encoding="utf-8")) if OUT_PATH.exists() and sections != all_sections else {}

    lib_text = LIB_PATH.read_text(encoding="utf-8")
    gates = previous.get("gates")
    if "gates" in sections or not gates:
        gates = {
            "inv": simulate_gate("inv_1", ["A"], [], lib_text),
            "nand2": simulate_gate("nand2_1", ["A", "B"], ["sndA"], lib_text),
            "nor2": simulate_gate("nor2_1", ["A", "B"], ["sndPA"], lib_text),
        }
    data = {
        "simulator": ngspice_version(),
        "pdkReference": f"SkyWater SKY130 sky130_fd_pr device models (BSIM4), typical corner tt, {TEMP_C} C",
        "netlistSource": "sky130_fd_sc_hd CDL transistor netlists from the OpenROAD flow sky130hd platform",
        "vddV": VDD,
        "inputSlewPs": round(SLEW_NS * 1000, 2),
        "loadCapFf": round(GATE_LOAD_PF * 1000, 2),
        "gates": gates,
        "flop": simulate_flop(lib_text, sections, previous.get("flop")),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")
    for key, gate in data["gates"].items():
        print(f"  {key}:")
        for s in gate["static"]:
            print(f"    {s['inputs']} out={s['outV']} V leak={s['leakagePa']} pA (liberty {s['libertyLeakagePa']}) {s['internalV']}")
        for t in gate["transitions"]:
            if t["outputSwitches"]:
                print(f"    {t['pin']} {t['from']} -> {t['to']}: {t['delayPs']} ps (liberty {t['libertyDelayPs']})")
    for key in ("rising", "falling"):
        w = data["flop"]["window"][key]
        print(f"  flop {key}: clk-to-Q {w['nominalClkToQPs']} ps (liberty {w['libertyClkToQPs']}), "
              f"setup {w['measuredSetupPs']} ps (liberty {w['libertySetupPs']}), "
              f"capture boundary {w['lastCapturedOffsetPs']} ps, "
              f"hold {w['hold']['measuredHoldPs']} ps (liberty {w['libertyHoldPs']}), runs={len(w['runs'])}")
        print("    setup sweep " + " ".join(f"{r['offsetPs']:+.0f}:{r['clkToQPs']}" for r in w["runs"]))
        print("    hold sweep  " + " ".join(f"{r['offsetPs']:+.0f}:{r['clkToQPs']}" for r in w["hold"]["runs"]))


if __name__ == "__main__":
    main()
