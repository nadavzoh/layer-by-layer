#!/usr/bin/env python3
"""
Bake the data behind the Low-Power Techniques topic into public/data/lowpower/design.json.

What it produces, and where each part comes from:
  gating   The riscv32i core of this course through the flow twice: as the flow builds
           it by default, and with INFER_CLKGATES=1, which lets synthesis put a clock
           gating cell in front of every group of flip-flops that share an enable.
           Power, timing and every flip-flop of both layouts (gating_power.tcl).
  domains  sleepy_top, a small wrapper around gcd written for this course, with a power
           intent file that makes gcd a block that can be switched off. The place and
           route tool reads the intent, adds isolation cells and a region, and places
           the design (power_domains.tcl). The flow stops at placement: the open library
           has no power switch cell.
  supply   One SKY130 inverter simulated at eight supply voltages (run_supply_sweeps.py,
           which writes public/data/physics/supply_sweeps.json; copied in here).
  vt       gcd on ASAP7 four times: with regular, low and super-low threshold cells, and
           with all three offered at once. Timed with typical libraries (process_timing.tcl).
           ASAP7 is a predictive kit that no factory makes.
  files    Verbatim, line-numbered excerpts for the annotated file viewer.

Flow runs are kept in eda/work/lowpower/ and are only repeated when missing. The run of
riscv32i with clock gating took about half an hour here.

Run from eda/scripts:
  python3 bake_low_power.py
"""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

from bake_late_fixes import OPENROAD, dump
from bake_processes import is_filler
from bake_rtl import EDA, ORFS_IMAGE, PUBLIC_DATA, WORK, docker, excerpt, find

FLOW = "/OpenROAD-flow-scripts/flow"
LOW = WORK / "lowpower"
OUT = LOW / "out"
UPF_OUT = LOW / "upf"
DESIGN_DIR = EDA / "designs" / "sleepy_top"
OUT_PATH = PUBLIC_DATA / "lowpower" / "design.json"
SKY_LIB = WORK / "pdk" / "sky130_fd_sc_hd__tt_025C_1v80.lib"
YOSYS = "/OpenROAD-flow-scripts/tools/install/yosys/bin/yosys"

# Floorplan of sleepy_top, in um: the block that can be switched off gets the right-hand side.
DOMAIN_FLOORPLAN = {
    "die_area": [0, 0, 150, 104],
    "core_area": [10, 10, 140, 94],
    "domain_area": [66, 16, 134, 88],
    "clock_period": 2.5,
}

FLAVOURS = [
    {"id": "RVT", "tag": "R", "name": "Regular threshold"},
    {"id": "LVT", "tag": "L", "name": "Low threshold"},
    {"id": "SLVT", "tag": "SL", "name": "Super-low threshold"},
]
VT_RUNS = [
    {"id": "rvt", "label": "Regular only", "use": "RVT", "results": WORK / "asap7" / "gcd" / "results"},
    {"id": "lvt", "label": "Low only", "use": "LVT", "results": LOW / "gcd_lvt" / "results"},
    {"id": "slvt", "label": "Super-low only", "use": "SLVT", "results": LOW / "gcd_slvt" / "results"},
    {"id": "mixed", "label": "All three offered", "use": "RVT LVT SLVT", "results": LOW / "gcd_mixed" / "results"},
]


def run_flow(out: Path, config: str, platform: str, design: str, extra: str) -> None:
    """Run the whole flow for one design into `out`, unless it has already run."""
    if (out / "results" / "6_final.odb").exists():
        return
    print(f"  running the flow: {config} {extra}")
    out.mkdir(parents=True, exist_ok=True)
    out.chmod(0o777)
    docker(
        ORFS_IMAGE,
        [(out, "/out", "rw")],
        f"source /OpenROAD-flow-scripts/env.sh >/dev/null 2>&1; cd {FLOW};"
        f" make DESIGN_CONFIG={config} WORK_HOME=/tmp/w {extra} finish > /out/flow.log 2>&1 || (tail -30 /out/flow.log; exit 1);"
        " mkdir -p /out/results /out/reports /out/logs;"
        f" cp -r /tmp/w/results/{platform}/{design}/base/* /out/results/; cp -r /tmp/w/reports/{platform}/{design}/base/* /out/reports/;"
        f" cp -r /tmp/w/logs/{platform}/{design}/base/* /out/logs/; chmod -R a+rwX /out",
    )


