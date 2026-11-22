#!/usr/bin/env python3
"""
Bake the data behind the Clock Tree topic into public/data/clock-tree/design.json.

  designs   For micro_pipe, gcd and riscv32i, all from the database the flow wrote after
            clock tree synthesis (4_cts.odb):
            cells     Where every cell sits, for the backdrop of the drawing.
            nodes     The clock buffers, each with its parent, its depth in the tree,
                      the load on its output and when the clock edge reaches its input.
            sinks     Every clock pin the tree feeds, with the buffer that drives it and
                      the time at which the rising clock edge arrives there. The times
                      are read from OpenSTA, pin by pin, and their extremes are checked
                      against OpenSTA's own report_clock_latency.
            before    The clock net as it was after placement (3_place.odb): one net
                      from the pin to every flip-flop, with its capacitance.
            log       What clock tree synthesis and the repair after it printed.
            stages    Skew and slack at the end of each later step, from the metrics
                      files the flow writes next to each log.
            power     The share of the clock network in the flow's power report.
  library   Limits of the clock buffers in the Liberty file.
  files     Verbatim, line-numbered excerpts for the annotated file viewer.

Inputs:
  eda/work/<design>/{results,logs,reports}   outputs of eda/scripts/run_orfs.sh
  eda/work/pdk/*.lib                         the Liberty file, copied out of the flow image by run_orfs.sh
  public/data/manifest.json                  from bake_all.py

Tool, run through Docker from the host:
  openroad/orfs:26Q4-529-gf5504444e (OpenROAD, OpenSTA)

Run from the repository root:
  python3 eda/scripts/bake_clock_tree.py
"""

from __future__ import annotations

import json
import re
import tempfile
from pathlib import Path

from bake_placement import CELL_PREFIX, HOST_LIB, OPENROAD, PLATFORM, lib_cell
from bake_rtl import ORFS_IMAGE, ORFS_LIB, PUBLIC_DATA, WORK, docker, excerpt, find

OUT_PATH = PUBLIC_DATA / "clock-tree" / "design.json"
CLOCK_PORT = "clk"

STAGES = [
    ("4_1_cts", "cts", "Clock tree"),
    ("5_1_grt", "globalroute", "Global routing"),
    ("6_report", "finish", "Finished"),
]

# Everything on the clock nets after clock tree synthesis, with OpenSTA's arrival time at every load.
TREE_TCL = r"""
read_liberty %(lib)s
read_db /r/4_cts.odb
read_sdc /r/4_cts.sdc
source %(platform)s/setRC.tcl
estimate_parasitics -placement
set block [ord::get_db_block]
set f [open $::env(OUT).tree w]
foreach inst [$block getInsts] {
  set bb [$inst getBBox]
  puts $f "I [$inst getName] [[$inst getMaster] getName] [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax]"
}
set bb [[$block findBTerm %(port)s] getBBox]
puts $f "P %(port)s [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax]"
foreach net [$block getNets] {
  if { [$net getSigType] ne "CLOCK" } { continue }
  report_net -digits 5 [$net getName] >> $::env(OUT).nets
  foreach iterm [$net getITerms] {
    set inst [[$iterm getInst] getName]
    set pin [[$iterm getMTerm] getName]
    if { [$iterm isOutputSignal] } {
      puts $f "D [$net getName] $inst $pin"
    } else {
      set sta_pin [get_pins "$inst/$pin"]
      puts $f "L [$net getName] $inst $pin [get_property $sta_pin arrival_max_rise] [get_property $sta_pin arrival_min_rise] [get_property $sta_pin slew_max_rise]"
    }
  }
}
close $f
report_clock_latency -digits 4 > $::env(OUT).latency
""" % {"lib": ORFS_LIB, "platform": PLATFORM, "port": CLOCK_PORT}

# The same clock before the tree: one net, as placement left it.
BEFORE_TCL = r"""
read_liberty %(lib)s
read_db /r/3_place.odb
read_sdc /r/3_place.sdc
source %(platform)s/setRC.tcl
estimate_parasitics -placement
report_net -digits 5 %(port)s > $::env(OUT).before
""" % {"lib": ORFS_LIB, "platform": PLATFORM, "port": CLOCK_PORT}


