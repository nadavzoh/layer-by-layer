#!/usr/bin/env python3
"""
Bake the data behind the Design for Test topic into public/data/test/design.json.

What it produces, and where each part comes from:
  faults   Every place in the routed gcd netlist where a signal could be held at 0 or
           at 1, and how many of them three kinds of test catch (fault_sim.py, the
           course's own simulator, on the flow's netlist and the SKY130 Liberty file).
  scan     gcd and the riscv32i core through the flow a second time with scan put in
           by the tool's own commands (scan_insert.tcl, run as a hook after the first
           global placement). Size, timing and every flip-flop of the layouts with
           and without scan, and the order of every scan chain (scan_trace.tcl).
  pattern  One of the computed patterns pushed through the gcd scan netlist a clock
           cycle at a time by the same simulator: shift in, capture, shift out.
  check    The message of the flow's equivalence check when it compares the netlist
           before scan with the netlist after it, from the first gcd run.
  files    Verbatim, line-numbered excerpts for the annotated file viewer.

Flow runs are kept in eda/work/test/ and are only repeated when missing. The run of
riscv32i with scan took about three quarters of an hour here. The fault simulation
takes about three minutes and is kept in eda/work/test/out/faults.json.

Run from eda/scripts with the project environment, which has the solver:
  ../../.venv/bin/python bake_test.py
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

from bake_late_fixes import OPENROAD, dump
from bake_processes import is_filler
from bake_rtl import EDA, ORFS_IMAGE, PUBLIC_DATA, WORK, docker, excerpt, find
from fault_sim import Design
from liberty_lite import cell_block, parse_group

FLOW = "/OpenROAD-flow-scripts/flow"
TEST = WORK / "test"
OUT = TEST / "out"
OUT_PATH = PUBLIC_DATA / "test" / "design.json"
SKY_LIB = WORK / "pdk" / "sky130_fd_sc_hd__tt_025C_1v80.lib"
PREFIX = "sky130_fd_sc_hd__"

DESIGNS = [
    {"id": "gcd", "name": "gcd", "top": "gcd", "chains": 1, "plain": WORK / "gcd", "scan": TEST / "gcd_scan"},
    {"id": "core", "name": "riscv32i", "top": "riscv", "chains": 8, "plain": WORK / "riscv32i", "scan": TEST / "riscv32i_scan"},
]
RANDOM_PATTERNS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096]


def run_scan_flow(design: dict) -> None:
    """Run the whole flow with the scan hook, unless it has already run."""
    out = design["scan"]
    if (out / "results" / "6_final.odb").exists():
        return
    print(f"  running the flow with scan: {design['name']}")
    out.mkdir(parents=True, exist_ok=True)
    out.chmod(0o777)
    name = design["name"]
    # LEC_CHECK=0: the flow's equivalence check stops the run when it finds the scan pins. See check_data().
    docker(
        ORFS_IMAGE,
        [(EDA / "scripts", "/s", "ro"), (out, "/o", "rw")],
        f"export SCAN_CHAINS={design['chains']}; cd {FLOW};"
        f" make DESIGN_CONFIG=designs/sky130hd/{name}/config.mk POST_GLOBAL_PLACE_SKIP_IO_TCL=/s/scan_insert.tcl LEC_CHECK=0 finish > /o/flow.log 2>&1"
        " || (tail -30 /o/flow.log; exit 1);"
        f" cp -r results/sky130hd/{name}/base /o/results; cp -r logs/sky130hd/{name}/base /o/logs; cp -r reports/sky130hd/{name}/base /o/reports;"
        " chmod -R a+rwX /o",
    )


def short(name: str) -> str:
    """dpath.a_reg.out[3]$_DFFE_PP_ is a_reg[3] on the page."""
    m = re.match(r"(?:\w+\.)*?(\w+)\.out\[(\d+)\]", name)
    return f"{m.group(1)}[{m.group(2)}]" if m else name


def natural(name: str) -> list:
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", name)]


# --------------------------------------------------------------------------- #
# Faults
# --------------------------------------------------------------------------- #


def faults_data() -> tuple[dict, dict]:
    """Returns the figures for the page and the first computed pattern (for pattern_data)."""
    cache = OUT / "faults.json"
    if cache.exists():
        saved = json.loads(cache.read_text())
        return saved["faults"], saved["pattern"]

    design = Design(WORK / "gcd" / "results" / "6_final.v", SKY_LIB, "gcd", "clk")
    total = len(design.faults)
    chain = len(design.flops)
    ones = lambda mask: bin(mask >> 1).count("1")
    has = lambda mask, i: bool((mask >> (i + 1)) & 1)
    # A scan pattern costs one clock cycle for every flip-flop on the chain to shift it in, and one to
    # capture. The answer shifts out while the next pattern shifts in, so only the last one costs extra.
    cycles = lambda patterns: patterns * (chain + 1) + chain

    print("  computed patterns")
    computed = design.computed_patterns(0)
    impossible = {entry["fault"] for entry in computed["impossible"]}
    assert ones(computed["caught"]) + len(impossible) == total

    print("  random patterns")
    random_counts, random_caught = design.scan_test(RANDOM_PATTERNS[-1], RANDOM_PATTERNS)
    assert not any(has(random_caught, i) for i in impossible), "a random pattern caught a fault proved impossible"
    top_up = design.computed_patterns(random_caught)
    assert {entry["fault"] for entry in top_up["impossible"]} == impossible

    print("  functional test")
    computed_cost = cycles(len(computed["patterns"]))
    functional_cycles = sorted({cycles(n) for n in RANDOM_PATTERNS if n <= 1024} | {computed_cost})
    functional_counts, functional_caught = design.functional_test(functional_cycles[-1], functional_cycles, "reset")
    # Anything a test through the pins catches, some scan pattern catches too: the first clock cycle on
    # which the faulty design goes wrong starts from a state the good design was also in.
    assert not any(has(functional_caught, i) for i in impossible), "the functional test caught a fault proved impossible"

    # Where the faults that random patterns never reached sit.
    kind_of = {c.name: c.kind.replace(PREFIX, "") for c in design.logic + design.flops}
    missed = [design.faults[i] for i in range(total) if not has(random_caught, i) and i not in impossible]
    missed_cells = Counter(name for name, _pin, _value in missed)
    never_differs = [e for e in computed["impossible"] if not e["wire_can_differ"]]
    tie = [e for e in never_differs if kind_of[design.faults[e["fault"]][0]].startswith("conb")]

    # The gates with the most missed faults: what do they read?
    driver = {}
    for c in design.logic + design.flops:
        for out in design.library[c.kind].outputs:
            if out in c.pins:
                driver[c.pins[out]] = c
    def sources(cell) -> list[str]:
        found = []
        for pin in design.library[cell.kind].inputs:
            c = driver.get(cell.pins.get(pin, ""))
            while c is not None and kind_of[c.name].startswith(("buf", "clkbuf")):
                c = driver.get(c.pins["A"])
            found.append(short(c.name) if c is not None and c in design.flops else (kind_of[c.name] if c is not None else "pin"))
        return found
    hardest = []
    for name, count in missed_cells.most_common(4):
        cell = next(c for c in design.logic + design.flops if c.name == name)
        hardest.append({"cell": name, "kind": kind_of[name], "faults": count, "reads": sources(cell)})

    # The pattern that the next page follows through the chain: of the computed ones, the one whose bits
    # are most evenly mixed, so that the shift can be seen. A solver left to itself fills in what it need
    # not decide with one value, and the first patterns are nearly all ones.
    shown_held, shown_inputs = min(computed["patterns"], key=lambda p: abs(2 * sum(map(bool, p[0].values())) - chain))
    outputs, captured = design.good_response(shown_held, shown_inputs)
    faults = {
        "design": "gcd",
        "logicCells": len(design.logic),
        "flops": chain,
        "clockCells": len(design.clock_cells),
        "inputPins": len(design.inputs),
        "outputPins": len(design.outputs),
        "faults": total,
        "patternCycles": chain + 1,
        "random": [{"patterns": n, "cycles": cycles(n), "caught": c} for n, c in zip(RANDOM_PATTERNS, random_counts)],
        "computed": {
            "patterns": len(computed["patterns"]),
            "cycles": computed_cost,
            "caught": ones(computed["caught"]),
            "curve": computed["counts"],
        },
        "impossible": {
            "faults": len(impossible),
            "neverDiffers": len(never_differs),
            "tieCells": len(tie),
            "neverSeen": len(impossible) - len(never_differs),
        },
        "topUp": {
            "randomPatterns": RANDOM_PATTERNS[-1],
            "missed": total - ones(random_caught),
            "catchable": len(missed),
            "patterns": len(top_up["patterns"]),
            "hardest": hardest,
        },
        "functional": [{"cycles": n, "caught": c} for n, c in zip(functional_cycles, functional_counts)],
        "functionalMissedCatchable": sum(1 for i in range(total) if not has(functional_caught, i) and i not in impossible),
        "scanOnly": sum(1 for i in range(total) if has(random_caught, i) and not has(functional_caught, i)),
    }
    pattern = {
        "held": shown_held,
        "inputs": shown_inputs,
        "outputs": outputs,
        "captured": captured,
        "caught": ones(design.scan_pattern(shown_held, shown_inputs)),
    }
    cache.write_text(json.dumps({"faults": faults, "pattern": pattern}))
    return faults, pattern


CORE_PATTERNS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024]
# The test through the pins runs on every fault for the cycles of this many scan patterns, and then
# carries on to the cycles of CORE_PINS_LONG patterns for the faults it had not caught by then.
CORE_PINS_PATTERNS = 64
CORE_PINS_LONG = 256
CORE_STAGES = ("random", "pins", "top_up", "computed", "pins_long")


def core_chain_length() -> int:
    """The longest scan chain of the processor core, read from the layout file of its scan build."""
    text = (DESIGNS[1]["scan"] / "results" / "6_final.def").read_text()
    section = text[text.index("\nSCANCHAINS") : text.index("END SCANCHAINS")]
    return max(chain.count("( IN ") for chain in section.split("\n- ")[1:])


def core_stage(name: str, chain: int) -> dict:
    """One stage of the fault count of the processor core, kept in a file of its own.

    The stages take from minutes to an hour. Those that do not need each other can run side by side,
    each started as `python bake_test.py <stage>`. `chain` is the length of the core's scan chains:
    with several chains side by side, one pattern costs as many clock cycles as the longest chain has
    flip-flops, and one more to capture.
    """
    cache = OUT / f"core_{name}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    needs = {"top_up": "random", "pins_long": "pins"}.get(name)
    before = core_stage(needs, chain) if needs else None
    print(f"  core: {name}", flush=True)
    design = Design(WORK / "riscv32i" / "results" / "6_final.v", SKY_LIB, "riscv", "clk")
    total = len(design.faults)
    ones = lambda mask: bin(mask >> 1).count("1")
    cycles = lambda patterns: patterns * (chain + 1) + chain
    report = lambda at, found, proved: print(f"    fault {at} of {total}: {found} patterns, {proved} impossible", flush=True)
    if name == "random":
        # Reset is held off, as a tester would hold it.
        counts, caught = design.scan_test(CORE_PATTERNS[-1], CORE_PATTERNS, fixed={"reset": 0})
        result = {
            "faults": total,
            "logicCells": len(design.logic),
            "flops": len(design.flops),
            "inputPins": len(design.inputs),
            "outputPins": len(design.outputs),
            "points": [{"patterns": n, "cycles": cycles(n), "caught": c} for n, c in zip(CORE_PATTERNS, counts)],
            "caught": hex(caught),
        }
    elif name == "pins":
        at = [cycles(n) for n in CORE_PATTERNS if n <= CORE_PINS_PATTERNS]
        counts, caught = design.functional_test(at[-1], at, "reset")
        result = {"points": [{"cycles": n, "caught": c} for n, c in zip(at, counts)], "caught": hex(caught)}
    elif name == "pins_long":
        # The same test from the same reset with the same random values, for the faults still free.
        seen = int(before["caught"], 16)
        left = [i for i in range(total) if not (seen >> (i + 1)) & 1]
        at = [cycles(n) for n in CORE_PATTERNS if n <= CORE_PINS_LONG]
        counts, caught = design.only(left).functional_test(at[-1], at, "reset")
        done = len(before["points"])
        assert not any(counts[:done]), "the short and the long test through the pins disagree"
        for place, i in enumerate(left):
            if (caught >> (place + 1)) & 1:
                seen |= 1 << (i + 1)
        result = {
            "points": [{"cycles": n, "caught": before["points"][-1]["caught"] + c} for n, c in zip(at, counts)][done:],
            "caught": hex(seen),
        }
    else:
        start = int(before["caught"], 16) if name == "top_up" else 0
        found = design.computed_patterns(start, report)
        assert ones(found["caught"]) + len(found["impossible"]) == total
        result = {
            "patterns": len(found["patterns"]),
            "curve": found["counts"],
            "caught": ones(found["caught"]),
            "impossible": [entry["fault"] for entry in found["impossible"]],
            "wireNeverDiffers": sum(1 for entry in found["impossible"] if not entry["wire_can_differ"]),
        }
    cache.write_text(json.dumps(result))
    return result


def core_faults_data(chain: int) -> dict:
    """The same count for the processor core, put together from its stages."""
    stage = {name: core_stage(name, chain) for name in CORE_STAGES}
    first = stage["random"]
    impossible = set(stage["computed"]["impossible"])
    assert set(stage["top_up"]["impossible"]) == impossible
    has = lambda mask, i: bool((mask >> (i + 1)) & 1)
    pins_caught = int(stage["pins_long"]["caught"], 16)
    for name in ("random", "pins_long"):
        assert not any(has(int(stage[name]["caught"], 16), i) for i in impossible), f"{name} caught a fault proved impossible"
    # RISC-V register 0 always reads as zero. The netlist still holds its 32 flip-flops, each with a
    # cell that ties its enable low: they are never written and nothing ever looks at them.
    design = Design(WORK / "riscv32i" / "results" / "6_final.v", SKY_LIB, "riscv", "clk")
    kind_of = {c.name: c.kind.replace(PREFIX, "") for c in design.logic + design.flops}
    zero = [design.faults[i][0] for i in impossible if design.faults[i][0].startswith("dp.rf.rf[0]")]
    zero_cells = Counter(kind_of[name] for name in set(zero))
    assert set(zero_cells) == {"edfxtp_1", "conb_1"} and zero_cells["edfxtp_1"] == zero_cells["conb_1"] == 32, zero_cells
    return {
        "design": "riscv",
        "patternCycles": chain + 1,
        **{k: first[k] for k in ("faults", "logicCells", "flops", "inputPins", "outputPins")},
        "random": first["points"],
        "functional": stage["pins"]["points"] + stage["pins_long"]["points"],
        "computed": {
            "patterns": stage["computed"]["patterns"],
            "cycles": stage["computed"]["patterns"] * (chain + 1) + chain,
            "caught": stage["computed"]["caught"],
            "curve": stage["computed"]["curve"],
        },
        "impossible": {
            "faults": len(impossible),
            "neverDiffers": stage["computed"]["wireNeverDiffers"],
            "neverSeen": len(impossible) - stage["computed"]["wireNeverDiffers"],
            "registerZero": len(zero),
            "registerZeroFlops": zero_cells["edfxtp_1"],
        },
        "topUp": {"randomPatterns": CORE_PATTERNS[-1], "patterns": stage["top_up"]["patterns"]},
        "functionalMissedCatchable": sum(1 for i in range(first["faults"]) if not has(pins_caught, i) and i not in impossible),
    }


def trace(results: Path, tag: str) -> str:
    log = docker(ORFS_IMAGE, [(EDA / "scripts", "/s", "ro"), (results, "/r", "ro")], f"{OPENROAD} -no_init -exit /s/scan_trace.tcl 2>&1")
    (OUT / f"trace_{tag}.log").write_text(log)
    return log


def build(design: dict, variant: str, areas: dict[str, float]) -> tuple[dict, list[dict], str]:
    """One finished layout: its figures, its flip-flops and the trace log."""
    home = design[variant]
    results = home / "results"
    log = trace(results, f"{design['id']}_{variant}")
    area = re.search(r"^Design area (\d+) um\^2 (\d+)% utilization", log, re.M)
    fastest = re.search(r"^\S*cl(?:oc)?k period_min = (\S+) fmax = (\S+)", log, re.M)
    die = [int(v) for v in re.search(r"^DIE (.+)$", log, re.M).group(1).split()]
    setup_path = log[log.index("SETUPPATH begin") : log.index("SETUPPATH end")]

    flops = []
    for line in re.findall(r"^FLOP (.+)$", log, re.M):
        name, master, x0, y0, x1, y1, source, buffers = line.split()
        flops.append(
            {
                "name": name.replace("\\", ""),
                "master": master.replace(PREFIX, ""),
                "box": [int(x0), int(y0), int(x1) - int(x0), int(y1) - int(y0)],
                "from": source.replace("\\", ""),
                "buffers": int(buffers),
            }
        )
    masters = Counter(f["master"] for f in flops)
    cells = len([c for c in dump([(results / "6_final.odb", "/r/6_final.odb", "ro")])["cells"].values() if not is_filler(c["cell"])])
    wire = int(re.findall(r"^Total wire length = (\d+) um", (home / "logs" / "5_2_route.log").read_text(), re.M)[-1])
    number = lambda tag: (None if (v := re.search(rf"^{tag} (\S+)", log, re.M)) is None or v.group(1) == "none" else round(float(v.group(1)), 3))
    figures = {
        "id": variant,
        "label": "As the flow builds it" if variant == "plain" else "With scan",
        "clockNs": float(re.search(r"^PERIOD (\S+)", log, re.M).group(1)),
        "minPeriodNs": float(fastest.group(1)),
        "setupSlackNs": number("SETUP"),
        "holdSlackNs": number("HOLD"),
        "dataHoldNs": number("DATAHOLD"),
        "scanHoldNs": number("SCANHOLD"),
        "librarySetupNs": -float(re.search(r"^\s*(-?[\d.]+)\s+[\d.]+\s+library setup time", setup_path, re.M).group(1)),
        "worstEndpointCell": re.search(r"/CLK \((\S+)\)", setup_path).group(1).replace(PREFIX, ""),
        "cells": cells,
        "cellAreaUm2": int(area.group(1)),
        "utilization": int(area.group(2)),
        "wireUm": wire,
        "flops": len(flops),
        "flopCells": sorted(masters.items(), key=lambda kv: -kv[1]),
        "flopAreaUm2": round(sum(areas[m] * n for m, n in masters.items()), 1),
        "holdBuffers": int(re.search(r"^HOLDBUFFERS (\d+)", log, re.M).group(1)),
        "dieNm": die[2:],
    }
    return figures, flops, log


def centre(box: list[int]) -> tuple[float, float]:
    return box[0] + box[2] / 2, box[1] + box[3] / 2


def path_um(points: list[tuple[float, float]]) -> int:
    """Length of the straight hops from one point to the next, each measured along x and y, in um."""
    return round(sum(abs(a[0] - b[0]) + abs(a[1] - b[1]) for a, b in zip(points, points[1:])) / 1000)


def scan_design(design: dict, areas: dict[str, float]) -> dict:
    run_scan_flow(design)
    plain, plain_flops, _ = build(design, "plain", areas)
    scan, flops, log = build(design, "scan", areas)
    assert plain["flops"] == scan["flops"] and plain["scanHoldNs"] is None
    assert {f["name"] for f in plain_flops} == {f["name"] for f in flops}

    ports = {}
    for line in re.findall(r"^PORT (.+)$", log, re.M):
        name, direction, x0, y0, x1, y1, source, buffers = line.split()
        ports[name] = {"name": name, "x": (int(x0) + int(x1)) // 2, "y": (int(y0) + int(y1)) // 2, "from": source.replace("\\", ""), "buffers": int(buffers)}
    added = [name for name in ports if name.startswith("scan_")]
    # Where each chain starts and stops, as the tool wrote it into the layout file. A chain whose last
    # flip-flop already drives an output pin of the design stops at that pin, and gets no pin of its own.
    layout = (design["scan"] / "results" / "6_final.def").read_text()
    section = layout[layout.index("\nSCANCHAINS") : layout.index("END SCANCHAINS")]
    ends = re.findall(r"^\+ START PIN (\S+)\n.*?^\+ STOP PIN (\S+) ;", section, re.M | re.S)
    assert len(ends) == int(re.search(r"SCANCHAINS (\d+)", section).group(1))

    # Follow each chain from its scan input pin: every flip-flop knows what feeds its scan input.
    index = {f["name"]: i for i, f in enumerate(flops)}
    after = {f["from"]: i for i, f in enumerate(flops)}
    assert len(after) == len(flops), "two flip-flops are fed by the same scan source"
    by_name = sorted(range(len(flops)), key=lambda i: natural(flops[i]["name"]))
    chains = []
    start = 0
    for n, (start_pin, stop_pin) in enumerate(ends):
        order = []
        at = after.get(f"PIN:{start_pin}")
        while at is not None:
            order.append(at)
            at = after.get(flops[at]["name"])
        out = dict(ports[stop_pin], shared=not stop_pin.startswith("scan_"))
        assert order and index[out["from"]] == order[-1], f"chain {n} does not end at its scan output"
        # The same number of flip-flops taken in the order of their names, on the same placement.
        named = by_name[start : start + len(order)]
        start += len(order)
        chains.append(
            {
                "in": ports[start_pin],
                "out": out,
                "order": order,
                "hopsUm": path_um([centre(flops[i]["box"]) for i in order]),
                "nameOrder": named,
                "nameHopsUm": path_um([centre(flops[i]["box"]) for i in named]),
            }
        )
    assert sum(len(c["order"]) for c in chains) == len(flops), "a flip-flop is on no chain"

    # The order the tool reported when it planned the chains must be the order found in the layout.
    plan = (design["scan"] / "logs" / "3_1_place_gp_skip_io.log").read_text()
    for n, chain in enumerate(chains):
        section = plan[plan.index(f"Scan chain 'chain_{n}'") :]
        reported = [line.split()[0].replace("\\", "") for line in section.split("\n\n")[1].splitlines() if line.strip()]
        assert reported == [flops[i]["name"] for i in chain["order"]], f"chain {n}: the plan and the layout disagree"

    enable_path = log[log.index("ENABLEPATH begin") : log.index("ENABLEPATH end")]
    position = {i: (n, k) for n, chain in enumerate(chains) for k, i in enumerate(chain["order"])}
    boxes: list[int] = []
    for i, f in enumerate(flops):
        boxes += f["box"] + list(position[i])
    data = {
        "id": design["id"],
        "design": design["top"],
        "builds": [plain, scan],
        "chains": chains,
        "enable": ports["scan_enable_0"],
        "enableTimed": "No paths found" not in enable_path,
        "chainsAllowed": design["chains"],
        "pinsAdded": len(added),
        "buffersOnChain": sum(f["buffers"] for f in flops),
        "flopBoxes": boxes,
    }
    if len(flops) <= 64:
        data["flopNames"] = [short(f["name"]) for f in flops]
    return data


def liberty_data(lib_text: str) -> tuple[list[dict], dict[str, float]]:
    """The flip-flops of the designs and the scan flip-flop the tool swaps each for."""
    pairs = []
    areas = {}
    for plain, scan in (("dfxtp_1", "sdfxtp_1"), ("edfxtp_1", "sedfxtp_1")):
        row = {}
        for key, name in (("plain", plain), ("scan", scan)):
            group = parse_group(cell_block(lib_text, PREFIX + name))
            area = float(group.attrs["area"])
            inputs = [p for p in group.find("pin") if p.attrs.get("direction", "").strip('"') == "input"]
            row[key] = {"name": name, "areaUm2": round(area, 2), "pins": len(inputs), "nextState": group.first("ff").attrs["next_state"].strip('"')}
        pairs.append(row)
    for cell in re.findall(r'\n    cell \("sky130_fd_sc_hd__(\w*df\w+)"\)', lib_text):
        areas[cell] = float(parse_group(cell_block(lib_text, PREFIX + cell)).attrs["area"])
    return pairs, areas


# --------------------------------------------------------------------------- #
# One pattern through the chain
# --------------------------------------------------------------------------- #


def pattern_data(gcd: dict, pattern: dict) -> dict:
    """Shift one computed pattern into the gcd scan netlist, capture, and shift the answer out."""
    names = {f: i for i, f in enumerate(gcd["flopNames"])}
    chain = gcd["chains"][0]["order"]
    load = [int(pattern["held"][name]) for name in sorted(pattern["held"], key=lambda n: chain.index(names[short(n)]))]
    answer = [pattern["captured"][name] for name in sorted(pattern["captured"], key=lambda n: chain.index(names[short(n)]))]
    length = len(chain)
    assert len(load) == length

    scan = Design(TEST / "gcd_scan" / "results" / "6_final.v", SKY_LIB, "gcd", "clk")
    pins = {name: int(bit) for name, bit in pattern["inputs"].items()}
    cycles = []
    # The bit for the flip-flop nearest the scan output goes in first: it has the furthest to travel.
    for bit in reversed(load):
        cycles.append({"scan_enable_0": 1, "scan_in_0": bit})
    cycles.append(dict(pins, scan_enable_0=0))
    cycles += [{"scan_enable_0": 1} for _ in range(length)]
    seen = scan.run(cycles)
    stream = [seen[length + 1 + k]["scan_out_0"] for k in range(length)]
    # The netlist with scan, clocked cycle by cycle, must give what the netlist without scan predicted.
    assert stream == list(reversed(answer)), "the scan netlist did not shift out the predicted answer"
    assert all(seen[length][name] == value for name, value in pattern["outputs"].items())

    word = lambda values, stem, width: sum(values[f"{stem}[{i}]"] << i for i in range(width))
    return {
        "load": load,
        "capture": answer,
        "stream": stream,
        "inputs": {"reqMsg": word(pins, "req_msg", 32), "reqVal": pins["req_val"], "reset": pins["reset"], "respRdy": pins["resp_rdy"]},
        "outputs": {"respMsg": word(pattern["outputs"], "resp_msg", 16), "reqRdy": pattern["outputs"]["req_rdy"], "respVal": pattern["outputs"]["resp_val"]},
        "caught": pattern["caught"],
        "cycles": len(cycles),
    }


# --------------------------------------------------------------------------- #
# The equivalence check
# --------------------------------------------------------------------------- #


def check_data() -> dict:
    """The first gcd run with scan was left at the flow's defaults, and its last check stopped it."""
    log = (TEST / "gcd_scan_lec" / "6_final_lec.log").read_text()
    m = re.search(r"Workflow failed: (LEC boundary mismatch: design1 has (\d+) boundary inputs, design2 has (\d+), and (\d+) match by name)", log)
    return {"message": m.group(1), "inputsBefore": int(m.group(2)), "inputsAfter": int(m.group(3)), "matched": int(m.group(4))}


