#!/usr/bin/env python3
"""
Bake public/data/processes/design.json for the Modern Transistors &
Manufacturing Rules topic.

The topic sets the SKY130 process of this course beside ASAP7, a predictive
7 nm kit published by Arizona State University and Arm for teaching and
research. No factory makes ASAP7. Everything here is read from files that
ship with the public OpenROAD flow image, or from running that flow:

  one NAND gate in each library     the drawn layers of both cells, and the
                                    widths of every transistor in both
                                    libraries
  gcd through the flow twice        once on each process, timed afterwards
                                    with the typical libraries of each
  the technology file of each       the routing layers, and every rule
                                    statement by keyword
  the routed wires of both layouts  with the wires that run against the
                                    preferred direction of their layer

Run on the host: python3 eda/scripts/bake_processes.py
"""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

from bake_rtl import EDA, ORFS_IMAGE, PUBLIC_DATA, WORK, docker, excerpt, find
from bake_late_fixes import OPENROAD, dump
from bake_routing import parse_def_nets

FLOW = "/OpenROAD-flow-scripts/flow"
OUT = WORK / "proc"
ASAP7_RESULTS = WORK / "asap7" / "gcd" / "results"
SKY_RESULTS = WORK / "gcd" / "results"
PDK = WORK / "pdk"

ASAP7_LIBS = [
    "asap7sc7p5t_AO_RVT_TT_nldm_211120.lib.gz",
    "asap7sc7p5t_INVBUF_RVT_TT_nldm_220122.lib.gz",
    "asap7sc7p5t_OA_RVT_TT_nldm_211120.lib.gz",
    "asap7sc7p5t_SIMPLE_RVT_TT_nldm_211120.lib.gz",
    "asap7sc7p5t_SEQ_RVT_TT_nldm_220123.lib",
]
ASAP7_CELL = "NAND2xp5_ASAP7_75t_R"

# Drawn layers of an ASAP7 standard cell: GDS layer and datatype.
ASAP7_GDS = {
    "nwell": (1, 0),
    "fin": (2, 0),
    "active": (11, 0),
    "gate": (7, 0),
}

CELL_PROBE = r"""
import collections, json
import klayout.db as kdb

layout = kdb.Layout()
layout.read("%(flow)s/platforms/asap7/gds/asap7sc7p5t_28_R_220121a.gds")
dbu = layout.dbu
layers = %(layers)r


def region(cell, name):
    r = kdb.Region(cell.begin_shapes_rec(layout.find_layer(*layers[name])))
    r.merge()
    return r


def box(b):
    return [round(v * dbu, 4) for v in (b.left, b.bottom, b.right, b.top)]


def fins_inside(fins, active):
    a = active.bbox()
    return sum(1 for f in fins.each() if f.bbox().bottom >= a.bottom and f.bbox().top <= a.top and f.bbox().right > a.left and f.bbox().left < a.right)


# Every strip of transistors in the library, by the number of fins it holds.
widths = collections.Counter()
for cell in layout.each_cell():
    fins = region(cell, "fin")
    for active in region(cell, "active").each():
        widths[fins_inside(fins, active)] += 1

cell = layout.cell("%(cell)s")
fins = region(cell, "fin")
out = {
    "cells": layout.cells(),
    "finsPerStrip": sorted(widths.items()),
    "layers": {name: [box(p.bbox()) for p in region(cell, name).each()] for name in layers},
    "strips": [{"box": box(a.bbox()), "fins": fins_inside(fins, a)} for a in region(cell, "active").each()],
}
json.dump(out, open("/out/asap7_cell.json", "w"))
"""