def is_flop(master: str) -> bool:
    return bool(re.search(r"__(s?df|edf|dl)", master))


def net_report(text: str) -> dict[str, dict]:
    """OpenSTA's report_net, one block per net: capacitance in fF and the number of loads."""
    out = {}
    for block in re.split(r"^Net ", text, flags=re.M)[1:]:
        name = block.split("\n", 1)[0].strip()

        def high(label: str) -> float:
            value = re.search(rf"{label} capacitance: ([\d.]+)(?:-([\d.]+))?", block)
            return float(value.group(2) or value.group(1)) * 1000

        out[name] = {
            "pinFf": round(high("Pin"), 2),
            "wireFf": round(high("Wire"), 2),
            "totalFf": round(high("Total"), 2),
            "loads": int(re.search(r"Number of loads: (\d+)", block).group(1)),
        }
    return out


def latency_report(text: str, clock: str) -> dict:
    """The rise to rise block of report_clock_latency for the design's clock."""
    block = text.split(f"Clock {clock}\n", 1)[1].split("fall -> fall", 1)[0]
    low = re.search(r"^\s*([\d.]+)\s+network latency (\S+)$", block, re.M)
    high = re.search(r"^\s+([\d.]+) network latency (\S+)$", block.split(low.group(0), 1)[1], re.M)
    skew = re.search(r"([\d.]+) skew", block)
    return {
        "minNs": float(low.group(1)),
        "minSink": low.group(2),
        "maxNs": float(high.group(1)),
        "maxSink": high.group(2),
        "skewNs": float(skew.group(1)),
    }