def power_table(log: str) -> dict:
    """The table that report_power prints: watts by group, as milliwatts."""
    groups = []
    for name in ("Sequential", "Combinational", "Clock"):
        m = re.search(rf"^{name}\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)", log, re.M)
        internal, switching, leakage, total = (float(v) for v in m.groups())
        groups.append({"name": name, "internalMw": round(internal * 1e3, 3), "switchingMw": round(switching * 1e3, 3), "totalMw": round(total * 1e3, 3)})
    total = re.search(r"^Total\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)", log, re.M)
    return {"totalMw": round(float(total.group(4)) * 1e3, 3), "leakageNw": round(float(total.group(3)) * 1e9, 2), "groups": groups}


# --------------------------------------------------------------------------- #
# Clock gating
# --------------------------------------------------------------------------- #


def gating_variant(variant: str, label: str, results: Path) -> dict:
    log_path = OUT / f"riscv_{variant}.log"
    log = docker(
        ORFS_IMAGE,
        [(EDA / "scripts", "/s", "ro"), (results, "/r", "ro")],
        f"{OPENROAD} -no_init -exit /s/gating_power.tcl 2>&1",
    )
    log_path.write_text(log)

    period = float(re.search(r"^PERIOD (\S+)", log, re.M).group(1))
    slack = float(re.search(r"^SLACK (\S+)", log, re.M).group(1))
    fastest = re.search(r"^clk period_min = (\S+) fmax = (\S+)", log, re.M)
    area = re.search(r"^Design area (\d+) um\^2 (\d+)% utilization", log, re.M)
    die = [int(v) for v in re.search(r"^DIE (.+)$", log, re.M).group(1).split()]

    # The clock tree builder splits a clock gate into copies and names each copy after the original.
    groups: list[dict] = []
    group_of: dict[str, int] = {}
    by_origin: dict[str, int] = {}
    for line in re.findall(r"^GATE (.+)$", log, re.M):
        name, _master, flops, _enable, activity, clock_activity, constant = line.split()
        origin = re.sub(r"^splitgate_(_\d+_)_\d+$", r"\1", name)
        assert not origin.startswith("split"), name
        if origin not in by_origin:
            by_origin[origin] = len(groups)
            groups.append({"name": origin, "gates": 0, "flops": 0, "share": 0.0, "constant": constant == "1"})
        g = groups[by_origin[origin]]
        g["gates"] += 1
        g["flops"] += int(flops)
        g["share"] = max(g["share"], float(activity) / float(clock_activity))
        group_of[name] = by_origin[origin]

    flops: list[int] = []
    gate_boxes: list[int] = []
    kinds: Counter = Counter()
    masters: Counter = Counter()
    power = {"flop": 0.0, "gate": 0.0, "clock": 0.0}
    gated_flops = 0
    for line in re.findall(r"^CELL (.+)$", log, re.M):
        kind, name, master, x0, y0, x1, y1, internal, switching, _leak, by = line.split()
        box = [int(x0), int(y0), int(x1) - int(x0), int(y1) - int(y0)]
        kinds[kind] += 1
        power[kind] += float(internal) + float(switching)
        if kind == "flop":
            masters[master.replace("sky130_fd_sc_hd__", "")] += 1
            index = group_of.get(by, -1)
            gated_flops += index >= 0
            flops += box + [index]
        elif kind == "gate":
            gate_boxes += box + [group_of[name]]
    for g in groups:
        g["share"] = round(g["share"], 5)
    assert sum(g["flops"] for g in groups) == gated_flops

    what_if = None
    if "WHATIF" in log:
        gclk, clk = [float(v) for v in re.search(r"^WHATIF_ACTIVITY (\S+) (\S+)", log, re.M).groups()]
        what_if = {"share": round(gclk / clk, 5), "power": power_table(log[log.index("WHATIF") :])}

    logs = results.parent / "logs"
    synth = (results / "1_2_yosys.v").read_text()
    split = re.search(r"Split (\d+) clock gates into (\d+) copies", (logs / "4_1_cts.log").read_text())
    cells = len([c for c in dump([(results / "6_final.odb", "/r/6_final.odb", "ro")])["cells"].values() if not is_filler(c["cell"])])
    wire = int(re.findall(r"^Total wire length = (\d+) um", (logs / "5_2_route.log").read_text(), re.M)[-1])
    return {
        "id": variant,
        "label": label,
        "clockNs": period,
        "slackNs": round(slack, 3),
        "minPeriodNs": float(fastest.group(1)),
        "cells": cells,
        "cellAreaUm2": int(area.group(1)),
        "utilization": int(area.group(2)),
        "wireUm": wire,
        "flops": kinds["flop"],
        "flopCells": sorted(masters.items(), key=lambda kv: -kv[1]),
        "gatedFlops": gated_flops,
        "gateCells": kinds["gate"],
        "gatesAtSynthesis": len(re.findall(r"sky130_fd_sc_hd__dlclkp_\d+ ", synth)),
        "split": {"from": int(split.group(1)), "into": int(split.group(2))} if split else None,
        "gateGroups": groups,
        "clockCells": kinds["clock"],
        "power": power_table(log[: log.index("WHATIF")] if "WHATIF" in log else log),
        "whatIf": what_if,
        "flopPowerMw": round(power["flop"] * 1e3, 3),
        "gatePowerMw": round(power["gate"] * 1e3, 3),
        "clockCellPowerMw": round(power["clock"] * 1e3, 3),
        "dieNm": die[2:],
        "flopBoxes": flops,
        "gateBoxes": gate_boxes,
    }