def collect() -> None:
    """Run the flow for gcd on ASAP7 if it has not run, and copy what the bake reads out of the image."""
    OUT.mkdir(parents=True, exist_ok=True)
    OUT.chmod(0o777)
    if not (ASAP7_RESULTS / "6_final.odb").exists():
        print("  running the flow for gcd on ASAP7")
        docker(
            ORFS_IMAGE,
            [(EDA, "/work", "rw")],
            f"source /OpenROAD-flow-scripts/env.sh >/dev/null 2>&1; cd {FLOW};"
            " make DESIGN_CONFIG=designs/asap7/gcd/config.mk WORK_HOME=/tmp/w finish > /tmp/flow.log 2>&1 || (tail -30 /tmp/flow.log; exit 1);"
            " O=/work/work/asap7/gcd; mkdir -p $O/results $O/reports $O/logs;"
            " cp -r /tmp/w/results/asap7/gcd/base/* $O/results/; cp -r /tmp/w/reports/asap7/gcd/base/* $O/reports/;"
            " cp -r /tmp/w/logs/asap7/gcd/base/* $O/logs/; cp /tmp/flow.log $O/; chmod -R a+rwX /work/work/asap7",
        )
    (OUT / "probe.py").write_text(CELL_PROBE % {"flow": FLOW, "layers": ASAP7_GDS, "cell": ASAP7_CELL})
    docker(
        ORFS_IMAGE,
        [(OUT, "/out", "rw")],
        f"cd {FLOW}/platforms; python3 /out/probe.py;"
        " cp asap7/lef/asap7_tech_1x_201209.lef sky130hd/lef/sky130_fd_sc_hd.tlef /out/;"
        f" grep -A 8 '^MACRO {ASAP7_CELL}' asap7/lef/asap7sc7p5t_28_R_1x_220121a.lef > /out/asap7_macro.txt;"
        " grep -A 4 '^SITE asap7sc7p5t' asap7/lef/asap7sc7p5t_28_R_1x_220121a.lef > /out/asap7_site.txt;"
        " zcat asap7/lib/NLDM/asap7sc7p5t_INVBUF_RVT_TT_nldm_220122.lib.gz | grep -m 5 -E 'nom_voltage|nom_temperature|pulling_resistance_unit|capacitive_load_unit' > /out/asap7_corner.txt;"
        " grep -m 2 -E 'pulling_resistance_unit|capacitive_load_unit' sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib > /out/sky130_units.txt;"
        " cp asap7/setRC.tcl /out/asap7_setRC.tcl; cp sky130hd/setRC.tcl /out/sky130_setRC.tcl;"
        " chmod a+rw /out/*",
    )


# --------------------------------------------------------------------------- #
# One NAND gate in each library
# --------------------------------------------------------------------------- #


def sky_widths() -> dict:
    """Every transistor of the SKY130 library, by drawn width."""
    text = re.sub(r"\n\+", " ", (PDK / "sky130hd.cdl").read_text())
    widths: Counter = Counter()
    cells = 0
    for line in text.splitlines():
        if line.upper().startswith(".SUBCKT"):
            cells += 1
        m = re.match(r"^M\S+ .*fet\S* .*\bw=([\d.eE+-]+)", line)
        if m:
            w = float(m.group(1))
            # A few cells give the width in units a million times smaller.
            widths[round(w / 1e6 if w > 1000 else w, 3)] += 1
    return {"cells": cells, "transistors": sum(widths.values()), "widthsUm": sorted(widths.items())}