# --------------------------------------------------------------------------- #
# Files
# --------------------------------------------------------------------------- #


def script_picks(l: list[str]) -> list[tuple[str, int, int]]:
    chains = find(l, r"^set chains")
    config = find(l, r"^set_dft_config")
    replace = find(l, r"^# Replace every flip-flop")
    plan = find(l, r"^# Decide the chains")
    report = find(l, r"^report_dft_plan")
    return [
        ("sc-comment", 0, chains - 2),
        ("sc-chains", chains, config - 1),
        ("sc-config", config, replace - 2),
        ("sc-replace", replace, plan - 2),
        ("sc-stitch", plan, report - 1),
        ("sc-report", report, report),
    ]


def plan_picks(l: list[str]) -> list[tuple[str, int, int]]:
    source = find(l, r"^source .*scan_insert\.tcl")
    architect = find(l, r"^Scan Architect Config", source)
    stitch = find(l, r"^Scan Stitch Config", architect)
    report = find(l, r"^Report DFT Plan", stitch)
    chain = find(l, r"^Scan chain 'chain_0'", report)
    first = find(l, r"^\s+\S", chain + 1)
    return [
        ("pl-source", source, source),
        ("pl-architect", architect, stitch - 1),
        ("pl-names", stitch, stitch + 3),
        ("pl-plan", report, report + 2),
        ("pl-chain", chain, chain),
        ("pl-first", first, first),
        ("pl-rest", first + 1, first + 5),
    ]