def clock_tree(spec: dict, out: Path) -> dict:
    base = WORK / spec["id"]
    tag = spec["id"]
    (out / "tree.tcl").write_text(TREE_TCL)
    (out / "before.tcl").write_text(BEFORE_TCL)
    docker(
        ORFS_IMAGE,
        [(base / "results", "/r", "ro"), (out, "/out", "rw")],
        f"OUT=/out/{tag} {OPENROAD} -no_init -exit /out/tree.tcl > /out/{tag}.log 2>&1 && "
        f"OUT=/out/{tag} {OPENROAD} -no_init -exit /out/before.tcl > /out/{tag}_before.log 2>&1 && chmod a+rw /out/*",
    )

    insts: dict[str, tuple] = {}
    drivers: dict[str, str] = {}
    loads: list[tuple] = []
    port = None
    for line in (out / f"{tag}.tree").read_text().splitlines():
        kind, *rest = line.split()
        if kind == "I":
            insts[rest[0]] = (rest[1], *map(int, rest[2:]))
        elif kind == "P":
            port = [int(v) for v in rest[1:]]
        elif kind == "D":
            drivers[rest[0]] = rest[1]
        else:
            loads.append((rest[0], rest[1], rest[2], float(rest[3]), float(rest[4]), float(rest[5])))
    nets = net_report((out / f"{tag}.nets").read_text())
    before = net_report((out / f"{tag}.before").read_text())[CLOCK_PORT]

    def centre(name: str) -> tuple[float, float]:
        _, x0, y0, x1, y1 = insts[name]
        return round((x0 + x1) / 2000, 2), round((y0 + y1) / 2000, 2)

    # A buffer of the tree is an instance that drives a clock net. Its parent drives the net it listens to.
    buffer_names = sorted(set(drivers.values()))
    listens = {inst: (net, arrival) for net, inst, _pin, arrival, _lo, _slew in loads if inst in buffer_names}
    out_net = {inst: net for net, inst in drivers.items()}

    def depth(name: str) -> int:
        parent = drivers.get(listens[name][0])
        return 0 if parent is None else 1 + depth(parent)

    order = sorted(buffer_names, key=lambda n: (depth(n), n))
    index = {name: i for i, name in enumerate(order)}
    nodes = []
    for name in order:
        net, arrival = listens[name]
        x, y = centre(name)
        nodes.append({
            "name": name,
            "cell": insts[name][0].removeprefix(CELL_PREFIX),
            "x": x,
            "y": y,
            "parent": index.get(drivers.get(net), -1),
            "depth": depth(name),
            "fanout": nets[out_net[name]]["loads"],
            "loadFf": nets[out_net[name]]["totalFf"],
            "arrivalNs": round(arrival, 4),
        })
    assert sum(1 for n in nodes if n["parent"] == -1) == 1, "expected a single root buffer"
    assert all(n["cell"].startswith("clkbuf_") for n in nodes), f"{tag}: a cell of the tree is not a clock buffer"

    # Everything else on a clock net is a sink: a flip-flop, or a cell added only to be a load.
    sinks = []
    for net, inst, pin, arrival, arrival_min, slew in loads:
        if inst in index:
            continue
        assert abs(arrival - arrival_min) < 1e-6, f"{inst}: earliest and latest arrival differ"
        x, y = centre(inst)
        sinks.append({"name": f"{inst}/{pin}", "x": x, "y": y, "parent": index[drivers[net]], "arrivalNs": round(arrival, 4), "slewNs": round(slew, 4), "dummy": not is_flop(insts[inst][0])})
    sinks.sort(key=lambda s: (s["dummy"], s["parent"], s["name"]))
    flops = [s for s in sinks if not s["dummy"]]

    sdc = (base / "results" / "3_place.sdc").read_text()
    clock = re.search(rf"^create_clock -name (\S+) -period ([\d.]+) \[get_ports \{{{CLOCK_PORT}\}}\]", sdc, re.M)
    clock_name, period = clock.group(1), float(clock.group(2))
    latency = latency_report((out / f"{tag}.latency").read_text(), clock_name)
    earliest = min(flops, key=lambda s: s["arrivalNs"])
    latest = max(flops, key=lambda s: s["arrivalNs"])
    assert abs(earliest["arrivalNs"] - latency["minNs"]) < 2e-4 and abs(latest["arrivalNs"] - latency["maxNs"]) < 2e-4, (
        f"{tag}: per-pin arrivals {earliest['arrivalNs']}..{latest['arrivalNs']} do not match report_clock_latency {latency}"
    )

    # The backdrop: every cell, with the ones on the clock marked.
    on_clock = {s["name"].rsplit("/", 1)[0]: ("d" if s["dummy"] else "f") for s in sinks}

    def kind(name: str) -> str:
        if "tapvpwrvgnd" in insts[name][0]:
            return "t"
        if name in index:
            return "k"
        return on_clock.get(name, "c")

    names = sorted(insts, key=lambda n: (kind(n) != "t", n))
    cells = {
        "x": [round(insts[n][1] / 10) for n in names],
        "y": [round(insts[n][2] / 10) for n in names],
        "w": [round((insts[n][3] - insts[n][1]) / 10) for n in names],
        "kind": "".join(kind(n) for n in names),
    }

    log = cts_log(spec)
    assert log["lecPassed"] and log["holdViolations"] == 0, f"{tag}: the page says repair passed its equivalence check and hold is clean"
    assert log["buffers"] == len(nodes), f"{tag}: the log created {log['buffers']} buffers, the database has {len(nodes)}"
    assert log["flops"] == len(flops) == before["loads"], f"{tag}: sink counts disagree"
    assert log["dummyLoads"] == len(sinks) - len(flops), f"{tag}: dummy load counts disagree"

    assumed = re.search(rf"^set_clock_latency ([\d.]+) \[get_clocks \{{{clock_name}\}}\]", sdc, re.M)
    gp_log = (base / "logs" / "3_3_place_gp.log").read_text()
    die = re.search(r"GPL-0012\] Die BBox:\s+\(\s*([\d.]+)\s+([\d.]+) \) \(\s*([\d.]+)\s+([\d.]+) \)", gp_log)
    core = re.search(r"GPL-0004\] CoreBBox: \(\s*([\d.]+)\s+([\d.]+) \) \(\s*([\d.]+)\s+([\d.]+) \)", gp_log)
    row = re.search(r"GPL-0003\] SiteSize: \(\s*[\d.]+\s+([\d.]+) \)", gp_log)

    return {
        "die": [float(v) for v in die.groups()],
        "core": [float(v) for v in core.groups()],
        "rowHeightUm": float(row.group(1)),
        "clock": {"name": clock_name, "periodNs": period},
        "port": [round((port[0] + port[2]) / 2000, 2), round((port[1] + port[3]) / 2000, 2)],
        "cells": cells,
        "nodes": nodes,
        "sinks": {
            "x": [s["x"] for s in sinks],
            "y": [s["y"] for s in sinks],
            "parent": [s["parent"] for s in sinks],
            "arrivalNs": [s["arrivalNs"] for s in sinks],
            "flops": len(flops),
            "dummies": [{"cell": insts[s["name"].rsplit("/", 1)[0]][0].removeprefix(CELL_PREFIX), "parent": s["parent"]} for s in sinks if s["dummy"]],
            "earliest": sinks.index(earliest),
            "latest": sinks.index(latest),
            "slowestEdgeNs": max(s["slewNs"] for s in flops),
        },
        "before": before,
        "latency": {**latency, "assumedNs": float(assumed.group(1)) if assumed else None},
        "log": log,
        "stages": stage_metrics(spec),
        "power": power_share(spec),
    }