def cells_data() -> dict:
    sky = json.loads((PUBLIC_DATA / "cells" / "library.json").read_text())
    nand = sky["cells"]["nand2_1"]
    sky_lib = sky_widths()

    probe = json.loads((OUT / "asap7_cell.json").read_text())
    size = re.search(r"SIZE ([\d.]+) BY ([\d.]+)", (OUT / "asap7_macro.txt").read_text())
    site = re.search(r"SIZE ([\d.]+) BY ([\d.]+)", (OUT / "asap7_site.txt").read_text())
    width, height = float(size.group(1)), float(size.group(2))
    layers = probe["layers"]
    fins = sorted(layers["fin"], key=lambda b: b[1])
    gates = sorted(layers["gate"], key=lambda b: b[0])
    strips = sorted(probe["strips"], key=lambda s: s["box"][1])
    well = layers["nwell"][0]
    # A gate that crosses a strip of active silicon makes a transistor. The ones at the cell edge cross none.
    real = [g for g in gates if any(g[0] >= s["box"][0] and g[2] <= s["box"][2] for s in strips)]
    assert len(real) == 2 and len(gates) == 4 and len(strips) == 2
    devices = [
        {"type": "pmos" if s["box"][1] >= well[1] else "nmos", "fins": s["fins"], "gates": len(real)} for s in strips
    ]
    assert [d["type"] for d in devices] == ["nmos", "pmos"]
    nm = lambda um: round(um * 1000, 1)
    per_strip = {int(k): v for k, v in probe["finsPerStrip"]}
    assert set(per_strip) == {1, 2, 3}

    return {
        "sky130": {
            "name": nand["name"],
            "widthUm": nand["lef"]["widthUm"],
            "heightUm": nand["lef"]["heightUm"],
            "bbox": nand["layout"]["bbox"],
            "layers": {k: nand["layout"]["layers"][k] for k in ("nwell", "diff", "poly")},
            "devices": [{"type": d["type"], "widthUm": d["widthUm"], "lengthUm": d["lengthUm"]} for d in nand["devices"]],
            "siteWidthUm": sky["library"]["site"]["widthUm"],
            "library": {"cells": sky_lib["cells"], "transistors": sky_lib["transistors"], "widthsUm": sky_lib["widthsUm"]},
        },
        "asap7": {
            "name": ASAP7_CELL,
            "widthUm": width,
            "heightUm": height,
            "layers": layers,
            "strips": strips,
            "devices": devices,
            "realGates": [g[0] for g in real],
            "finPitchNm": nm(fins[1][1] - fins[0][1]),
            "finWidthNm": nm(fins[0][3] - fins[0][1]),
            "gatePitchNm": nm(gates[1][0] - gates[0][0]),
            "gateLengthNm": nm(gates[0][2] - gates[0][0]),
            "siteWidthUm": float(site.group(1)),
            "library": {"cells": probe["cells"], "strips": sum(per_strip.values()), "finsPerStrip": sorted(per_strip.items())},
        },
    }


# --------------------------------------------------------------------------- #
# The technology file of each process
# --------------------------------------------------------------------------- #


def statements(block: str) -> list[list[str]]:
    """The statements of one LEF layer block as token lists. Comments are dropped; quoted strings stay whole."""
    out, tokens, word, quoted = [], [], "", False
    text = "\n".join(line.split("#")[0] for line in block.splitlines())
    for ch in text:
        if ch == '"':
            quoted = not quoted
            word += ch
        elif quoted:
            word += ch
        elif ch == ";":
            if word:
                tokens.append(word)
            if tokens:
                out.append(tokens)
            tokens, word = [], ""
        elif ch.isspace():
            if word:
                tokens.append(word)
            word = ""
        else:
            word += ch
    return out


def wire_rc(rc_file: Path, units_file: Path) -> dict[str, dict]:
    """Resistance and capacitance per um of each layer, as the flow estimates wires before they are routed."""
    units = units_file.read_text()
    assert re.search(r'pulling_resistance_unit\s*:\s*"1kohm"', units), units
    cap = re.search(r'capacitive_load_unit\s*\(\s*([\d.]+)\s*,\s*"?(\w+)"?\s*\)', units)
    to_ff = float(cap.group(1)) * {"pf": 1000.0, "ff": 1.0}[cap.group(2).lower()]
    out = {}
    for line in rc_file.read_text().splitlines():
        m = re.match(r"set_layer_rc -layer (\S+) (.*)", line)
        if m:
            r = float(re.search(r"-resistance (\S+)", m.group(2)).group(1))
            c = float(re.search(r"-capacitance (\S+)", m.group(2)).group(1))
            out[m.group(1)] = {"ohmPerUm": round(r * 1000, 2), "fFPerUm": round(c * to_ff, 3)}
    return out


