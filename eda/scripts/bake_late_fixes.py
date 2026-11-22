#!/usr/bin/env python3
"""
Bake the data behind the Late Fixes topic into public/data/late-fixes/design.json.

One late change is carried through for real. The clock of micro_pipe is asked to run
at 3.5 ns instead of the 5.0 ns the flow was run with. That requirement is invented
for the course. Everything that follows from it is computed:

  request   The old and the new clock period.
  scenes    Setup and hold of the finished layout under the new period, at the slow,
            typical and fast scene (eda/scripts/sta_scenes.tcl), before and after the
            repair. The slowest path of the slow scene, line by line, both times.
  whatIf    Every cell on that path swapped for every stronger version of itself, one
            at a time, in the timer only: the slack the timer then expects.
  change    The change list the timer wrote (eda/scripts/eco_find.tcl) and the slack
            it expected from it.
  layout    Every cell and every wire of the block before and after the change list
            was applied (eda/scripts/eco_apply.tcl): which cells were swapped, which
            were moved to make room, which nets got new wires, which nets have a
            different extracted capacitance.
  checks    What the router, the antenna check and the equivalence check (kepler-formal,
            the checker the flow itself uses) said about the repaired layout.
  counter   The same two scripts on riscv32i with its own clock, where the flow already
            left 134 endpoints failing at the typical library: what the timer proposed,
            what it expected, and what the repaired layout measured.
  files     Verbatim, line-numbered excerpts for the annotated file viewer.

Inputs:
  eda/work/<design>/results          outputs of eda/scripts/run_orfs.sh
  eda/work/pdk/*.lib                 the three Liberty libraries (see bake_corners.py)
  eda/work/pdk/rcx_patterns.rules    extraction rules, copied out of the flow image by run_orfs.sh

Working files are written to eda/work/eco/<design>/.

Tool, run through Docker from the host:
  openroad/orfs:26Q4-529-gf5504444e (OpenROAD, OpenSTA, OpenRCX, kepler-formal)

Run from the repository root (about two minutes, most of it rerouting riscv32i):
  python3 eda/scripts/bake_late_fixes.py
"""

from __future__ import annotations

import json
import re
import tempfile
from pathlib import Path

from bake_corners import CORNERS, PDK, SCRIPTS, parse_endpoints, parse_paths, scene, summary
from bake_placement import CELL_PREFIX, OPENROAD
from bake_routing import parse_def_nets
from bake_rtl import ORFS_IMAGE, PUBLIC_DATA, WORK, docker, excerpt, find

OUT_PATH = PUBLIC_DATA / "late-fixes" / "design.json"
ECO = WORK / "eco"
KEPLER = "/OpenROAD-flow-scripts/tools/install/kepler-formal/bin/kepler-formal"

# The late change of requirement. Invented for the course.
DESIGN = "micro_pipe"
NEW_PERIOD_NS = 3.5

# The design the same scripts are tried on without any change of requirement, and the
# library its flow was run with.
COUNTER = "riscv32i"
COUNTER_NAME = "riscv"

LAYERS = ["li1", "met1", "met2", "met3", "met4", "met5"]

DUMP_TCL = r"""
read_db /r/6_final.odb
set block [ord::get_db_block]
set f [open /out/dump w]
set die [$block getDieArea]
puts $f "D [$die xMin] [$die yMin] [$die xMax] [$die yMax]"
set core [$block getCoreArea]
puts $f "C [$core xMin] [$core yMin] [$core xMax] [$core yMax]"
foreach row [$block getRows] {
  set bb [$row getBBox]
  puts $f "R [$bb yMin] [$bb yMax]"
}
foreach inst [$block getInsts] {
  set bb [$inst getBBox]
  puts $f "I [$inst getName] [[$inst getMaster] getName] [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax]"
}
close $f
"""


def um(dbu: int | str) -> float:
    return round(int(dbu) / 1000, 3)


def short(master: str) -> str:
    return master.removeprefix(CELL_PREFIX)


def kind(master: str) -> str:
    name = short(master)
    if name.startswith("fill") or name.startswith("decap"):
        return "filler"
    if name.startswith("tapvpwrvgnd"):
        return "tap"
    if name.startswith("df") or name.startswith("edf") or name.startswith("sdf"):
        return "flop"
    if name.startswith("clkbuf") or name.startswith("clkinv"):
        return "clock"
    return "logic"


