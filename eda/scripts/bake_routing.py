#!/usr/bin/env python3
"""
Bake the data behind the Routing topic into public/data/routing/design.json.

  designs   For micro_pipe, gcd and riscv32i:
            cells     Where every cell sits after global routing, for the backdrop of the drawings.
            grid      The tiles the global router divided the die into and, for every routing
                      layer and every tile, how many tracks cross it and how many are taken.
                      Read from the database the flow wrote after global routing (5_1_grt.odb).
            global    What the global router printed: resources and demand per layer, the
                      extra rounds it needed, the antenna repairs, and the timing repair
                      that follows it.
            detailed  What the detailed router printed: violations, wire length and vias
                      after every round, and the final wire length and via count per layer.
                      The per-layer figures are checked against the routed DEF, wire by wire.
            net       One signal net followed from its corridor to its wires: the pins, the
                      tiles the global router gave it, and the wires and vias of the routed DEF.
            timing    Worst setup slack at the end of three steps, from the metrics files.
            runtime   How long each step of the flow took, from the logs.
  files     Verbatim, line-numbered excerpts for the annotated file viewer (gcd).

Inputs:
  eda/work/<design>/{results,logs,reports}   outputs of eda/scripts/run_orfs.sh
  public/data/manifest.json                  from bake_all.py

Tool, run through Docker from the host:
  openroad/orfs:26Q4-529-gf5504444e (OpenROAD)

Run from the repository root:
  python3 eda/scripts/bake_routing.py
"""

from __future__ import annotations

import json
import re
import tempfile
from pathlib import Path

from bake_placement import CELL_PREFIX, OPENROAD
from bake_rtl import ORFS_IMAGE, PUBLIC_DATA, WORK, docker, excerpt, find

OUT_PATH = PUBLIC_DATA / "routing" / "design.json"

ROUTING_LAYERS = ["met1", "met2", "met3", "met4", "met5"]
VIA_LAYERS = {"L1M1": ("li1", "met1"), "M1M2": ("met1", "met2"), "M2M3": ("met2", "met3"), "M3M4": ("met3", "met4"), "M4M5": ("met4", "met5")}

# The net each design's lab follows. Chosen by hand from the nets that have three to five pins,
# stay on met1 and met2, and span between 10 and 26 um each way. Checked below.
SHOWCASE = {"micro_pipe": "_03_", "gcd": "_020_", "riscv32i": "_1470_"}

STAGES = [
    ("4_1_cts", "cts", "Clock tree"),
    ("5_1_grt", "globalroute", "Global routing"),
    ("6_report", "finish", "Finished"),
]

# Tiles, tracks and the corridor of one net, from the database written after global routing.
GRID_TCL = r"""
read_db /r/5_1_grt.odb
set block [ord::get_db_block]
set tech [ord::get_db_tech]
set f [open $::env(OUT).grid w]
foreach inst [$block getInsts] {
  set bb [$inst getBBox]
  puts $f "I [[$inst getMaster] getName] [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax]"
}
set grid [$block getGCellGrid]
set xs [$grid getGridX]
set ys [$grid getGridY]
puts $f "X $xs"
puts $f "Y $ys"
foreach name {%(layers)s} {
  set layer [$tech findLayer $name]
  puts $f "T $name [$layer getDirection] [$layer getPitch] [$layer getWidth] [$layer getSpacing]"
  for {set y 0} {$y < [llength $ys]} {incr y} {
    set cap ""
    set use ""
    for {set x 0} {$x < [llength $xs]} {incr x} {
      lappend cap [expr {int([$grid getCapacity $layer $x $y])}]
      lappend use [expr {int([$grid getUsage $layer $x $y])}]
    }
    puts $f "C $name $y $cap"
    puts $f "U $name $y $use"
  }
}
foreach g [[$block findNet %(net)s] getGuides] {
  set b [$g getBox]
  puts $f "G [[$g getLayer] getName] [$b xMin] [$b yMin] [$b xMax] [$b yMax]"
}
close $f
"""