def gating_data() -> dict:
    gated_dir = LOW / "riscv32i_gated"
    run_flow(gated_dir, "designs/sky130hd/riscv32i/config.mk", "sky130hd", "riscv32i", "INFER_CLKGATES=1")
    plain = gating_variant("plain", "As the flow builds it", WORK / "riscv32i" / "results")
    gated = gating_variant("gated", "With clock gating", gated_dir / "results")
    assert plain["gateGroups"] == [] and gated["gateGroups"]
    assert plain["flops"] == gated["flops"]

    lib = SKY_LIB.read_text()
    area = lambda cell: float(re.search(rf'cell \("sky130_fd_sc_hd__{cell}"\) \{{.*?\barea : ([\d.]+);', lib, re.S).group(1))
    return {
        "design": "riscv",
        "variants": [plain, gated],
        "cellAreasUm2": {name: area(name) for name in ("edfxtp_1", "dfxtp_1", "dlclkp_1")},
    }


# --------------------------------------------------------------------------- #
# Power domains
# --------------------------------------------------------------------------- #

STUB = """(* blackbox *) module gcd (input clk, input [31:0] req_msg, output req_rdy, input req_val, input reset, output [15:0] resp_msg, input resp_rdy, output resp_val);
endmodule
"""


def domains_data() -> dict:
    UPF_OUT.mkdir(parents=True, exist_ok=True)
    UPF_OUT.chmod(0o777)
    (UPF_OUT / "stub.v").write_text(STUB)
    (UPF_OUT / "area.tcl").write_text(
        "".join(f"set {k} {{{' '.join(map(str, v))}}}\n" if isinstance(v, list) else f"set {k} {v}\n" for k, v in DOMAIN_FLOORPLAN.items())
    )
    lib = f"{FLOW}/platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib"
    # The wrapper is synthesized on its own with gcd as an empty box. The block inside is
    # the gcd netlist exactly as the flow's synthesis wrote it for the earlier topics.
    synth = (
        "read_verilog stub.v /d/src/sleepy_top.v; synth -top sleepy_top;"
        f" dfflibmap -liberty {lib} -dont_use sky130_fd_sc_hd__lpflow*; abc -liberty {lib} -dont_use sky130_fd_sc_hd__lpflow*;"
        " hilomap -hicell sky130_fd_sc_hd__conb_1 HI -locell sky130_fd_sc_hd__conb_1 LO; opt_clean -purge;"
        " write_verilog -noattr -noexpr -nohex -nodec top_syn.v"
    )
    log = docker(
        ORFS_IMAGE,
        [(DESIGN_DIR, "/d", "ro"), (WORK / "gcd" / "results", "/g", "ro"), (UPF_OUT, "/out", "rw"), (EDA / "scripts", "/s", "ro")],
        f'cd /out && {YOSYS} -q -p "{synth}" > synth.log 2>&1 &&'
        f" ({OPENROAD} -no_init -exit /s/power_domains.tcl > domains.log 2>&1 || (tail -30 domains.log; exit 1)); chmod -R a+rwX /out; cat domains.log",
    )

    def ints(tag: str) -> list[int]:
        return [int(v) for v in re.search(rf"^{tag} (.+)$", log, re.M).group(1).split()]

    before = re.search(r"^BEFORE cells (\d+) ports (\d+)", log, re.M)
    after = re.search(r"^AFTER cells (\d+) ports (\d+)", log, re.M)
    region = re.search(r"^REGION (\S+) (\d+) (\d+) (\d+) (\d+)", log, re.M)
    domains = re.findall(r"^DOMAIN (\S+) (.+)$", log, re.M)

    boxes: list[int] = []
    leakage = {"block": 0.0, "isolation": 0.0, "wrapper": 0.0}
    counts: Counter = Counter()
    region_box = [int(v) for v in region.groups()[1:]]
    iso_inside = 0
    for line in re.findall(r"^INST (.+)$", log, re.M):
        name, master, x0, y0, x1, y1, domain, leak = line.split()
        x0, y0, x1, y1 = int(x0), int(y0), int(x1), int(y1)
        if "lpflow_inputiso" in master:
            kind = "isolation"
            iso_inside += x0 >= region_box[0] and x1 <= region_box[2] and y0 >= region_box[1] and y1 <= region_box[3]
        elif domain == "PD_TOP":
            kind = "wrapper"
        else:
            kind = "block"
        counts[kind] += 1
        leakage[kind] += float(leak)
        boxes += [x0, y0, x1 - x0, y1 - y0, ("wrapper", "block", "isolation").index(kind)]

    pins = []
    rtl_ports = set(re.findall(r"^\s*(?:input|output)\s+(?:reg\s+)?(?:\[[^\]]+\]\s+)?(\w+)", (DESIGN_DIR / "src" / "sleepy_top.v").read_text(), re.M))
    for name, direction, x, y in re.findall(r"^PIN (\S+) (\S+) (-?\d+) (-?\d+)", log, re.M):
        pins.append({"name": name, "dir": "in" if direction == "INPUT" else "out", "x": int(x), "y": int(y), "added": re.sub(r"\[\d+\]", "", name) not in rtl_ports})
    added = [p["name"] for p in pins if p["added"]]
    assert sorted(added) == ["iso_n", "sleep"], added

    iso_nets: dict[str, dict[str, str]] = {}
    for inst, pin, net in re.findall(r"^ISO (\S+) (\S+) (\S+)$", log, re.M):
        iso_nets.setdefault(inst, {})[pin] = net
    isolated = sorted(nets["A"] for nets in iso_nets.values())
    assert all(nets["SLEEP_B"] == "iso_n" for nets in iso_nets.values())
    assert counts["isolation"] == len(iso_nets) == int(after.group(1)) - int(before.group(1))

    lib_text = SKY_LIB.read_text()
    iso_cell = "sky130_fd_sc_hd__lpflow_inputiso0n_1"
    block = re.search(rf'cell \("{iso_cell}"\) \{{.*?\n    \}}\n', lib_text, re.S).group(0)
    return {
        "design": "sleepy_top",
        "block": "u_gcd",
        "clockNs": DOMAIN_FLOORPLAN["clock_period"],
        "dieNm": ints("DIE")[2:],
        "coreNm": ints("CORE"),
        "regionNm": region_box,
        "domains": [{"name": n, "elements": e} for n, e in domains],
        "cellBoxes": boxes,
        "pins": pins,
        "counts": {
            "cellsBefore": int(before.group(1)),
            "cellsAfter": int(after.group(1)),
            "portsBefore": int(before.group(2)),
            "portsAfter": int(after.group(2)),
            "block": counts["block"],
            "wrapper": counts["wrapper"],
            "isolation": counts["isolation"],
            "isolationInsideRegion": iso_inside,
        },
        "isolated": isolated,
        "isolationCell": {
            "name": iso_cell,
            "areaUm2": float(re.search(r"\barea : ([\d.]+);", block).group(1)),
            "function": re.search(r'function : "([^"]+)";', block).group(1),
        },
        "leakageNw": {k: round(v * 1e9, 4) for k, v in leakage.items()},
        "power": power_table(log),
        "library": low_power_cells(lib_text),
    }