def cts_log(spec: dict) -> dict:
    text = (WORK / spec["id"] / "logs" / "4_1_cts.log").read_text()

    def num(pattern: str, cast=int):
        match = re.search(pattern, text, re.M)
        assert match, f"{spec['id']}: {pattern} not in the clock tree log"
        return cast(match.group(1))

    legal = re.findall(r"DPL-0501\] Legalized with (\d+) moves", text)
    final = re.search(r"^\s+final \|\s+(\d+) \|\s+(\d+) \|\s+(\d+) \|\s+(\d+) \|\s+(\d+) \|\s+\+?([\d.]+)% \|\s+(-?[\d.]+) \|\s+(-?[\d.]+) \|\s+(\d+) \|", text, re.M)
    start = re.search(r"^\s+0\*? \|\s+0 \|\s+0 \|\s+0 \|\s+0 \|\s+0 \|\s+\+0\.0% \|\s+(-?[\d.]+) \|\s+(-?[\d.]+) \|\s+(\d+) \|", text, re.M)
    repair = None
    if final:
        repair = {
            "removed": int(final.group(1)),
            "resized": int(final.group(2)),
            "inserted": int(final.group(3)),
            "pinSwaps": int(final.group(5)),
            "areaPct": float(final.group(6)),
            "wnsBeforeNs": float(start.group(1)),
            "wnsAfterNs": float(final.group(7)),
            "failingBefore": int(start.group(3)),
            "failingAfter": int(final.group(9)),
        }
    return {
        "command": num(r"^(clock_tree_synthesis .+)$", str),
        "rootBuffer": num(r"CTS-0050\] Root buffer is (\S+?)\.$", str).removeprefix(CELL_PREFIX),
        "sinkBuffer": num(r"CTS-0051\] Sink buffer is (\S+?)\.$", str).removeprefix(CELL_PREFIX),
        "flops": num(r"CTS-0010\]\s+Clock net \"clk\" has (\d+) sinks"),
        "buffers": num(r"CTS-0018\]\s+Created (\d+) clock buffers"),
        "minPathBuffers": num(r"CTS-0012\]\s+Minimum number of buffers in the clock path: (\d+)"),
        "maxPathBuffers": num(r"CTS-0013\]\s+Maximum number of buffers in the clock path: (\d+)"),
        "levels": num(r"CTS-0017\]\s+Max level of the clock tree: (\d+)"),
        "dummyLoads": num(r"CTS-0207\]\s+Dummy loads inserted (\d+)"),
        "averageSinkWireUm": num(r"CTS-0101\]\s+Average sink wire length ([\d.]+) um", float),
        "movesAfterTree": int(legal[0]),
        "repair": repair,
        "holdViolations": 0 if "RSZ-0033] No hold violations found" in text else None,
        "lecPassed": "Repair timing output passed lec test" in text,
    }