def tech_data(path: Path, rc: dict[str, dict]) -> dict:
    text = path.read_text()
    layers, rules = [], Counter()
    for m in re.finditer(r"^LAYER (\S+)\n(.*?)^END \1", text, re.M | re.S):
        name, body = m.group(1), m.group(2)
        stmts = statements(body)
        kind = next((s[1] for s in stmts if s[0] == "TYPE"), "")
        if kind not in ("ROUTING", "CUT") or name == "Pad":
            continue
        first = lambda key: next((s for s in stmts if s[0] == key), None)
        for s in stmts:
            key = s[1] if s[0] == "PROPERTY" else s[0]
            if key not in ("TYPE", "LEF58_TYPE"):
                rules[key] += 1
        if kind != "ROUTING":
            continue
        direction = first("DIRECTION")[1]
        pitch = first("PITCH")[1:]
        # Two pitch values are for x and y. The one that counts is across the wires.
        across = float(pitch[-1] if direction == "HORIZONTAL" else pitch[0])
        spacing = next((s for s in stmts if s[0] == "SPACING" and len(s) == 2), None)
        if spacing is None:
            table = first("SPACINGTABLE")
            spacing = ["SPACING", table[table.index("WIDTH") + 2]]
        layers.append(
            {
                "name": name,
                "direction": direction.lower(),
                "pitchNm": round(across * 1000, 1),
                "widthNm": round(float(first("WIDTH")[1]) * 1000, 1),
                "spacingNm": round(float(spacing[1]) * 1000, 1),
                **rc[name],
            }
        )
    return {"file": path.name, "lines": len(text.splitlines()), "layers": layers, "rules": sorted(rules.items())}


def sky_picks(l: list[str]) -> list[tuple[str, int, int]]:
    start = find(l, r"^LAYER met1$")
    at = lambda pattern: find(l, pattern, start)
    table = at(r"^\s+SPACINGTABLE")
    antenna = at(r"ANTENNAMODEL")
    cap = at(r"EDGECAPACITANCE")
    density = at(r"MAXIMUMDENSITY")
    return [
        ("sk-layer", start, at(r"DIRECTION")),
        ("sk-pitch", at(r"^\s+PITCH"), at(r"^\s+OFFSET")),
        ("sk-width", at(r"^\s+WIDTH"), at(r"^\s+WIDTH")),
        ("sk-spacing", table, table + 3),
        ("sk-area", at(r"^\s+AREA"), at(r"MINENCLOSEDAREA")),
        ("sk-antenna", antenna, antenna + 1),
        ("sk-electrical", cap, cap + 3),
        ("sk-density", density, density + 2),
        ("sk-end", at(r"RESISTANCE RPERSQ"), at(r"^END met1")),
    ]


def asap_picks(l: list[str]) -> list[tuple[str, int, int]]:
    start = find(l, r"^LAYER M2$")
    at = lambda pattern, frm=None: find(l, pattern, start if frm is None else frm)
    minsize = at(r"^ MINSIZE")
    pitch = at(r"PROPERTY LEF58_PITCH")
    eol = at(r"PROPERTY LEF58_SPACING")
    keepout = at(r"PROPERTY LEF58_EOLKEEPOUT")
    corner = at(r"PROPERTY LEF58_CORNERSPACING")
    table = at(r"PROPERTY LEF58_WIDTHTABLE")
    way = at(r"PROPERTY LEF58_RIGHTWAYONGRIDONLY")
    rect = at(r"PROPERTY LEF58_RECTONLY")
    return [
        ("as-layer", start, at(r"DIRECTION")),
        ("as-width", at(r"^ WIDTH"), at(r"^ SPACING")),
        ("as-area", at(r"^ AREA"), minsize),
        ("as-pitch", at(r"^ PITCH"), at(r'^ " ;', pitch)),
        ("as-eol", eol, eol + 2),
        ("as-keepout", keepout, keepout + 2),
        ("as-corner", corner, corner + 2),
        ("as-table", table, table + 2),
        ("as-way", way, way + 2),
        ("as-rect", rect, rect + 2),
        ("as-end", at(r"^END M2"), at(r"^END M2")),
    ]


# --------------------------------------------------------------------------- #
# gcd on both processes
# --------------------------------------------------------------------------- #


def is_filler(master: str) -> bool:
    name = master.replace("sky130_fd_sc_hd__", "")
    return name.startswith(("fill", "decap", "FILLER", "DECAP"))


def is_flop(master: str) -> bool:
    name = master.replace("sky130_fd_sc_hd__", "")
    return name.startswith(("df", "edf", "sdf", "DFF"))