def low_power_cells(lib_text: str) -> dict:
    """What the SKY130 library offers for switched and mixed supplies, counted from its Liberty file."""
    cells = re.split(r'\n    cell \("', lib_text)[1:]
    name = lambda block: block.split('"', 1)[0]
    shifters = [c for c in cells if 'is_level_shifter : "true"' in c]
    shifter = min(shifters, key=lambda c: float(re.search(r"\barea : ([\d.]+);", c).group(1)))
    low, high = re.search(r"input_voltage_range\(([\d.]+), ([\d.]+)\)", shifter).groups()
    area = lambda block: round(float(re.search(r"\barea : ([\d.]+);", block).group(1)), 2)
    inverter = next(c for c in cells if name(c) == "sky130_fd_sc_hd__inv_1")
    return {
        "cells": len(cells),
        "isolationCells": len([c for c in cells if 'is_isolation_cell : "true"' in c]),
        "levelShifters": len(shifters),
        "keepAliveCells": len([c for c in cells if 'pg_pin ("KAPWR")' in c]),
        "clockGates": len([c for c in cells if "clock_gating_integrated_cell" in c]),
        "switchCells": len([c for c in cells if "switch_cell_type" in c]),
        "levelShifter": {
            "name": name(shifter),
            "areaUm2": area(shifter),
            "supplyPins": re.findall(r'pg_pin \("(\w+)"\) \{\s*pg_type : "primary_power"', shifter),
            "inputRangeV": [float(low), float(high)],
        },
        "inverterAreaUm2": area(inverter),
    }