def run(mounts: list[tuple[Path, str, str]], command: str) -> None:
    docker(ORFS_IMAGE, mounts, command)


def openroad(mounts: list[tuple[Path, str, str]], script: str, log: str = "/out/run.log") -> Path:
    """Run one Tcl script with a scratch directory mounted at /out; return that directory."""
    tmp = Path(tempfile.mkdtemp(prefix="lbl-eco-"))
    tmp.chmod(0o777)
    (tmp / "run.tcl").write_text(script)
    run(mounts + [(tmp, "/out", "rw")], f"{OPENROAD} -no_init -exit /out/run.tcl > {log} 2>&1 || (tail -30 {log}; exit 1)")
    return tmp


def results(design: str) -> Path:
    return WORK / design / "results"


def before_mounts(design: str) -> list[tuple[Path, str, str]]:
    """The layout the flow finished, with the constraints that now apply."""
    r = results(design)
    return [
        (r / "6_final.odb", "/r/6_final.odb", "ro"),
        (r / "6_final.spef", "/r/6_final.spef", "ro"),
        (ECO / design / "new.sdc", "/r/6_final.sdc", "ro"),
    ]


def after_mounts(design: str) -> list[tuple[Path, str, str]]:
    return [(ECO / design, "/r", "ro")]


# --------------------------------------------------------------------------- #
# The two steps of the change
# --------------------------------------------------------------------------- #


def find_and_apply(design: str, library: str) -> dict:
    """Run eco_find.tcl and eco_apply.tcl for one design; return what their logs say."""
    eco = ECO / design
    find_script = (SCRIPTS / "eco_find.tcl").read_text()
    assert "sky130_fd_sc_hd__ss_100C_1v60.lib" in find_script
    (eco / "find.tcl").write_text(find_script.replace("sky130_fd_sc_hd__ss_100C_1v60.lib", library))
    mounts = [(results(design), "/r", "ro"), (PDK, "/pdk", "ro"), (SCRIPTS, "/scripts", "ro"), (eco, "/eco", "rw")]
    run(mounts, f"{OPENROAD} -no_init -exit /eco/find.tcl > /eco/find.log 2>&1 || (tail -30 /eco/find.log; exit 1)")
    run(mounts, f"{OPENROAD} -no_init -exit /scripts/eco_apply.tcl > /eco/apply.log 2>&1 || (tail -30 /eco/apply.log; exit 1)")

    found = (eco / "find.log").read_text()
    applied = (eco / "apply.log").read_text()
    changes = re.findall(r"^replace_cell (\S+) (\S+)$", (eco / "changes.tcl").read_text(), re.M)
    resized = int(re.search(r"Resized (\d+) instances", found).group(1))
    # The change list must be everything the timer did.
    assert resized == len(changes) and "Swapped pins" not in found and "Inserted" not in found.split("RSZ-0051")[1], design
    number = lambda pattern, text: float(re.search(pattern, text, re.M).group(1))
    return {
        "changes": changes,
        "predictedWorstNs": number(r"^worst slack max (-?[\d.]+)", found),
        "predictedTotalNs": number(r"^tns max (-?[\d.]+)", found),
        # Second to last column of the last row of the repair table: endpoints still violating.
        "predictedFailing": int(re.search(r"^\s+final \|.*\|\s+(\d+) \| \S+\s*$", found, re.M).group(1)),
        "reroutedNets": int(number(r"GRT-0009\] rerouting (\d+) nets", applied)),
        "routerViolations": int(re.findall(r"DRT-0199\]\s+Number of violations = (\d+)", applied)[-1]),
        "routerRounds": len(re.findall(r"DRT-0199\]", applied)),
        "antennaViolations": int(number(r"ANT-0002\] Found (\d+) net violations", applied)) + int(number(r"ANT-0001\] Found (\d+) pin violations", applied)),
        "fillers": int(number(r"DPL-0001\] Placed (\d+) filler instances", applied)),
    }