# The pins of that net and the cells around it, from the routed database.
NET_TCL = r"""
read_db /r/5_route.odb
set block [ord::get_db_block]
set f [open $::env(OUT).net w]
foreach iterm [[$block findNet %(net)s] getITerms] {
  set inst [$iterm getInst]
  set bb [$iterm getBBox]
  set ib [$inst getBBox]
  puts $f "P [$inst getName] [[$inst getMaster] getName] [[$iterm getMTerm] getName] [$iterm isOutputSignal] [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax] [$ib xMin] [$ib yMin] [$ib xMax] [$ib yMax]"
}
foreach inst [$block getInsts] {
  set bb [$inst getBBox]
  puts $f "I [[$inst getMaster] getName] [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax]"
}
close $f
"""


def um(dbu: int | str) -> float:
    return round(int(dbu) / 1000, 3)


def short(master: str) -> str:
    return master.removeprefix(CELL_PREFIX)


def is_backdrop(master: str) -> bool:
    """Tap cells and fillers carry no logic and are left out of the drawings."""
    name = short(master)
    return not (name.startswith("tapvpwrvgnd") or name.startswith("fill") or name.startswith("decap"))


def parse_def_nets(def_text: str) -> list[dict]:
    """Every net of a routed DEF, with its wires and vias in database units."""
    body = def_text[def_text.index("\nNETS ") : def_text.index("\nEND NETS")]
    nets = []
    for chunk in re.split(r"\n\s*- ", body)[1:]:
        head, _, routed = chunk.strip().rstrip(";").partition("+ ROUTED")
        use = re.search(r"\+ USE (\w+)", head)
        rule = re.search(r"\+ NONDEFAULTRULE (\w+)", head)
        wires, vias = [], []
        for path in re.split(r"\bNEW\b", routed):
            toks = path.split()
            if not toks:
                continue
            layer, i, prev = toks[0], 1, None
            if i < len(toks) and toks[i] == "TAPER":
                i += 1
            while i < len(toks):
                t = toks[i]
                if t == "(":
                    j = toks.index(")", i)
                    x = prev[0] if toks[i + 1] == "*" else int(toks[i + 1])
                    y = prev[1] if toks[i + 2] == "*" else int(toks[i + 2])
                    if prev is not None and (x, y) != prev:
                        wires.append((layer, prev[0], prev[1], x, y))
                    prev = (x, y)
                    i = j + 1
                elif t == "RECT":
                    i = toks.index(")", i) + 1
                elif t in ("+", ";"):
                    break
                else:
                    vias.append((t, prev[0], prev[1]))
                    i += 1
        nets.append(
            {
                "name": head.split()[0],
                "pins": re.findall(r"\( (\S+) (\S+) \)", head),
                "use": use.group(1) if use else "SIGNAL",
                "rule": rule.group(1) if rule else None,
                "wires": wires,
                "vias": vias,
            }
        )
    return nets


def openroad(spec: dict, script: str, suffix: str) -> list[str]:
    """Run one Tcl script on a design's results and return the lines it wrote."""
    design = spec["id"]
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        (out / "run.tcl").write_text(script)
        docker(
            ORFS_IMAGE,
            [(WORK / design / "results", "/r", "ro"), (out, "/out", "rw")],
            f"export OUT=/out/dump; {OPENROAD} -no_init -exit /out/run.tcl > /out/run.log 2>&1 || (tail -30 /out/run.log; exit 1)",
        )
        return (out / f"dump.{suffix}").read_text().splitlines()


def grid_dump(spec: dict, net: str) -> dict:
    lines = openroad(spec, GRID_TCL % {"layers": " ".join(ROUTING_LAYERS), "net": net}, "grid")
    cells = {"x": [], "y": [], "w": []}
    row_height = 0.0
    xs: list[int] = []
    ys: list[int] = []
    layers: dict[str, dict] = {}
    guides = []
    for line in lines:
        kind, _, rest = line.partition(" ")
        f = rest.split()
        if kind == "I":
            if is_backdrop(f[0]):
                cells["x"].append(round(int(f[1]) / 10))
                cells["y"].append(round(int(f[2]) / 10))
                cells["w"].append(round((int(f[3]) - int(f[1])) / 10))
                row_height = um(int(f[4]) - int(f[2]))
        elif kind == "X":
            xs = [int(v) for v in f]
        elif kind == "Y":
            ys = [int(v) for v in f]
        elif kind == "T":
            layers[f[0]] = {
                "name": f[0],
                "direction": f[1].lower(),
                "pitchUm": um(f[2]),
                "widthUm": um(f[3]),
                "spacingUm": um(f[4]),
                "capacity": [],
                "usage": [],
            }
        elif kind in ("C", "U"):
            layers[f[0]]["capacity" if kind == "C" else "usage"].extend(int(v) for v in f[2:])
        elif kind == "G":
            guides.append({"layer": f[0], "box": [um(v) for v in f[1:5]]})
    assert xs and ys and guides, f"{spec['id']}: empty grid dump"
    for layer in layers.values():
        assert len(layer["capacity"]) == len(xs) * len(ys) == len(layer["usage"])
    return {"cells": cells, "rowHeightUm": row_height, "xs": xs, "ys": ys, "layers": [layers[n] for n in ROUTING_LAYERS], "guides": guides}