# --------------------------------------------------------------------------- #
# Threshold flavours
# --------------------------------------------------------------------------- #

INVERTER_PROBE = r"""
import gzip, json, re
out = []
for tag in %(tags)r:
    text = gzip.open("%(flow)s/platforms/asap7/lib/NLDM/asap7sc7p5t_INVBUF_%%sVT_TT_nldm_220122.lib.gz" %% tag, "rt").read()
    start = text.index("cell (INVx1_ASAP7_75t_%%s)" %% tag)
    block = text[start : text.index("\n  cell (", start + 10)]
    leak = re.search(r"leakage_power \(\) \{\s*value : ([\d.]+);\s*related_pg_pin : VDD;", block).group(1)
    edges = {}
    for edge in ("cell_rise", "cell_fall"):
        m = re.search(edge + r" \([^)]*\) \{\s*index_1 \(\"([^\"]+)\"\);\s*index_2 \(\"([^\"]+)\"\);\s*values \((.*?)\);", block, re.S)
        rows = [[float(v) for v in row.split(",")] for row in re.findall(r"\"([^\"]+)\"", m.group(3))]
        slews = [float(v) for v in m.group(1).split(",")]
        loads = [float(v) for v in m.group(2).split(",")]
        edges[edge] = {"slew": slews[2], "load": loads[2], "delay": rows[2][2]}
    units = {k: re.search(k + r" : \"?([^\";]+)", text).group(1) for k in ("leakage_power_unit", "time_unit", "nom_voltage", "nom_temperature")}
    area = float(re.search(r"\barea : ([\d.]+)", block).group(1))
    out.append({"tag": tag, "leakage": float(leak), "edges": edges, "units": units, "area": area})
print(json.dumps(out))
"""