def stage_metrics(spec: dict) -> list[dict]:
    rows = []
    for step, prefix, label in STAGES:
        m = json.loads((WORK / spec["id"] / "logs" / f"{step}.json").read_text())
        rows.append({
            "id": step,
            "label": label,
            "skewNs": round(m[f"{prefix}__clock__skew__setup"], 4),
            "wsNs": round(m[f"{prefix}__timing__setup__ws"], 4),
            "holdWsNs": round(m[f"{prefix}__timing__hold__ws"], 4),
        })
    return rows


def power_share(spec: dict) -> dict:
    """The Clock row of report_power in the flow's reports, right after the tree and at the end."""
    out = {}
    for key, report in (("afterTree", "4_cts_final.rpt"), ("finished", "6_finish.rpt")):
        text = (WORK / spec["id"] / "reports" / report).read_text()
        block = text.split("report_power", 1)[1]
        clock = re.search(r"^Clock\s+\S+\s+\S+\s+\S+\s+(\S+)\s+([\d.]+)%", block, re.M)
        total = re.search(r"^Total\s+\S+\s+\S+\s+\S+\s+(\S+)\s+100\.0%", block, re.M)
        out[key] = {"clockMw": round(float(clock.group(1)) * 1000, 3), "totalMw": round(float(total.group(1)) * 1000, 3), "clockPct": float(clock.group(2))}
    return out


def library() -> dict:
    lib = HOST_LIB.read_text()
    limits = {}
    for size in (1, 2, 4, 8, 16):
        cell = lib_cell(lib, f"clkbuf_{size}")
        pins = {p.args[0]: p for p in cell.find("pin")}
        limits[f"clkbuf_{size}"] = {
            "maxLoadFf": round(pins["X"].num("max_capacitance") * 1000, 1),
            "inputFf": round(pins["A"].num("capacitance") * 1000, 2),
            "areaUm2": cell.num("area"),
        }
    return {"clockBuffers": limits, "maxSlewNs": float(re.search(r"default_max_transition : ([\d.]+)", lib).group(1))}


# --------------------------------------------------------------------------- #
# Verbatim excerpts for the annotated file viewer
# --------------------------------------------------------------------------- #


def cts_log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    command = find(l, r"^clock_tree_synthesis ")
    sinks = find(l, r"CTS-0007\]")
    level = find(l, r"^ Level 1")
    stop = find(l, r"CTS-0038\]")
    created = find(l, r"CTS-0018\]")
    summary = find(l, r"CTS-0098\]")
    legal = find(l, r"^detailed_placement", summary)
    repair = find(l, r"^repair_timing ")
    table = find(l, r"^\s+Iter\s+\|", repair)
    final = find(l, r"^\s+final \|", table)
    hold = find(l, r"RSZ-0033\]", final)
    lec = find(l, r"passed lec test", hold)
    return [
        ("ct-command", command, command),
        ("ct-buffers", command + 1, find(l, r"CTS-0049\]")),
        ("ct-sinks", sinks, sinks + 1),
        ("ct-levels", level, stop - 1),
        ("ct-stop", stop, stop),
        ("ct-created", created, find(l, r"CTS-0017\]")),
        ("ct-summary", summary, find(l, r"CTS-0207\]")),
        ("ct-legal", legal, legal + 2),
        ("ct-repair", repair, repair),
        ("ct-table", table, table + 5),
        ("ct-final", final, find(l, r"RSZ-0505\]", final) - 1),
        ("ct-hold", hold, hold),
        ("ct-lec", lec, lec),
    ]


def report_picks(l: list[str]) -> list[tuple[str, int, int]]:
    wns = find(l, r"^cts final report_wns")
    period = find(l, r"^cts final report_clock_min_period")
    skew = find(l, r"^cts final report_clock_skew")
    hold = find(l, r"^cts final report_checks -path_delay min")
    launch = find(l, r"clock network delay \(ideal\)", hold)
    capture = find(l, r"clock source latency", hold)
    required = find(l, r"data required time", capture)
    hold_slack = find(l, r"slack \(", required)
    count = find(l, r"^cts final hold_violation_count")
    power = find(l, r"^cts final report_power")
    return [
        ("rp-wns", wns, wns + 2),
        ("rp-period", period, period + 2),
        ("rp-skew", skew, skew + 7),
        ("rp-hold-head", hold, hold + 6),
        ("rp-launch", launch - 1, launch + 1),
        ("rp-network", capture - 1, required - 4),
        ("rp-required", required - 3, hold_slack),
        ("rp-count", count, count + 2),
        ("rp-power", power, power + 9),
    ]