def equivalence(design: str) -> dict:
    """Compare the netlist of the repaired layout with the netlist of the layout the flow finished."""
    eco = ECO / design
    (eco / "lec.yml").write_text(
        "format: verilog\ninput_paths:\n  - /r/6_final_lec.v\n  - /eco/6_final.v\n"
        "liberty_files:\n - /pdk/sky130_fd_sc_hd__tt_025C_1v80.lib\nlog_file: /eco/lec.log\n"
    )
    run(
        [(results(design), "/r", "ro"), (PDK, "/pdk", "ro"), (eco, "/eco", "rw")],
        f"rm -f /eco/lec.log; {KEPLER} --config /eco/lec.yml > /eco/lec.out 2>&1 || (tail -30 /eco/lec.out; exit 1)",
    )
    log = (eco / "lec.log").read_text()
    assert "Found difference" not in log, design
    return {
        "identical": "No difference was found." in (eco / "lec.out").read_text(),
        "outputsCompared": int(re.search(r"size of common outputs: (\d+)", log).group(1)),
    }


# --------------------------------------------------------------------------- #
# Timing in the three scenes
# --------------------------------------------------------------------------- #


def scene_timing(mounts: list[tuple[Path, str, str]], clock: str, paths_to: list[str] = ()) -> dict:
    script = ["source /scripts/sta_scenes.tcl"]
    for corner in CORNERS:
        for check in ("max", "min"):
            script.append(
                f"report_checks -path_delay {check} -scenes {scene(corner)} -digits 4 -group_path_count 100000 -format end > /out/end_{corner['id']}_{check}.rpt"
            )
    slow = scene(CORNERS[0])
    script.append(f"report_checks -path_delay max -scenes {slow} -path_group {clock} -digits 4 -format full_clock_expanded > /out/worst.rpt")
    for i, pin in enumerate(paths_to):
        script.append(f"report_checks -path_delay max -scenes {slow} -to [get_pins {{{pin}}}] -digits 4 -format full_clock_expanded > /out/to_{i}.rpt")
    out = openroad(mounts + [(PDK, "/pdk", "ro"), (SCRIPTS, "/scripts", "ro")], "\n".join(script) + "\n")
    scenes = {}
    for corner in CORNERS:
        scenes[corner["id"]] = {
            name: summary(parse_endpoints((out / f"end_{corner['id']}_{check}.rpt").read_text()))
            for check, name in (("max", "setup"), ("min", "hold"))
        }
    return {
        "scenes": scenes,
        "slowSetup": parse_endpoints((out / "end_ss_max.rpt").read_text()),
        "worst": parse_paths((out / "worst.rpt").read_text())[0],
        "others": [parse_paths((out / f"to_{i}.rpt").read_text())[0] for i in range(len(paths_to))],
    }


# --------------------------------------------------------------------------- #
# What the timer expects from single swaps
# --------------------------------------------------------------------------- #


def what_if(path: dict, chosen: list[tuple[str, str]], endpoints: list[str]) -> dict:
    lib_text = (PDK / "sky130_fd_sc_hd__ss_100C_1v60.lib").read_text()
    lib_cells = set(re.findall(r'cell \("(sky130_fd_sc_hd__\w+)"\)', lib_text))
    cells: list[tuple[str, str]] = []
    start = path["start"].split(" ")[0]
    for row in path["launch"]:
        if "cell" not in row or kind(row["cell"]) == "clock":
            continue
        inst = row["what"].rsplit("/", 1)[0]
        if inst != start and row["what"].endswith(("/CLK", "/D")):
            continue
        if (inst, row["cell"]) not in cells:
            cells.append((inst, row["cell"]))
    candidates = []
    for inst, cell in cells:
        base, drive = re.match(r"(.*)_(\d+)$", cell).groups()
        stronger = sorted(
            (int(m.group(1)), c) for c in lib_cells if (m := re.match(re.escape(CELL_PREFIX + base) + r"_(\d+)$", c)) and int(m.group(1)) > int(drive)
        )
        candidates += [(inst, cell, short(c)) for _, c in stronger]

    script = [
        "read_liberty /pdk/sky130_fd_sc_hd__ss_100C_1v60.lib",
        "read_db /r/5_2_route.odb",
        "read_sdc /eco/new.sdc",
        "read_spef /r/6_final.spef",
        'proc show { tag } { puts "@@ $tag"; report_checks -path_delay max -group_path_count 100000 -format end -digits 4 }',
        "show base",
    ]
    for i, (inst, old, new) in enumerate(candidates):
        script += [f"replace_cell {{{inst}}} {CELL_PREFIX}{new}", f"show {i}", f"replace_cell {{{inst}}} {CELL_PREFIX}{old}"]
    script += ["source /eco/changes.tcl", "show chosen"]
    out = openroad([(results(DESIGN), "/r", "ro"), (PDK, "/pdk", "ro"), (ECO / DESIGN, "/eco", "ro")], "\n".join(script) + "\n")
    blocks = {b.split("\n", 1)[0].strip(): parse_endpoints(b) for b in (out / "run.log").read_text().split("@@ ")[1:]}

    def reading(tag: str) -> dict:
        slacks = blocks[tag]
        return {"worstNs": min(slacks.values()), "endpointsNs": [slacks[e] for e in endpoints], "failing": sum(1 for s in slacks.values() if s < 0)}

    picked = {inst: short(cell) for inst, cell in chosen}
    return {
        "endpoints": [e.split("$")[0] for e in endpoints],
        "base": reading("base"),
        "chosen": reading("chosen"),
        "candidates": [
            {"instance": inst.split("$")[0], "from": old, "to": new, "chosen": picked.get(inst) == new, **reading(str(i))}
            for i, (inst, old, new) in enumerate(candidates)
        ],
    }