def net_dump(spec: dict, net: dict, guides: list[dict]) -> dict:
    """The showcase net: pins and nearby cells from the database, wires and vias from the DEF."""
    lines = openroad(spec, NET_TCL % {"net": net["name"]}, "net")
    xs = [c for w in net["wires"] for c in (w[1], w[3])] + [int(v * 1000) for g in guides for v in (g["box"][0], g["box"][2])]
    ys = [c for w in net["wires"] for c in (w[2], w[4])] + [int(v * 1000) for g in guides for v in (g["box"][1], g["box"][3])]
    box = [min(xs), min(ys), max(xs), max(ys)]
    pins, cells = [], []
    for line in lines:
        kind, _, rest = line.partition(" ")
        f = rest.split()
        if kind == "P":
            pins.append(
                {
                    "instance": f[0],
                    "cell": short(f[1]),
                    "pin": f[2],
                    "driver": f[3] == "1",
                    "box": [um(v) for v in f[4:8]],
                    "cellBox": [um(v) for v in f[8:12]],
                }
            )
        elif kind == "I" and is_backdrop(f[0]):
            x0, y0, x1, y1 = (int(v) for v in f[1:5])
            if x1 > box[0] and x0 < box[2] and y1 > box[1] and y0 < box[3]:
                cells.append([um(x0), um(y0), um(x1), um(y1)])
    assert len(pins) == len(net["pins"]), f"{spec['id']}: pins of {net['name']} differ between DEF and database"
    assert sum(p["driver"] for p in pins) == 1
    vias = []
    for name, x, y in net["vias"]:
        lower, upper = VIA_LAYERS[name[:4]]
        vias.append({"name": name, "from": lower, "to": upper, "x": um(x), "y": um(y)})
    wires = [{"layer": layer, "from": [um(x1), um(y1)], "to": [um(x2), um(y2)]} for layer, x1, y1, x2, y2 in net["wires"]]
    length = sum(abs(w[3] - w[1]) + abs(w[4] - w[2]) for w in net["wires"]) / 1000
    return {
        "name": net["name"],
        "box": [um(v) for v in box],
        "pins": pins,
        "cells": cells,
        "guides": guides,
        "wires": wires,
        "vias": vias,
        "lengthUm": round(length, 2),
        "lengthByLayer": {
            layer: round(sum(abs(w[3] - w[1]) + abs(w[4] - w[2]) for w in net["wires"] if w[0] == layer) / 1000, 2)
            for layer in sorted({w[0] for w in net["wires"]})
        },
    }


def tracks(def_text: str) -> dict:
    """Where the tracks of each layer lie, in its own direction. A horizontal layer's tracks are a list of y values."""
    found: dict[str, dict] = {}
    for axis, start, count, step, layer in re.findall(r"TRACKS ([XY]) (\d+) DO (\d+) STEP (\d+) LAYER (\w+) ;", def_text):
        found.setdefault(layer, {})[axis] = {"startUm": um(start), "count": int(count), "stepUm": um(step)}
    return found