def sdc_picks(l: list[str]) -> list[tuple[str, int, int]]:
    clock = find(l, r"^create_clock -name core_clock")
    virtual = find(l, r"^create_clock -name vclk")
    delay = find(l, r"^set_input_delay")
    return [("sd-clock", clock, clock), ("sd-propagated", clock + 1, clock + 1), ("sd-virtual", virtual, virtual + 1), ("sd-io", delay, delay + 1)]


def def_picks(l: list[str]) -> list[tuple[str, int, int]]:
    rules = find(l, r"^NONDEFAULTRULES")
    root = find(l, r"^\s+- clkbuf_0_clk ")
    load = find(l, r"^\s+- clkload0 ")
    net = find(l, r"^\s+- clk \( PIN clk \)")
    leaf = find(l, r"^\s+- clknet_2_1__leaf_clk ")
    return [
        ("df-rule", rules, find(l, r"^END NONDEFAULTRULES")),
        ("df-buffers", root, root + 4),
        ("df-load", load, load + 2),
        ("df-net", net, net + 1),
        ("df-leaf", leaf, leaf + 1),
    ]


def main() -> None:
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    designs = []
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        for spec in manifest["specimens"]:
            designs.append({"id": spec["id"], "name": spec["name"], "designName": spec["designName"], **clock_tree(spec, out)})
    gcd = WORK / "gcd"
    files = {
        "ctsLog": excerpt(gcd / "logs" / "4_1_cts.log", "logs/sky130hd/gcd/base/4_1_cts.log", cts_log_picks),
        "report": excerpt(gcd / "reports" / "4_cts_final.rpt", "reports/sky130hd/gcd/base/4_cts_final.rpt", report_picks),
        "sdc": excerpt(gcd / "results" / "4_cts.sdc", "results/sky130hd/gcd/base/4_cts.sdc", sdc_picks),
        "def": excerpt(gcd / "results" / "4_cts.def", "results/sky130hd/gcd/base/4_cts.def", def_picks),
    }
    data = {"designs": designs, "library": library(), "files": files}
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")

    print(f"wrote {OUT_PATH.relative_to(PUBLIC_DATA.parent.parent)} ({OUT_PATH.stat().st_size // 1024} kB)")
    for d in designs:
        s = d["sinks"]
        print(f"  {d['id']:<10} {d['log']['command']}")
        print(f"             before {d['before']}")
        print(f"             latency {d['latency']}  slowest edge {s['slowestEdgeNs']}")
        print(f"             flops {s['flops']} dummies {s['dummies']}")
        print(f"             log {d['log']}")
        depths = {}
        for n in d["nodes"]:
            depths.setdefault(n["depth"], []).append(n)
        for level, group in sorted(depths.items()):
            cells = sorted({n["cell"] for n in group})
            print(f"             depth {level}: {len(group)} x {cells}, fanout {min(n['fanout'] for n in group)}..{max(n['fanout'] for n in group)}, load {min(n['loadFf'] for n in group)}..{max(n['loadFf'] for n in group)} fF, arrives {min(n['arrivalNs'] for n in group)}..{max(n['arrivalNs'] for n in group)}")
        for row in d["stages"]:
            print(f"             {row['label']:<16} skew {row['skewNs']:>7} ws {row['wsNs']:>8} hold {row['holdWsNs']:>7}")
        print(f"             power {d['power']}")
    print(f"  library {data['library']}")
    for name, ex in files.items():
        print(f"  excerpt {name}: {ex['lineCount']} lines, {[seg['id'] for seg in ex['segments']]}")


if __name__ == "__main__":
    main()