# --------------------------------------------------------------------------- #
# The layout before and after
# --------------------------------------------------------------------------- #


def dump(mounts: list[tuple[Path, str, str]]) -> dict:
    out = openroad(mounts, DUMP_TCL)
    data: dict = {"cells": {}, "rows": []}
    for line in (out / "dump").read_text().splitlines():
        tag, *rest = line.split()
        if tag == "D":
            data["die"] = [um(v) for v in rest]
        elif tag == "C":
            data["core"] = [um(v) for v in rest]
        elif tag == "R":
            data["rows"].append([um(v) for v in rest])
        else:
            data["cells"][rest[0]] = {"cell": rest[1], "box": [um(v) for v in rest[2:]]}
    data["rows"] = sorted(set(map(tuple, data["rows"])))
    return data


def spef_caps(path: Path) -> dict[str, float]:
    text = path.read_text()
    names = dict(re.findall(r"^\*(\d+) (\S+)$", text, re.M))
    return {names[i]: float(c) for i, c in re.findall(r"^\*D_NET \*(\d+) (\S+)$", text, re.M)}


def layout_diff(design: str, changes: list[tuple[str, str]], with_geometry: bool) -> dict:
    before = dump([(results(design) / "6_final.odb", "/r/6_final.odb", "ro")])
    after = dump([(ECO / design / "6_final.odb", "/r/6_final.odb", "ro")])
    real = lambda d: {n: c for n, c in d["cells"].items() if kind(c["cell"]) != "filler"}
    cells_before, cells_after = real(before), real(after)
    assert cells_before.keys() == cells_after.keys(), design
    swapped = {inst for inst, _ in changes}
    assert swapped == {n for n in cells_before if cells_before[n]["cell"] != cells_after[n]["cell"]}, design

    cells = []
    for name, b in cells_before.items():
        a = cells_after[name]
        # A swapped cell that keeps its left edge has not moved, it has only grown.
        shift = [round(a["box"][0] - b["box"][0], 3), round(a["box"][1] - b["box"][1], 3)]
        cells.append(
            {
                "name": name.split("$")[0],
                "kind": kind(b["cell"]),
                "cell": short(b["cell"]),
                "box": b["box"],
                **({"to": short(a["cell"])} if name in swapped else {}),
                **({"after": a["box"], "shiftUm": shift} if a["box"] != b["box"] else {}),
            }
        )
    moved = [c for c in cells if "shiftUm" in c and c["shiftUm"] != [0, 0]]

    nets_before = {n["name"]: n for n in parse_def_nets((results(design) / "6_final.def").read_text())}
    nets_after = {n["name"]: n for n in parse_def_nets((ECO / design / "6_final.def").read_text())}
    assert nets_before.keys() == nets_after.keys(), design
    geometry = lambda n: (sorted(n["wires"]), sorted(n["vias"]))
    rewired = sorted(name for name in nets_before if geometry(nets_before[name]) != geometry(nets_after[name]))
    caps_before, caps_after = spef_caps(results(design) / "6_final.spef"), spef_caps(ECO / design / "6_final.spef")
    assert caps_before.keys() == caps_after.keys(), design
    recapped = [name for name in caps_before if abs(caps_before[name] - caps_after[name]) > 1e-9]
    length = lambda nets: round(sum(abs(w[3] - w[1]) + abs(w[4] - w[2]) for n in nets.values() for w in n["wires"]) / 1000, 1)

    out: dict = {
        "counts": {
            "cells": len(cells),
            "swapped": len(swapped),
            "moved": len(moved),
            "maxShiftUm": max((abs(c["shiftUm"][0]) + abs(c["shiftUm"][1]) for c in moved), default=0),
            "nets": len(nets_before),
            "rewired": len(rewired),
            "extractedNets": len(caps_before),
            "recapped": len(recapped),
            "largestCapChangePct": round(max((abs(caps_after[n] - caps_before[n]) / caps_before[n] for n in recapped), default=0) * 100, 1),
            "fillersBefore": sum(1 for c in before["cells"].values() if kind(c["cell"]) == "filler"),
            "fillersAfter": sum(1 for c in after["cells"].values() if kind(c["cell"]) == "filler"),
            "wireUmBefore": length(nets_before),
            "wireUmAfter": length(nets_after),
            "viasBefore": sum(len(n["vias"]) for n in nets_before.values()),
            "viasAfter": sum(len(n["vias"]) for n in nets_after.values()),
        },
        "moved": [{"name": c["name"], "cell": c.get("to", c["cell"]), "shiftUm": c["shiftUm"]} for c in moved],
    }
    if with_geometry:
        wires = lambda n: [[LAYERS.index(w[0]), um(w[1]), um(w[2]), um(w[3]), um(w[4])] for w in n["wires"] if w[0] in LAYERS]
        out |= {
            "die": before["die"],
            "core": before["core"],
            "rows": [list(r) for r in before["rows"]],
            "layers": LAYERS,
            "cells": cells,
            "nets": [
                {
                    "name": name.replace("\\", ""),
                    "wires": wires(nets_after[name]),
                    **({"before": wires(nets_before[name])} if name in rewired else {}),
                    **({"recapped": True} if name in recapped else {}),
                }
                for name in nets_before
            ],
        }
    return out