def vt_data() -> dict:
    for run in VT_RUNS[1:]:
        run_flow(run["results"].parent, "designs/asap7/gcd/config.mk", "asap7", "gcd", f"'ASAP7_USE_VT={run['use']}'")

    (OUT / "probe.py").write_text(INVERTER_PROBE % {"flow": FLOW, "tags": [f["tag"] for f in FLAVOURS]})
    probe = json.loads(docker(ORFS_IMAGE, [(OUT, "/out", "ro")], "python3 /out/probe.py"))
    flavours = []
    for flavour, p in zip(FLAVOURS, probe):
        assert p["units"]["leakage_power_unit"] == "1pW" and p["units"]["time_unit"] == "1ps", p["units"]
        rise, fall = p["edges"]["cell_rise"], p["edges"]["cell_fall"]
        flavours.append(
            {
                "id": flavour["id"],
                "name": flavour["name"],
                "inverter": {
                    "cell": f"INVx1_ASAP7_75t_{flavour['tag']}",
                    "areaUm2": p["area"],
                    "leakagePw": round(p["leakage"], 1),
                    "delayPs": round((rise["delay"] + fall["delay"]) / 2, 1),
                    "slewPs": rise["slew"],
                    "loadFf": rise["load"],
                },
            }
        )
    corner = {"voltageV": float(probe[0]["units"]["nom_voltage"]), "temperatureC": float(probe[0]["units"]["nom_temperature"])}

    lib_names = ["AO_{}VT_TT_nldm_211120.lib.gz", "INVBUF_{}VT_TT_nldm_220122.lib.gz", "OA_{}VT_TT_nldm_211120.lib.gz", "SIMPLE_{}VT_TT_nldm_211120.lib.gz", "SEQ_{}VT_TT_nldm_220123.lib"]
    tag_of = {f["id"]: f["tag"] for f in FLAVOURS}
    runs = []
    for run in VT_RUNS:
        results = run["results"]
        libs = [f"{FLOW}/platforms/asap7/lib/NLDM/asap7sc7p5t_{name.format(tag_of[vt])}" for vt in run["use"].split() for name in lib_names]
        (OUT / "args.tcl").write_text("set libs [list " + " ".join(libs) + "]\n")
        log = docker(
            ORFS_IMAGE,
            [(EDA, "/work", "ro"), (OUT, "/out", "rw"), (results, "/r", "ro")],
            f"{OPENROAD} -no_init -exit /work/scripts/process_timing.tcl 2>&1",
        )
        fastest = re.search(r"^core_clock period_min = (\S+) fmax = (\S+)", log, re.M)
        total = re.search(r"^Total\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)", log, re.M)
        period = float(re.search(r"^PERIOD (\S+)", log, re.M).group(1))

        layout = dump([(results / "6_final.odb", "/r/6_final.odb", "ro")])
        boxes: list[int] = []
        by: Counter = Counter()
        for cell in layout["cells"].values():
            master = cell["cell"]
            if is_filler(master) or master.startswith("TAPCELL"):
                continue
            tag = master.rsplit("_", 1)[1]
            index = [f["tag"] for f in FLAVOURS].index(tag)
            by[FLAVOURS[index]["id"]] += 1
            x0, y0, x1, y1 = (round(v * 1000) for v in cell["box"])
            boxes += [x0, y0, x1 - x0, y1 - y0, index]

        # What the flow itself reported at the corner it works in (fast libraries).
        finish = (results.parent / "reports" / "6_finish.rpt").read_text()
        flow_wns = float(re.search(r"finish report_wns\n-+\nwns max (\S+)", finish).group(1))
        runs.append(
            {
                "id": run["id"],
                "label": run["label"],
                "offered": run["use"].split(),
                "cells": sum(by.values()),
                "byFlavour": {f["id"]: by[f["id"]] for f in FLAVOURS},
                "clockPs": period,
                "minPeriodPs": float(fastest.group(1)),
                "fmaxMhz": float(fastest.group(2)),
                "powerMw": round(float(total.group(4)) * 1e3, 4),
                "leakageNw": round(float(total.group(3)) * 1e9, 1),
                "flowWorstSlackPs": flow_wns,
                "dieNm": [round(layout["die"][2] * 1000), round(layout["die"][3] * 1000)],
                "cellBoxes": boxes,
            }
        )
    mixed = runs[-1]
    assert mixed["byFlavour"]["RVT"] > mixed["byFlavour"]["LVT"] > mixed["byFlavour"]["SLVT"] > 0, mixed["byFlavour"]
    return {"design": "gcd", "process": "ASAP7", "corner": corner, "flavours": flavours, "runs": runs}