def timing(results: Path, libs: list[str]) -> dict:
    (OUT / "args.tcl").write_text("set libs [list " + " ".join(libs) + "]\n")
    log = docker(
        ORFS_IMAGE,
        [(EDA, "/work", "ro"), (OUT, "/out", "rw"), (results, "/r", "ro")],
        f"{OPENROAD} -no_init -exit /work/scripts/process_timing.tcl 2>&1",
    )
    period = float(re.search(r"^PERIOD (\S+)", log, re.M).group(1))
    slack = float(re.search(r"^SLACK (\S+)", log, re.M).group(1))
    fastest = re.search(r"^core_clock period_min = (\S+) fmax = (\S+)", log, re.M)
    total = re.search(r"^Total\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)", log, re.M)
    area = re.search(r"^Design area (\d+) um\^2 (\d+)% utilization", log, re.M)
    return {
        "period": period,
        "slack": slack,
        "minPeriod": float(fastest.group(1)),
        "fmaxMhz": float(fastest.group(2)),
        "powerW": float(total.group(4)),
        "leakageW": float(total.group(3)),
        "cellAreaUm2": int(area.group(1)),
        "utilizationPct": int(area.group(2)),
    }


def gcd_data(process: str, results: Path, libs: list[str], preferred: dict[str, str], time_unit_ns: float, corner: dict) -> dict:
    layout = dump([(results / "6_final.odb", "/r/6_final.odb", "ro")])
    cells = {n: c for n, c in layout["cells"].items() if not is_filler(c["cell"])}
    die = layout["die"]

    text = (results / "6_final.def").read_text()
    dbu = int(re.search(r"UNITS DISTANCE MICRONS (\d+)", text).group(1))
    assert dbu == 1000
    nets = [n for n in parse_def_nets(text) if n["use"] in ("SIGNAL", "CLOCK")]
    per_layer = {name: {"name": name, "direction": d, "wireUm": 0.0, "wrongWayUm": 0.0, "segments": 0, "wrongWaySegments": 0} for name, d in preferred.items()}
    wires: dict[str, list[int]] = {"right": [], "wrong": []}
    vias = 0
    for net in nets:
        vias += len(net["vias"])
        for layer, x0, y0, x1, y1 in net["wires"]:
            assert x0 == x1 or y0 == y1, "wires are horizontal or vertical"
            entry = per_layer[layer]
            length = (abs(x1 - x0) + abs(y1 - y0)) / dbu
            runs = "horizontal" if y0 == y1 else "vertical"
            entry["wireUm"] += length
            entry["segments"] += 1
            if runs != entry["direction"]:
                entry["wrongWayUm"] += length
                entry["wrongWaySegments"] += 1
            wires["right" if runs == entry["direction"] else "wrong"] += [x0, y0, x1, y1]
    layers = [dict(e, wireUm=round(e["wireUm"], 1), wrongWayUm=round(e["wrongWayUm"], 2)) for e in per_layer.values()]

    t = timing(results, libs)
    route_log = (results.parent / "logs" / "5_2_route.log").read_text()
    logged = int(re.findall(r"^Total wire length = (\d+) um", route_log, re.M)[-1])
    logged_vias = int(re.findall(r"^Total number of vias = (\d+)", route_log, re.M)[-1])
    total_wire = sum(e["wireUm"] for e in layers)
    assert abs(total_wire - logged) <= 2 and vias == logged_vias, (process, total_wire, logged, vias, logged_vias)

    return {
        "process": process,
        "cells": len(cells),
        "flops": sum(1 for c in cells.values() if is_flop(c["cell"])),
        "nets": len(nets),
        "dieUm": [round(die[2] - die[0], 3), round(die[3] - die[1], 3)],
        "dieAreaUm2": round((die[2] - die[0]) * (die[3] - die[1]), 1),
        "cellAreaUm2": t["cellAreaUm2"],
        "corner": corner,
        "clockNs": round(t["period"] * time_unit_ns, 4),
        "minPeriodNs": round(t["minPeriod"] * time_unit_ns, 4),
        "fmaxMhz": round(t["fmaxMhz"], 1),
        "powerMw": round(t["powerW"] * 1000, 4),
        "leakageNw": round(t["leakageW"] * 1e9, 2),
        "wireUm": round(total_wire, 1),
        "vias": vias,
        "layers": layers,
        # Left, bottom, width and height of every cell but the fillers, in nm.
        "cellBoxes": [v for c in cells.values() for v in (round(c["box"][0] * 1000), round(c["box"][1] * 1000), round((c["box"][2] - c["box"][0]) * 1000), round((c["box"][3] - c["box"][1]) * 1000))],
        # Both ends of every wire segment, in nm, split by whether it follows the preferred direction of its layer.
        "wires": wires,
    }