def def_picks(l: list[str]) -> list[tuple[str, int, int]]:
    head = find(l, r"^SCANCHAINS")
    name = find(l, r"^- chain_0", head)
    start = find(l, r"^\+ START", name)
    ordered = find(l, r"^\+ ORDERED", start)
    stop = find(l, r"^\+ STOP", ordered)
    end = find(l, r"^END SCANCHAINS", stop)
    return [
        ("df-head", head, head),
        ("df-name", name, name),
        ("df-start", start, start),
        ("df-ordered", ordered, ordered),
        ("df-cells", ordered + 1, ordered + 4),
        ("df-stop", stop, stop),
        ("df-end", end, end),
    ]


def liberty_picks(l: list[str]) -> list[tuple[str, int, int]]:
    cell = find(l, r'cell \("sky130_fd_sc_hd__sdfxtp_1"\)')
    area = find(l, r"\barea :", cell)
    ff = find(l, r'^\s*ff \("IQ","IQ_N"\)', cell)
    scd = find(l, r'pin \("SCD"\)', ff)
    hold = find(l, r'timing_type : "hold_rising"', scd)
    related = max(i for i in range(scd, hold) if re.search(r'related_pin : "CLK"', l[i]))
    test = find(l, r"test_cell \(\)", hold)
    test_ff = find(l, r'^\s*ff \("IQ","IQ_N"\)', test)
    q = find(l, r'pin \("Q"\)', test_ff)
    t_scd = find(l, r'pin \("SCD"\)', q)
    t_sce = find(l, r'pin \("SCE"\)', t_scd)
    close = lambda start: find(l, r"^\s*\}", start)
    return [
        ("lb-cell", cell, cell),
        ("lb-area", area, area),
        ("lb-ff", ff, close(ff)),
        ("lb-scd", scd, find(l, r"direction", scd)),
        ("lb-hold", related, related),
        ("lb-hold-2", hold, hold),
        ("lb-test", test, test),
        ("lb-plain", test_ff, close(test_ff)),
        ("lb-out", q, close(q)),
        ("lb-in", t_scd, close(t_scd)),
        ("lb-enable", t_sce, close(t_sce)),
    ]