def global_log(spec: dict) -> dict:
    design = spec["id"]
    text = (WORK / design / "logs" / "5_1_grt.log").read_text()
    lines = text.splitlines()

    def value(pattern: str) -> int:
        return int(re.search(pattern, text).group(1))

    resources = []
    start = find(lines, r"Routing resources analysis")
    for line in lines[start : start + 12]:
        m = re.match(r"(li1|met\d)\s+(Vertical|Horizontal)\s+(\d+)\s+(\d+)\s+([\d.]+)%", line)
        if m and m.group(1) != "li1":
            resources.append({"layer": m.group(1), "direction": m.group(2).lower(), "original": int(m.group(3)), "derated": int(m.group(4)), "reductionPct": float(m.group(5))})

    congestion = []
    total = None
    start = find(lines, r"Final congestion report")
    for line in lines[start : start + 12]:
        m = re.match(r"(li1|met\d|Total)\s+(\d+)\s+(\d+)\s+([\d.]+)%\s+(\d+) /\s+(\d+) /\s+(\d+)", line)
        if not m:
            continue
        row = {"layer": m.group(1), "resource": int(m.group(2)), "demand": int(m.group(3)), "usagePct": float(m.group(4)), "overflow": int(m.group(7))}
        if m.group(1) == "Total":
            total = row
        elif m.group(1) != "li1":
            congestion.append(row)
    assert len(resources) == len(congestion) == len(ROUTING_LAYERS) and total
    assert [r["derated"] for r in resources] == [c["resource"] for c in congestion], f"{design}: resource tables disagree"

    metrics = json.loads((WORK / design / "logs" / "5_1_grt.json").read_text())
    antenna_found = [int(n) for n in re.findall(r"GRT-0012\] Found (\d+) antenna violations", text)]
    jumpers = re.search(r"Inserted (\d+) jumpers", text)
    diodes = re.search(r"GRT-0015\] Inserted (\d+) diodes", text)
    assert antenna_found[-1] == 0 and metrics["globalroute__antenna__violating__nets"] == 0
    assert (int(diodes.group(1)) if diodes else 0) == metrics["globalroute__antenna_diodes_count"]
    return {
        "minLayer": re.search(r"Min routing layer: (\w+)", text).group(1),
        "maxLayer": re.search(r"Max routing layer: (\w+)", text).group(1),
        "nets": value(r"Routed nets: (\d+)"),
        "clockNets": value(r"Found (\d+) clock nets"),
        "maxDegree": value(r"Maximum degree: (\d+)"),
        "wirelengthUm": value(r"Total wirelength: (\d+) um"),
        "vias": value(r"Final number of vias: (\d+)"),
        "extraIterations": len(re.findall(r"GRT-0102\] Start extra iteration", text)),
        "resources": resources,
        "congestion": congestion,
        "total": total,
        "repair": {
            "buffers": metrics["globalroute__design__instance__count__setup_buffer"],
            "moves": metrics["globalroute__repair_timing__dpl__total__moves"],
        },
        "antenna": {
            "found": antenna_found[0],
            "jumpers": int(jumpers.group(1)) if jumpers else 0,
            "diodes": int(diodes.group(1)) if diodes else 0,
        },
    }