def main() -> None:
    collect()
    print("  one NAND gate in each library")
    cells = cells_data()

    print("  the technology file of each process")
    sky_tech = tech_data(OUT / "sky130_fd_sc_hd.tlef", wire_rc(OUT / "sky130_setRC.tcl", OUT / "sky130_units.txt"))
    asap_tech = tech_data(OUT / "asap7_tech_1x_201209.lef", wire_rc(OUT / "asap7_setRC.tcl", OUT / "asap7_corner.txt"))
    nominal = (OUT / "asap7_corner.txt").read_text()
    asap_corner = {
        "voltageV": float(re.search(r"nom_voltage : ([\d.]+)", nominal).group(1)),
        "temperatureC": float(re.search(r"nom_temperature : ([\d.]+)", nominal).group(1)),
    }
    assert asap_corner == {"voltageV": 0.7, "temperatureC": 25.0}, asap_corner

    print("  gcd on both processes")
    sky_dirs = {l["name"]: l["direction"] for l in sky_tech["layers"]}
    asap_dirs = {l["name"]: l["direction"] for l in asap_tech["layers"]}
    gcd = [
        gcd_data("sky130", SKY_RESULTS, [f"{FLOW}/platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib"], sky_dirs, 1.0, {"voltageV": 1.8, "temperatureC": 25.0}),
        gcd_data("asap7", ASAP7_RESULTS, [f"{FLOW}/platforms/asap7/lib/NLDM/{name}" for name in ASAP7_LIBS], asap_dirs, 0.001, asap_corner),
    ]
    sky_gcd, asap_gcd = gcd
    assert sum(l["wrongWaySegments"] for l in asap_gcd["layers"]) == 0
    assert sum(l["wrongWaySegments"] for l in sky_gcd["layers"]) > 0

    data = {
        "source": {
            "tools": f"OpenROAD, OpenSTA and KLayout in {ORFS_IMAGE}",
            "scripts": ["eda/scripts/bake_processes.py", "eda/scripts/process_timing.tcl"],
            "note": "ASAP7 is a predictive 7 nm kit for teaching and research. No factory makes it.",
        },
        "processes": [
            {"id": "sky130", "name": "SKY130", "library": "sky130_fd_sc_hd", "tech": sky_tech},
            {"id": "asap7", "name": "ASAP7", "library": "asap7sc7p5t, regular threshold", "tech": asap_tech},
        ],
        "cells": cells,
        "gcd": gcd,
        "files": {
            "sky130": excerpt(OUT / "sky130_fd_sc_hd.tlef", "platforms/sky130hd/lef/sky130_fd_sc_hd.tlef", sky_picks),
            "asap7": excerpt(OUT / "asap7_tech_1x_201209.lef", "platforms/asap7/lef/asap7_tech_1x_201209.lef", asap_picks),
        },
    }
    out = PUBLIC_DATA / "processes" / "design.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"Wrote {out.relative_to(PUBLIC_DATA.parent.parent)} ({out.stat().st_size // 1000} kB)")
    a, s = cells["asap7"], cells["sky130"]
    print(f"  NAND2: {s['widthUm']} x {s['heightUm']} um against {a['widthUm']} x {a['heightUm']} um; fins {a['devices']}; strips {a['library']['finsPerStrip']}")
    print(f"  SKY130 widths: {len(s['library']['widthsUm'])} distinct over {s['library']['transistors']} transistors")
    for g in gcd:
        wrong = sum(l["wrongWaySegments"] for l in g["layers"])
        print(
            f"  gcd on {g['process']}: {g['cells']} cells, die {g['dieUm'][0]} um, fastest clock {g['minPeriodNs']} ns,"
            f" {g['powerMw']} mW at {g['clockNs']} ns, leakage {g['leakageNw']} nW, wire {g['wireUm']} um, {g['vias']} vias, {wrong} wrong-way segments"
        )
    for p in data["processes"]:
        t = p["tech"]
        print(f"  {p['name']}: {len(t['layers'])} routing layers, {sum(n for _, n in t['rules'])} rule statements of {len(t['rules'])} kinds")


if __name__ == "__main__":
    main()