# --------------------------------------------------------------------------- #
# Files
# --------------------------------------------------------------------------- #


def upf_picks(l: list[str]) -> list[tuple[str, int, int]]:
    domains = find(l, r"^create_power_domain PD_TOP")
    ports = find(l, r"^# Two control signals")
    switch = find(l, r"^# A switch")
    iso = find(l, r"^# Every output")
    cell = find(l, r"^use_interface_cell")
    return [
        ("up-comment", 0, domains - 2),
        ("up-domains", domains, ports - 2),
        ("up-ports", ports, switch - 2),
        ("up-switch", switch, iso - 2),
        ("up-isolation", iso, cell - 2),
        ("up-cell", cell, len(l) - 1),
    ]


def report_picks(l: list[str]) -> list[tuple[str, int, int]]:
    head = find(l, r"^finish report_power")
    seq = find(l, r"^Sequential", head)
    comb = find(l, r"^Combinational", head)
    clock = find(l, r"^Clock", head)
    macro = find(l, r"^Macro", head)
    total = find(l, r"^Total", head)
    return [
        ("rp-head", head, head + 1),
        ("rp-columns", head + 2, seq - 1),
        ("rp-sequential", seq, seq),
        ("rp-combinational", comb, comb),
        ("rp-clock", clock, clock),
        ("rp-empty", macro, total - 1),
        ("rp-total", total, total + 1),
    ]


def netlist_picks_for(gate: str):
    def picks(l: list[str]) -> list[tuple[str, int, int]]:
        g = find(l, rf"^ sky130_fd_sc_hd__dlclkp_\d+ {re.escape(gate)} \(")
        g_end = find(l, r"\);", g)
        gclk = re.search(r"\.GCLK\(([^)]+)\)", " ".join(l[g : g_end + 1])).group(1)
        # The gated clock reaches its flip-flops directly or through a clock buffer.
        f = find(l, rf"^ sky130_fd_sc_hd__dfxtp_\d+ ")
        while True:
            f_end = find(l, r"\);", f)
            if f".CLK({gclk})" in " ".join(l[f : f_end + 1]):
                break
            f = find(l, rf"^ sky130_fd_sc_hd__dfxtp_\d+ ", f_end + 1)
        first, second = sorted([(g, g_end, "nl-gate"), (f, f_end, "nl-flop")])
        return [(first[2], first[0], first[1]), (second[2], second[0], second[1])]

    return picks