def detailed_log(spec: dict, nets: list[dict]) -> dict:
    design = spec["id"]
    text = (WORK / design / "logs" / "5_2_route.log").read_text()
    lines = text.splitlines()

    runs: list[dict] = []
    i = 0
    while i < len(lines):
        m = re.search(r"DRT-0195\] Start (\d+)\w\w (optimization|guides tiles) iteration", lines[i])
        if not m:
            i += 1
            continue
        if m.group(1) == "0":
            runs.append({"iterations": []})
        j = find(lines, r"DRT-0199\]\s+Number of violations = (\d+)", i)
        violations = int(re.search(r"= (\d+)", lines[j]).group(1))
        kinds = []
        k = j + 1
        if lines[k].startswith("Viol/Layer"):
            columns = lines[k].split()[1:]
            k += 1
            while not lines[k].startswith("[INFO"):
                parts = lines[k].split()
                counts = [int(v) for v in parts[-len(columns) :]]
                kinds.append({"kind": " ".join(parts[: -len(columns)]), "count": sum(counts), "byLayer": {c: n for c, n in zip(columns, counts) if n}})
                k += 1
            assert sum(kd["count"] for kd in kinds) == violations, f"{design}: violation table does not add up"
        w = find(lines, r"^Total wire length = (\d+) um", j)
        v = find(lines, r"^Total number of vias = (\d+)", j)
        runs[-1]["iterations"].append(
            {
                "violations": violations,
                "kinds": kinds,
                "wirelengthUm": int(re.search(r"= (\d+)", lines[w]).group(1)),
                "vias": int(re.search(r"= (\d+)", lines[v]).group(1)),
            }
        )
        i = j + 1

    end = len(lines) - 1 - next(n for n, line in enumerate(reversed(lines)) if "DRT-0198] Complete detail routing" in line)
    by_layer = []
    for line in lines[end : end + 10]:
        m = re.match(r"Total wire length on LAYER (\w+) = (\d+) um", line)
        if m and m.group(1) != "li1":
            by_layer.append({"layer": m.group(1), "um": int(m.group(2))})
    total = int(re.search(r"Total wire length = (\d+) um", lines[end + 1]).group(1))
    vias_total = int(re.search(r"Total number of vias = (\d+)", lines[find(lines, r"^Total number of vias", end)]).group(1))
    up = find(lines, r"^Up-via summary", end)
    vias_by_layer = []
    for line in lines[up + 2 : up + 12]:
        m = re.match(r"\s+(li1|met\d)\s+(\d+)$", line)
        if m:
            vias_by_layer.append({"from": m.group(1), "count": int(m.group(2))})

    # The routed DEF must say the same thing as the log, layer by layer.
    def_length: dict[str, int] = {}
    def_vias: dict[str, int] = {}
    for net in nets:
        for layer, x1, y1, x2, y2 in net["wires"]:
            def_length[layer] = def_length.get(layer, 0) + abs(x2 - x1) + abs(y2 - y1)
        for name, _, _ in net["vias"]:
            lower = VIA_LAYERS[name[:4]][0]
            def_vias[lower] = def_vias.get(lower, 0) + 1
    for row in by_layer:
        assert abs(def_length.get(row["layer"], 0) / 1000 - row["um"]) <= 1.5, f"{design}: {row['layer']} length differs between log and DEF"
    for row in vias_by_layer:
        assert def_vias.get(row["from"], 0) == row["count"], f"{design}: vias above {row['from']} differ between log and DEF"

    metrics = json.loads((WORK / design / "logs" / "5_2_route.json").read_text())
    assert metrics["detailedroute__route__drc_errors"] == 0 and runs[-1]["iterations"][-1]["violations"] == 0
    assert metrics["detailedroute__route__wirelength"] == total and metrics["detailedroute__route__vias"] == vias_total
    assert sum(r["um"] for r in by_layer) in range(total - 3, total + 4)
    assert sum(r["count"] for r in vias_by_layer) == vias_total
    report = (WORK / design / "reports" / "5_route_drc.rpt").read_text()
    assert report.strip() == "", f"{design}: the routing violation report is not empty"

    antenna = re.search(r"GRT-0012\] Found (\d+) antenna violations", text)
    diodes = re.search(r"GRT-0015\] Inserted (\d+) diodes", text)
    assert (int(diodes.group(1)) if diodes else 0) == metrics["detailedroute__antenna_diodes_count"]
    return {
        "runs": runs,
        "guides": int(re.search(r"Number of guides:\s+(\d+)", text).group(1)),
        "pins": int(re.search(r"#stdCellPinCnt\s+= (\d+)", text).group(1)),
        "nets": metrics["detailedroute__route__net"],
        "wirelengthUm": total,
        "byLayer": by_layer,
        "vias": vias_total,
        "viasByLayer": vias_by_layer,
        "seconds": int(re.search(r"Took (\d+) seconds: detailed_route", text).group(1)),
        "antenna": {"found": int(antenna.group(1)) if antenna else 0, "diodes": int(diodes.group(1)) if diodes else 0},
    }


def stage_timing(spec: dict) -> list[dict]:
    out = []
    for step, prefix, label in STAGES:
        metrics = json.loads((WORK / spec["id"] / "logs" / f"{step}.json").read_text())
        out.append(
            {
                "id": prefix,
                "label": label,
                "setupSlackNs": round(metrics[f"{prefix}__timing__setup__ws"], 4),
                "failingEndpoints": metrics[f"{prefix}__timing__drv__setup_violation_count"],
                "holdViolations": metrics[f"{prefix}__timing__drv__hold_violation_count"],
            }
        )
    return out