# --------------------------------------------------------------------------- #
# Files for the annotated viewer
# --------------------------------------------------------------------------- #


def find_picks(l: list[str]) -> list[tuple[str, int, int]]:
    lib = find(l, r"^# The violations are in the slow scene")
    layout = find(l, r"^# The routed layout as it was")
    rc = find(l, r"^# The repair command wants")
    remember = find(l, r"^# Remember which library cell")
    repair = find(l, r"^# Let the timer try")
    expect = find(l, r"^# What the timer expects")
    write = find(l, r"^# Every instance whose cell differs")
    return [
        ("ef-comment", 0, lib - 2),
        ("ef-lib", lib, layout - 2),
        ("ef-layout", layout, rc - 2),
        ("ef-rc", rc, remember - 2),
        ("ef-remember", remember, repair - 2),
        ("ef-repair", repair, expect - 2),
        ("ef-expect", expect, write - 2),
        ("ef-write", write, len(l) - 1),
    ]


def changes_picks(l: list[str]) -> list[tuple[str, int, int]]:
    return [("ch-line", 0, 0), ("ch-line-2", 1, len(l) - 1)]


def apply_picks(l: list[str]) -> list[tuple[str, int, int]]:
    read = find(l, r"^read_liberty")
    settings = find(l, r"^# The router's settings")
    marks = [find(l, rf"^# {i}\. ") for i in range(1, 9)]
    ids = ["ea-note", "ea-change", "ea-legal", "ea-route", "ea-antenna", "ea-fill", "ea-write", "ea-extract"]
    picks = [("ea-comment", 0, read - 2), ("ea-read", read, settings - 2), ("ea-settings", settings, marks[0] - 2)]
    for i, seg in enumerate(ids):
        picks.append((seg, marks[i], (marks[i + 1] - 2) if i + 1 < len(marks) else len(l) - 1))
    return picks


def log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    legal = find(l, r"^total displacement")
    reroute = find(l, r"GRT-0009\] rerouting")
    start = find(l, r"DRT-0195\] Start 0th optimization iteration")
    violations = find(l, r"DRT-0199\]\s+Number of violations", start)
    done = find(l, r"DRT-0198\] Complete detail routing")
    vias = find(l, r"^Total number of vias", done)
    antenna = find(l, r"ANT-0002\]")
    fill = find(l, r"DPL-0001\] Placed")
    extract = find(l, r"RCX-0045\] Extract")
    return [
        ("al-legal", legal, find(l, r"^max displacement", legal)),
        ("al-reroute", reroute, reroute),
        ("al-violations", start, violations),
        ("al-wires", done, vias),
        ("al-antenna", antenna, antenna + 1),
        ("al-fill", fill, fill),
        ("al-extract", extract, extract + 1),
    ]