def files_data() -> dict:
    gcd = TEST / "gcd_scan"
    return {
        "script": excerpt(EDA / "scripts" / "scan_insert.tcl", "eda/scripts/scan_insert.tcl", script_picks),
        "plan": excerpt(gcd / "logs" / "3_1_place_gp_skip_io.log", "logs/sky130hd/gcd/base/3_1_place_gp_skip_io.log", plan_picks),
        "def": excerpt(gcd / "results" / "6_final.def", "results/sky130hd/gcd/base/6_final.def", def_picks),
        "liberty": excerpt(SKY_LIB, "platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib", liberty_picks),
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    OUT.chmod(0o777)
    print("faults")
    faults, first_pattern = faults_data()
    share = lambda n: f"{100 * n / faults['faults']:.1f}%"
    print(f"  {faults['faults']} faults in {faults['logicCells']} cells and {faults['flops']} flip-flops")
    print(f"  computed: {faults['computed']['patterns']} patterns, {faults['computed']['cycles']} cycles, {share(faults['computed']['caught'])}; impossible {faults['impossible']}")
    print(f"  random: {[(r['patterns'], share(r['caught'])) for r in faults['random']]}")
    print(f"  functional: {[(r['cycles'], share(r['caught'])) for r in faults['functional']]}, misses {faults['functionalMissedCatchable']} catchable")
    print(f"  top up: {faults['topUp']}")

    print("scan")
    pairs, areas = liberty_data(SKY_LIB.read_text())
    designs = []
    for design in DESIGNS:
        if not (design["scan"] / "results" / "6_final.odb").exists() and design["id"] == "core" and (design["scan"] / "flow.log").exists():
            raise SystemExit("  the riscv32i run with scan has not finished")
        data = scan_design(design, areas)
        designs.append(data)
        for b in data["builds"]:
            print(f"  {data['id']} {b['id']}: {b['cells']} cells, {b['cellAreaUm2']} um2, wire {b['wireUm']} um, fastest clock {b['minPeriodNs']} ns, hold {b['holdSlackNs']} (scan {b['scanHoldNs']}, data {b['dataHoldNs']}), {b['flopCells']}, hold buffers {b['holdBuffers']}")
        print(f"  {data['id']} chains: {[(len(c['order']), c['hopsUm'], c['nameHopsUm']) for c in data['chains']]}, enable timed {data['enableTimed']}, buffers on chain {data['buffersOnChain']}")

    print("faults in the core")
    assert core_chain_length() == max(len(c["order"]) for c in designs[1]["chains"])
    core_faults = core_faults_data(core_chain_length())
    core_share = lambda n: round(100 * n / core_faults["faults"], 1)
    print(f"  {core_faults['faults']} faults; random {[(r['patterns'], r['cycles'], core_share(r['caught'])) for r in core_faults['random']]}")
    print(f"  computed: {core_faults['computed']['patterns']} patterns, {core_faults['computed']['cycles']} cycles, {core_share(core_faults['computed']['caught'])}; impossible {core_faults['impossible']}")
    print(f"  functional {[(r['cycles'], core_share(r['caught'])) for r in core_faults['functional']]}; top up {core_faults['topUp']}, functional misses {core_faults['functionalMissedCatchable']} catchable")

    print("pattern")
    pattern = pattern_data(designs[0], first_pattern)
    print(f"  load {''.join(map(str, pattern['load']))} capture {''.join(map(str, pattern['capture']))} inputs {pattern['inputs']} outputs {pattern['outputs']}")

    data = {
        "source": {
            "tools": f"OpenROAD, OpenSTA and Yosys in {ORFS_IMAGE}; the course's own fault simulator with the CaDiCaL solver from python-sat",
            "scripts": ["eda/scripts/bake_test.py", "eda/scripts/fault_sim.py", "eda/scripts/scan_insert.tcl", "eda/scripts/scan_trace.tcl"],
            "note": "The fault figures come from a simulator written for this course, run on the flow's real netlist. It knows stuck-at faults only and nothing about timing.",
        },
        "faults": faults,
        "coreFaults": core_faults,
        "flipFlops": pairs,
        "designs": designs,
        "pattern": pattern,
        "check": check_data(),
        "files": files_data(),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size / 1000:.0f} kB)")


if __name__ == "__main__":
    # With stage names as arguments, only those stages of the core's fault count are run.
    if sys.argv[1:]:
        for stage_name in sys.argv[1:]:
            assert stage_name in CORE_STAGES, f"stages are {CORE_STAGES}"
            core_stage(stage_name, core_chain_length())
    else:
        main()