def runtimes(spec: dict) -> dict:
    """Wall-clock time of every step, from the last line each log prints about itself."""
    steps = {}
    for log in sorted((WORK / spec["id"] / "logs").glob("[1-6]_*.log")):
        m = re.findall(r"Elapsed time: (?:(\d+):)?(\d+):([\d.]+)\[h:\]min:sec", log.read_text())
        if m:
            h, mnt, sec = m[-1]
            steps[log.stem] = round(int(h or 0) * 3600 + int(mnt) * 60 + float(sec), 2)
    total = sum(steps.values())
    return {
        "globalS": steps["5_1_grt"],
        "detailedS": steps["5_2_route"],
        "totalS": round(total, 1),
        "routingPct": round(100 * (steps["5_1_grt"] + steps["5_2_route"]) / total, 1),
    }


def design_data(spec: dict) -> dict:
    design = spec["id"]
    results = WORK / design / "results"
    def_text = (results / "5_route.def").read_text()
    nets = parse_def_nets(def_text)
    net = next(n for n in nets if n["name"] == SHOWCASE[design])
    assert net["use"] == "SIGNAL" and {w[0] for w in net["wires"]} == {"met1", "met2"}, f"{design}: showcase net changed"

    grid = grid_dump(spec, net["name"])
    die = [um(v) for v in re.search(r"DIEAREA \( (\d+) (\d+) \) \( (\d+) (\d+) \)", def_text).groups()]
    step = re.search(r"GCELLGRID X 0 DO (\d+) STEP (\d+) ;", def_text)
    assert int(step.group(1)) == len(grid["xs"]), f"{design}: tile grid differs between DEF and database"

    glob = global_log(spec)
    detail = detailed_log(spec, nets)
    place = json.loads((WORK / design / "logs" / "3_5_place_dp.json").read_text())
    clock_nets = [n for n in nets if n["use"] == "CLOCK"]
    out = {
        "id": design,
        "designName": spec["designName"],
        "name": spec["name"],
        "die": die,
        "rowHeightUm": grid["rowHeightUm"],
        "cells": grid["cells"],
        "grid": {
            "stepUm": um(step.group(2)),
            "xs": [um(v) for v in grid["xs"]],
            "ys": [um(v) for v in grid["ys"]],
            "layers": grid["layers"],
        },
        "tracks": tracks(def_text),
        "global": glob,
        "detailed": detail,
        "net": net_dump(spec, net, grid["guides"]),
        "clockNets": {
            "count": len(clock_nets),
            "withRule": sum(1 for n in clock_nets if n["rule"]),
            "layers": sorted({w[0] for n in clock_nets for w in n["wires"]}),
        },
        "placementEstimateUm": round(place["detailedplace__dpl__route__wirelength__estimated"]),
        "timing": stage_timing(spec),
        "runtime": runtimes(spec),
    }
    fullest = max(
        (u / c, layer["name"]) for layer in grid["layers"] for u, c in zip(layer["usage"], layer["capacity"]) if c
    )
    print(
        f"  {design}: {len(grid['xs'])} x {len(grid['ys'])} tiles, {glob['nets']} nets, fullest tile {fullest[0]:.0%} on {fullest[1]}, "
        f"{[it['violations'] for run in detail['runs'] for it in run['iterations']]} violations, "
        f"{detail['wirelengthUm']} um, {detail['vias']} vias, net {out['net']['name']} {out['net']['lengthUm']} um"
    )
    return out


def grt_log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    command = find(l, r"^global_route -congestion_report_file")
    pitch = find(l, r"GRT-0088\] Layer li1")
    nets = find(l, r"GRT-0003\] Macros")
    resources = find(l, r"Routing resources analysis")
    congestion = find(l, r"Final congestion report")
    length = find(l, r"GRT-0018\] Total wirelength")
    repair = find(l, r"^Repair setup and hold violations")
    incremental = find(l, r"^global_route -start_incremental", repair)
    antenna = find(l, r"^Repair antennas")
    return [
        ("gr-command", command, command),
        ("gr-layers", command + 1, command + 3),
        ("gr-pitch", pitch, pitch + 5),
        ("gr-nets", nets, nets + 4),
        ("gr-resources", resources, resources + 10),
        ("gr-congestion", congestion, congestion + 10),
        ("gr-length", length, length + 1),
        ("gr-repair", repair, repair + 2),
        ("gr-incremental", incremental, find(l, r"^global_route -end_incremental", incremental)),
        ("gr-antenna", antenna, antenna + 1),
    ]