def liberty_picks(l: list[str]) -> list[tuple[str, int, int]]:
    cell = find(l, r'cell \("sky130_fd_sc_hd__dlclkp_1"\)')
    kind = find(l, r"clock_gating_integrated_cell", cell)
    area = find(l, r"\barea :", kind)
    clk = find(l, r'pin \("CLK"\)', cell)
    gate = find(l, r'pin \("GATE"\)', clk)
    setup = find(l, r'timing_type : "setup_rising"', gate)
    related = max(i for i in range(gate, setup) if re.search(r'related_pin : "CLK"', l[i]))
    gclk = find(l, r'pin \("GCLK"\)', gate)
    function = find(l, r"state_function", gclk)
    node = find(l, r'pin \("M0"\)', gclk)
    table = find(l, r"statetable", node)
    end = find(l, r'cell \("sky130_fd_sc_hd__dlclkp_2"\)', table)
    assert area == kind + 1 and end - table < 6, (kind, area, table, end)
    return [
        ("lb-cell", cell, cell),
        ("lb-kind", kind, area),
        ("lb-clock", clk, find(l, r"direction", clk)),
        ("lb-enable", gate, find(l, r"direction", gate)),
        ("lb-setup", related, setup),
        ("lb-out", gclk, find(l, r"direction", gclk)),
        ("lb-function", function, function),
        ("lb-state", node, find(l, r"^\s*\}", table)),
    ]


def files_data(gating: dict) -> dict:
    gated_dir = LOW / "riscv32i_gated"
    # A clock gate whose enable is a real signal and whose gated clock reaches two flip-flops.
    gate = next(
        line.split()[0]
        for line in re.findall(r"^GATE (.+)$", (OUT / "riscv_gated.log").read_text(), re.M)
        if line.split()[2] == "2" and line.split()[6] == "0" and not line.startswith("split")
    )
    return {
        "upf": excerpt(DESIGN_DIR / "sleepy_top.upf", "eda/designs/sleepy_top/sleepy_top.upf", upf_picks),
        "report": excerpt(gated_dir / "reports" / "6_finish.rpt", "reports/sky130hd/riscv32i/base/6_finish.rpt", report_picks),
        "netlist": excerpt(gated_dir / "results" / "6_final.v", "results/sky130hd/riscv32i/base/6_final.v", netlist_picks_for(gate)),
        "liberty": excerpt(SKY_LIB, "platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib", liberty_picks),
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    OUT.chmod(0o777)
    print("clock gating")
    gating = gating_data()
    for v in gating["variants"]:
        print(f"  {v['id']}: {v['cells']} cells, {v['flops']} flip-flops ({v['gatedFlops']} behind {v['gateCells']} gates in {len(v['gateGroups'])} groups), {v['power']['totalMw']} mW, fastest clock {v['minPeriodNs']} ns")
    print("power domains")
    domains = domains_data()
    print(f"  {domains['counts']}, leakage nW {domains['leakageNw']}")
    print("threshold flavours")
    vt = vt_data()
    for f in vt["flavours"]:
        print(f"  {f['id']}: inverter {f['inverter']['delayPs']} ps, {f['inverter']['leakagePw']} pW")
    for r in vt["runs"]:
        print(f"  {r['id']}: {r['byFlavour']}, fastest clock {r['minPeriodPs']} ps, leakage {r['leakageNw']} nW, {r['powerMw']} mW, flow slack {r['flowWorstSlackPs']} ps")
    supply = json.loads((PUBLIC_DATA / "physics" / "supply_sweeps.json").read_text())

    data = {
        "source": {
            "tools": f"OpenROAD, OpenSTA and Yosys in {ORFS_IMAGE}; {supply['source']['tool']}",
            "scripts": [
                "eda/scripts/bake_low_power.py",
                "eda/scripts/gating_power.tcl",
                "eda/scripts/power_domains.tcl",
                "eda/scripts/process_timing.tcl",
                "eda/scripts/run_supply_sweeps.py",
            ],
            "note": "ASAP7 is a predictive 7 nm kit for teaching and research. No factory makes it. sleepy_top and its power intent were written for this course.",
        },
        "gating": gating,
        "domains": domains,
        "supply": {k: supply[k] for k in ("cell", "temperatureC", "nominalV", "fanout", "points")},
        "vt": vt,
        "files": files_data(gating),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size / 1000:.0f} kB)")


if __name__ == "__main__":
    main()