# --------------------------------------------------------------------------- #


def main() -> None:
    for design in (DESIGN, COUNTER):
        eco = ECO / design
        eco.mkdir(parents=True, exist_ok=True)
        eco.chmod(0o777)
        # Files from an earlier run belong to the container's user: remove them from inside it.
        run([(eco, "/eco", "rw")], "rm -rf /eco/*")

    # The late change of requirement: one line of the constraints.
    sdc = (results(DESIGN) / "6_final.sdc").read_text()
    clock = re.search(r"create_clock -name (\S+) -period ([\d.]+) ", sdc)
    clock_name, old_period = clock.group(1), float(clock.group(2))
    new_sdc = sdc.replace(f"-period {clock.group(2)} ", f"-period {NEW_PERIOD_NS:.4f} ")
    assert new_sdc != sdc and len([a for a, b in zip(sdc.splitlines(), new_sdc.splitlines()) if a != b]) == 1
    (ECO / DESIGN / "new.sdc").write_text(new_sdc)

    # What the three scenes said of this layout with the clock it was built for.
    corners_data = json.loads((PUBLIC_DATA / "corners" / "design.json").read_text())
    built_for = next(d for d in corners_data["designs"] if d["id"] == DESIGN)
    assert built_for["periodNs"] == old_period
    original = {c: {k: built_for["scenes"][c][k]["worst"] for k in ("setup", "hold")} for c in built_for["scenes"]}
    assert all(v > 0 for per in original.values() for v in per.values()), original

    print(f"  {DESIGN}: timing under the new period")
    before = scene_timing(before_mounts(DESIGN), clock_name)
    failing = sorted((s, e) for e, s in before["slowSetup"].items() if s < 0)
    slow_before = before["scenes"]["ss"]["setup"]
    assert slow_before["failing"] == len(failing) > 0 and before["scenes"]["tt"]["setup"]["failing"] == 0, slow_before
    assert all(before["scenes"][c]["hold"]["failing"] == 0 for c in before["scenes"])

    print(f"  {DESIGN}: finding and applying the change")
    change = find_and_apply(DESIGN, "sky130_fd_sc_hd__ss_100C_1v60.lib")
    assert change["routerViolations"] == 0 and change["antennaViolations"] == 0, change
    targets = [e for _, e in failing]
    pins = [e.replace("[", "\\[").replace("]", "\\]") for e in targets]
    after = scene_timing(after_mounts(DESIGN), clock_name, pins)
    before_again = scene_timing(before_mounts(DESIGN), clock_name, pins)
    assert before_again["scenes"] == before["scenes"]
    for c in after["scenes"]:
        assert after["scenes"][c]["setup"]["failing"] == 0 and after["scenes"][c]["hold"]["failing"] == 0, (c, after["scenes"][c])
    # The path the change was made for is still the slowest one, and it is the first target.
    assert before["worst"]["end"] == after["worst"]["end"] and before["worst"]["end"].split(" ")[0] == targets[0].rsplit("/", 1)[0]

    whatif = what_if(before["worst"], change["changes"], targets)
    assert abs(whatif["base"]["worstNs"] - slow_before["worst"]) < 1e-4, whatif["base"]
    # The repair command estimates the wires around a swapped cell anew, so its expectation
    # is not the what-if figure. Both must say that the change list closes the violations.
    assert whatif["chosen"]["failing"] == 0 and change["predictedWorstNs"] > 0, whatif["chosen"]

    print(f"  {DESIGN}: comparing the layouts")
    layout = layout_diff(DESIGN, change["changes"], with_geometry=True)
    assert layout["counts"]["fillersAfter"] == change["fillers"]
    checks = equivalence(DESIGN)
    assert checks["identical"]

    print(f"  {COUNTER}: the same scripts where the flow left violations")
    (ECO / COUNTER / "new.sdc").write_text((results(COUNTER) / "6_final.sdc").read_text())
    counter_sdc = (ECO / COUNTER / "new.sdc").read_text()
    counter_clock = re.search(r"create_clock -name (\S+) -period ([\d.]+) \[get_ports", counter_sdc)
    counter_before = scene_timing(before_mounts(COUNTER), counter_clock.group(1))["scenes"]["tt"]["setup"]
    counter_change = find_and_apply(COUNTER, "sky130_fd_sc_hd__tt_025C_1v80.lib")
    counter_after = scene_timing(after_mounts(COUNTER), counter_clock.group(1))["scenes"]["tt"]["setup"]
    counter_layout = layout_diff(COUNTER, counter_change["changes"], with_geometry=False)
    counter_checks = equivalence(COUNTER)
    # The point of the counterexample: the violations are far beyond what cell swaps recover.
    assert counter_before["worst"] < -0.3 and counter_after["worst"] < -0.3 and counter_change["predictedWorstNs"] < -0.3

    eco = ECO / DESIGN
    payload = {
        "source": {
            "tools": "OpenROAD, OpenSTA, OpenRCX and kepler-formal in openroad/orfs:26Q4-529-gf5504444e",
            "scripts": ["eda/scripts/eco_find.tcl", "eda/scripts/eco_apply.tcl", "eda/scripts/sta_scenes.tcl"],
            "note": "The new clock period is invented for the course. The layout, the change list and every number after it are tool output.",
        },
        "request": {"design": DESIGN, "clock": clock_name, "periodBeforeNs": old_period, "periodAfterNs": NEW_PERIOD_NS},
        "corners": [{"id": c["id"], "scene": scene(c), "label": c["label"]} for c in CORNERS],
        "original": original,
        "before": {"scenes": before["scenes"], "path": before["worst"], "targets": [p["slack"] for p in before_again["others"]]},
        "after": {"scenes": after["scenes"], "path": after["worst"], "targets": [p["slack"] for p in after["others"]]},
        "targets": [t.split("$")[0] for t in targets],
        "whatIf": whatif,
        "change": {
            "list": [{"instance": inst, "from": next(c["cell"] for c in layout["cells"] if c["name"] == inst), "to": short(cell)} for inst, cell in change["changes"]],
            **{k: v for k, v in change.items() if k != "changes"},
        },
        "layout": layout,
        "checks": checks,
        "counter": {
            "design": COUNTER,
            "designName": COUNTER_NAME,
            "periodNs": float(counter_clock.group(2)),
            "before": counter_before,
            "after": counter_after,
            "change": {
                "list": [{"instance": inst, "to": short(cell)} for inst, cell in counter_change["changes"]],
                **{k: v for k, v in counter_change.items() if k != "changes"},
            },
            "counts": counter_layout["counts"],
            "moved": counter_layout["moved"],
            "identical": counter_checks["identical"],
        },
        "files": {
            "find": excerpt(SCRIPTS / "eco_find.tcl", "eco_find.tcl", find_picks),
            "changes": excerpt(eco / "changes.tcl", "changes.tcl", changes_picks),
            "apply": excerpt(SCRIPTS / "eco_apply.tcl", "eco_apply.tcl", apply_picks),
            "log": excerpt(eco / "apply.log", "apply.log", log_picks),
        },
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, separators=(",", ":")) + "\n")
    print(f"Wrote {OUT_PATH.relative_to(PUBLIC_DATA.parent.parent)} ({OUT_PATH.stat().st_size / 1000:.0f} kB)")
    c = layout["counts"]
    print(
        f"  {DESIGN}: slow scene {slow_before['worst']:+.4f} -> {after['scenes']['ss']['setup']['worst']:+.4f} ns "
        f"(expected {change['predictedWorstNs']:+.4f}); {c['swapped']} swapped, {c['moved']} moved, "
        f"{change['reroutedNets']} rerouted, {c['rewired']} of {c['nets']} rewired, {c['recapped']} of {c['extractedNets']} recapped"
    )
    cc = counter_layout["counts"]
    print(
        f"  {COUNTER}: typical {counter_before['worst']:+.4f} -> {counter_after['worst']:+.4f} ns "
        f"(expected {counter_change['predictedWorstNs']:+.4f}); failing {counter_before['failing']} -> {counter_after['failing']}; "
        f"{cc['swapped']} swapped, {cc['moved']} moved, {cc['rewired']} rewired, {cc['recapped']} recapped"
    )


if __name__ == "__main__":
    main()