def guide_picks(l: list[str]) -> list[tuple[str, int, int]]:
    net = find(l, rf"^{SHOWCASE['gcd']}$")
    end = find(l, r"^\)$", net)
    met2 = find(l, r" met2$", net)
    # The notes in the course describe these lines by their layer, so the layers are checked here.
    assert l[net + 2] == "55200 69000 69000 80025 met1" and l[net + 3].endswith(" li1") and l[net + 4].endswith(" li1")
    assert l[met2] == "55200 62100 62100 80025 met2"
    assert net + 4 < met2 < end - 1
    return [
        ("gd-net", net, net + 1),
        ("gd-box", net + 2, net + 2),
        ("gd-pins", net + 3, net + 4),
        ("gd-more", net + 5, met2 - 1),
        ("gd-met2", met2, met2),
        ("gd-end", met2 + 1, end),
    ]


def drt_log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    command = find(l, r"^detailed_route ")
    access = find(l, r"^#scanned instances")
    guides = find(l, r"DRT-0157\] Number of guides")
    grid = find(l, r"DRT-0176\] GCELLGRID")
    assign = find(l, r"DRT-0181\] Start track assignment")
    first = find(l, r"DRT-0195\] Start 0th optimization iteration")
    table = find(l, r"DRT-0199\]", first)
    length = find(l, r"^Total wire length = ", table)
    last = find(l, r"DRT-0195\] Start \d\w\w guides tiles iteration")
    clean = find(l, r"DRT-0199\]\s+Number of violations = 0", last)
    done = find(l, r"DRT-0198\] Complete detail routing")
    up = find(l, r"^Up-via summary", done)
    antenna = find(l, r"GRT-0012\] Found \d+ antenna violations", done)
    return [
        ("dr-command", command, command),
        ("dr-access", access, access + 5),
        ("dr-guides", guides, guides),
        ("dr-grid", grid, grid + 1),
        ("dr-assign", assign, assign + 3),
        ("dr-first", first, first),
        ("dr-table", table, table + 4),
        ("dr-length", length, length + 6),
        ("dr-last", last, last),
        ("dr-clean", clean, clean),
        ("dr-done", done, done + 6),
        ("dr-vias", up, up + 9),
        ("dr-antenna", antenna, antenna + 2),
    ]


def def_picks(l: list[str]) -> list[tuple[str, int, int]]:
    track = find(l, r"^TRACKS X \d+ DO \d+ STEP \d+ LAYER met1")
    grid = find(l, r"^GCELLGRID X")
    vias = find(l, r"^VIAS ")
    net = find(l, rf"^\s+- {SHOWCASE['gcd']} ")
    first_via = find(l, r"L1M1_PR", net)
    end = find(l, r";\s*$", net)
    clock = find(l, r"^\s+- clknet_0_clk ")
    return [
        ("df-tracks", track, track + 3),
        ("df-grid", grid, grid + 1),
        ("df-viadefs", vias, vias + 1),
        ("df-net", net, net),
        ("df-wires", net + 1, first_via - 1),
        ("df-plugs", first_via, end),
        ("df-clock", clock, clock + 4),
    ]


def main() -> None:
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    print("Baking routing data")
    designs = [design_data(spec) for spec in manifest["specimens"]]
    gcd = WORK / "gcd"
    data = {
        "source": {
            "flow": "OpenROAD-flow-scripts",
            "image": ORFS_IMAGE,
            "pdk": "sky130hd",
        },
        "designs": designs,
        "files": {
            "grtLog": excerpt(gcd / "logs" / "5_1_grt.log", "logs/sky130hd/gcd/base/5_1_grt.log", grt_log_picks),
            "guide": excerpt(gcd / "results" / "route.guide", "results/sky130hd/gcd/base/route.guide", guide_picks),
            "drtLog": excerpt(gcd / "logs" / "5_2_route.log", "logs/sky130hd/gcd/base/5_2_route.log", drt_log_picks),
            "def": excerpt(gcd / "results" / "5_route.def", "results/sky130hd/gcd/base/5_route.def", def_picks),
        },
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"wrote {OUT_PATH.relative_to(PUBLIC_DATA.parent.parent)} ({OUT_PATH.stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
