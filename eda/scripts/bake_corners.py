#!/usr/bin/env python3
"""
Bake the data behind the corners and variation pages of the Timing topic into
public/data/corners/design.json.

  corners   The three SKY130 Liberty libraries the layouts are timed with, their
            operating conditions as written in each file, and a few table lookups
            made at the same input edge and load in all three.
  designs   For micro_pipe, gcd and riscv32i, from the timer run on the finished layout
            (6_final.odb, 6_final.sdc, 6_final.spef) with three scenes:
            scenes     Per scene and per check: worst slack, total negative slack, how many
                       endpoints fail, and the worst path line by line.
            variation  One hold path at the fast scene and one setup path at the slow scene,
                       reported again for a range of derates with common-path pessimism
                       removal on and off, with the worst slack of the whole design each time.
  files     Verbatim, line-numbered excerpts for the annotated file viewer (gcd).

The typical scene is checked against the metrics the flow wrote at its last step: the worst
setup slack and the worst hold slack must be the same numbers.

Inputs:
  eda/work/<design>/{results,logs}   outputs of eda/scripts/run_orfs.sh
  eda/work/pdk/*.lib                 the typical library is the one the flow uses; the slow and
                                     fast ones come from the public SKY130 cell library:
    cd eda/work/pdk && for c in ss_100C_1v60 ff_n40C_1v95; do curl -LO \
      https://raw.githubusercontent.com/efabless/skywater-pdk-libs-sky130_fd_sc_hd/master/timing/sky130_fd_sc_hd__$c.lib; done
  eda/scripts/sta_scenes.tcl         defines the scenes
  eda/scripts/sta_margins.tcl        the example margins of the report in the file viewer
  public/data/manifest.json          from bake_all.py

Tool, run through Docker from the host:
  openroad/orfs:26Q4-529-gf5504444e (OpenROAD with its timer, OpenSTA)

Run from the repository root:
  python3 eda/scripts/bake_corners.py
"""

from __future__ import annotations

import json
import re
import tempfile
from pathlib import Path

from bake_placement import CELL_PREFIX, OPENROAD
from bake_rtl import ORFS_IMAGE, PUBLIC_DATA, REPO_ROOT, WORK, docker, excerpt, find
from liberty_lite import cell_block, interpolate, parse_group, read_table

OUT_PATH = PUBLIC_DATA / "corners" / "design.json"
SCRIPTS = REPO_ROOT / "eda" / "scripts"
PDK = WORK / "pdk"

CORNERS = [
    {"id": "ss", "name": "ss_100C_1v60", "label": "Slow"},
    {"id": "tt", "name": "tt_025C_1v80", "label": "Typical"},
    {"id": "ff", "name": "ff_n40C_1v95", "label": "Fast"},
]
MODE = "func"
DERATES = [0, 2.5, 5, 7.5, 10]

# Table lookups compared across the three libraries: (id, cell, kind, from pin, to pin, table).
# Delays are read for a 0.1 ns input edge and a 0.01 pF load; setup and hold for 0.1 ns edges
# on both clock and data. The libraries use different axes, so each value is interpolated
# between the four nearest entries, the way the timer reads a table.
SAMPLE_EDGE_NS = 0.1
SAMPLE_LOAD_PF = 0.01
SAMPLES = [
    ("inv", "inv_1", "delay", "A", "Y", "cell_rise"),
    ("nand", "nand2_1", "delay", "A", "Y", "cell_rise"),
    ("clkbuf", "clkbuf_8", "delay", "A", "X", "cell_rise"),
    ("clk2q", "dfxtp_1", "delay", "CLK", "Q", "cell_rise"),
    ("setup", "dfxtp_1", "setup_rising", "CLK", "D", "rise_constraint"),
    ("hold", "dfxtp_1", "hold_rising", "CLK", "D", "rise_constraint"),
]


def scene(corner: dict) -> str:
    return f"{MODE}_{corner['name']}"


def lib_path(corner: dict) -> Path:
    return PDK / f"{CELL_PREFIX}{corner['name']}.lib"


# --------------------------------------------------------------------------- #
# The three libraries
# --------------------------------------------------------------------------- #


def library_data() -> tuple[list[dict], list[dict]]:
    corners = []
    lookups: dict[str, dict[str, float]] = {}
    for corner in CORNERS:
        text = lib_path(corner).read_text()
        head = text[: text.index("cell (")]
        cond = re.search(r'operating_conditions \("([^"]+)"\) \{(.*?)\}', head, re.S)
        assert cond and cond.group(1) == corner["name"], corner
        values = {k: float(v) for k, v in re.findall(r"(voltage|process|temperature) : ([-\d.]+);", cond.group(2))}
        corners.append(
            {
                "id": corner["id"],
                "label": corner["label"],
                "name": corner["name"],
                "scene": scene(corner),
                "library": f"{CELL_PREFIX}{corner['name']}.lib",
                "voltage": values["voltage"],
                "temperatureC": values["temperature"],
                "cells": len(re.findall(r"^\s*cell \(", text, re.M)),
            }
        )
        for sample_id, cell, kind, frm, to, table_name in SAMPLES:
            group = parse_group(cell_block(text, CELL_PREFIX + cell))
            pin = next(p for p in group.find("pin") if p.args[0] == to)
            wanted = None
            for timing in pin.find("timing"):
                if timing.attrs.get("related_pin") != frm:
                    continue
                timing_type = timing.attrs.get("timing_type", "combinational")
                if kind == "delay" and timing_type in ("combinational", "rising_edge"):
                    wanted = timing
                elif timing_type == kind:
                    wanted = timing
            table = read_table(wanted.first(table_name)) if wanted else None
            assert table, (corner["name"], sample_id)
            second = SAMPLE_LOAD_PF if kind == "delay" else SAMPLE_EDGE_NS
            assert table.index1[0] <= SAMPLE_EDGE_NS <= table.index1[-1] and table.index2[0] <= second <= table.index2[-1]
            lookups.setdefault(sample_id, {})[corner["id"]] = round(interpolate(table, SAMPLE_EDGE_NS, second), 4)

    samples = []
    for sample_id, cell, kind, frm, to, _ in SAMPLES:
        samples.append({"id": sample_id, "cell": cell, "kind": kind, "from": frm, "to": to, "ns": lookups[sample_id]})
    return corners, samples


# --------------------------------------------------------------------------- #
# Running the timer and reading its reports
# --------------------------------------------------------------------------- #

LINE = re.compile(r"^\s*(-?\d+\.\d+)?\s+(-?\d+\.\d+)\s+(?:([\^v])\s+)?(\S.*)$")
PIN = re.compile(r"^(\S+) \((\S+)\)$")
END_ROW = re.compile(r"^(\S+) \((\S+)\)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+) \((MET|VIOLATED)\)$")


def timer(design: str, script: str) -> Path:
    """Run a Tcl script after the scene setup; return the directory it wrote into."""
    tmp = Path(tempfile.mkdtemp(prefix="lbl-corners-"))
    tmp.chmod(0o777)
    (tmp / "run.tcl").write_text("source /scripts/sta_scenes.tcl\n" + script)
    docker(
        ORFS_IMAGE,
        [(WORK / design / "results", "/r", "ro"), (PDK, "/pdk", "ro"), (SCRIPTS, "/scripts", "ro"), (tmp, "/out", "rw")],
        f"{OPENROAD} -no_init -exit /out/run.tcl > /out/run.log 2>&1 || (tail -30 /out/run.log; exit 1)",
    )
    return tmp


def single_corner(design: str, corner: dict) -> dict[str, float]:
    """Worst setup and hold slack with one library and no scenes, to check the scenes against."""
    tmp = Path(tempfile.mkdtemp(prefix="lbl-corner-"))
    tmp.chmod(0o777)
    script = f"read_liberty /pdk/{lib_path(corner).name}\nread_db /r/6_final.odb\nread_sdc /r/6_final.sdc\nread_spef /r/6_final.spef\n"
    for check in ("max", "min"):
        script += f"report_checks -path_delay {check} -digits 4 -group_path_count 1 -format end > /out/{check}.rpt\n"
    (tmp / "run.tcl").write_text(script)
    docker(
        ORFS_IMAGE,
        [(WORK / design / "results", "/r", "ro"), (PDK, "/pdk", "ro"), (tmp, "/out", "rw")],
        f"{OPENROAD} -no_init -exit /out/run.tcl > /out/run.log 2>&1 || (tail -30 /out/run.log; exit 1)",
    )
    return {name: min(parse_endpoints((tmp / f"{check}.rpt").read_text()).values()) for check, name in (("max", "setup"), ("min", "hold"))}


def parse_paths(text: str) -> list[dict]:
    """Every path of a full_clock_expanded report, line by line."""
    paths = []
    for block in re.split(r"(?m)^(?=Startpoint: )", text):
        if not block.startswith("Startpoint: "):
            continue
        lines = block.splitlines()
        path = {
            "start": lines[0].split(": ", 1)[1].strip(),
            "end": next(l for l in lines if l.startswith("Endpoint: ")).split(": ", 1)[1].split(" (")[0].strip(),
            "group": next(l for l in lines if l.startswith("Path Group: ")).split(": ", 1)[1].strip(),
            "scene": next(l for l in lines if l.startswith("Corner: ")).split(": ", 1)[1].strip(),
            "launch": [],
            "capture": [],
        }
        section = "launch"
        for line in lines[lines.index(next(l for l in lines if l.startswith("---"))) + 1 :]:
            if line.startswith("---"):
                break
            m = LINE.match(line)
            if not m:
                continue
            delay, time, edge, what = m.groups()
            if what == "data arrival time":
                path["arrival"] = float(time)
                section = "capture"
                continue
            if what == "data required time":
                path["required"] = float(time)
                continue
            if delay is None:
                continue
            row: dict = {"delay": float(delay), "time": float(time), "what": what}
            pin = PIN.match(what)
            if pin and edge:
                row["what"] = pin.group(1)
                if pin.group(2) not in ("in", "out"):
                    row["cell"] = pin.group(2).replace(CELL_PREFIX, "")
                else:
                    row["port"] = pin.group(2)
            path[section].append(row)
        slack = re.search(r"(-?\d+\.\d+)\s+slack \((MET|VIOLATED)\)", block)
        path["slack"] = float(slack.group(1))
        paths.append(path)
    return paths


def parse_endpoints(text: str) -> dict[str, float]:
    """Slack of every endpoint in an `-format end` report (the worst when it is listed twice)."""
    out: dict[str, float] = {}
    for line in text.splitlines():
        m = END_ROW.match(line.strip())
        if not m:
            m2 = re.match(r"^(\S+) \((output|input)\)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+) \((MET|VIOLATED)\)$", line.strip())
            if not m2:
                continue
            name, slack = m2.group(1), float(m2.group(5))
        else:
            name, slack = m.group(1), float(m.group(5))
        out[name] = min(slack, out.get(name, slack))
    return out


def summary(endpoints: dict[str, float]) -> dict:
    failing = [s for s in endpoints.values() if s < 0]
    return {
        "worst": min(endpoints.values()),
        "total": round(sum(failing), 4),
        "failing": len(failing),
        "endpoints": len(endpoints),
    }


def tag(pct: float) -> str:
    return str(pct).replace(".", "p")


def tcl_pin(name: str) -> str:
    return "{" + name.replace("[", "\\[").replace("]", "\\]") + "}"


def clock_pin(path: dict) -> str:
    """The clock pin of the flip-flop a path starts at."""
    rows = [r["what"] for r in path["launch"] if r["what"].startswith(path["start"] + "/")]
    return rows[0]


def end_pin(path: dict) -> str:
    return path["launch"][-1]["what"]


def flow_metric(design: str, key: str) -> float:
    return json.loads((WORK / design / "logs" / "6_report.json").read_text())[key]


def design_data(spec: dict) -> dict:
    design = spec["id"]
    print(f"  {design}")
    sdc = (WORK / design / "results" / "6_final.sdc").read_text()
    clock = re.search(r"create_clock -name (\S+) -period ([\d.]+) \[get_ports", sdc)
    clock_name, period = clock.group(1), float(clock.group(2))

    # Pass 1: every scene, both checks.
    script = []
    for corner in CORNERS:
        for check in ("max", "min"):
            base = f"report_checks -path_delay {check} -scenes {scene(corner)} -digits 4"
            script.append(f"{base} -group_path_count 100000 -format end > /out/end_{corner['id']}_{check}.rpt")
            script.append(f"{base} -group_path_count 1 -format full_clock_expanded > /out/worst_{corner['id']}_{check}.rpt")
            script.append(f"{base} -path_group {clock_name} -format full_clock_expanded > /out/reg_{corner['id']}_{check}.rpt")
    out = timer(design, "\n".join(script) + "\n")

    scenes: dict[str, dict] = {}
    reg: dict[tuple[str, str], dict] = {}
    for corner in CORNERS:
        per = {}
        for check, name in (("max", "setup"), ("min", "hold")):
            endpoints = parse_endpoints((out / f"end_{corner['id']}_{check}.rpt").read_text())
            paths = parse_paths((out / f"worst_{corner['id']}_{check}.rpt").read_text())
            worst = min(paths, key=lambda p: p["slack"])
            assert worst["scene"] == scene(corner)
            stats = summary(endpoints)
            assert abs(stats["worst"] - worst["slack"]) < 1e-4, (design, corner["id"], check, stats["worst"], worst["slack"])
            per[name] = {**stats, "path": worst}
            reg[(corner["id"], name)] = parse_paths((out / f"reg_{corner['id']}_{check}.rpt").read_text())[0]
        scenes[corner["id"]] = per

    # Each scene must give what a run with that library alone gives.
    for corner in CORNERS:
        alone = single_corner(design, corner)
        for name in ("setup", "hold"):
            assert abs(alone[name] - scenes[corner["id"]][name]["worst"]) < 1e-4, (design, corner["id"], name)

    # The typical scene is the one the flow itself reported.
    assert abs(scenes["tt"]["setup"]["worst"] - flow_metric(design, "finish__timing__setup__ws")) < 1e-3, design
    assert abs(scenes["tt"]["hold"]["worst"] - flow_metric(design, "finish__timing__hold__ws")) < 1e-3, design

    # Pass 2: one hold path at the fast scene and one setup path at the slow scene, under derates.
    targets = {"hold": ("min", "ff", reg[("ff", "hold")]), "setup": ("max", "ss", reg[("ss", "setup")])}
    for _, _, path in targets.values():
        # Both must run from one flip-flop to another, so that there are two clock paths to compare.
        assert "port" not in path["start"] and path["launch"][-1]["what"].endswith("/D"), (design, path["start"], path["end"])
    script = []
    for pct in DERATES:
        script.append("unset_timing_derate")
        if pct:
            script.append(f"set_timing_derate -early {1 - pct / 100:.3f}")
            script.append(f"set_timing_derate -late {1 + pct / 100:.3f}")
        for crpr in (1, 0):
            script.append(f"set sta_crpr_enabled {crpr}")
            for name, (check, cid, path) in targets.items():
                corner = next(c for c in CORNERS if c["id"] == cid)
                base = f"report_checks -path_delay {check} -scenes {scene(corner)} -digits 4"
                script.append(
                    f"{base} -from [get_pins {tcl_pin(clock_pin(path))}] -to [get_pins {tcl_pin(end_pin(path))}] "
                    f"-format full_clock_expanded > /out/var_{name}_{tag(pct)}_{crpr}.rpt"
                )
                script.append(f"{base} -group_path_count 100000 -format end > /out/varend_{name}_{tag(pct)}_{crpr}.rpt")
    out = timer(design, "\n".join(script) + "\n")

    variation = {}
    for name, (check, cid, path) in targets.items():
        steps = []
        for pct in DERATES:
            step: dict = {"pct": pct}
            for crpr in (1, 0):
                found = parse_paths((out / f"var_{name}_{tag(pct)}_{crpr}.rpt").read_text())[0]
                assert found["start"] == path["start"] and found["end"] == path["end"], (design, name, pct)
                stats = summary(parse_endpoints((out / f"varend_{name}_{tag(pct)}_{crpr}.rpt").read_text()))
                key = "removed" if crpr else "kept"
                step[key] = {"slack": found["slack"], "required": found["required"], "worst": stats["worst"], "failing": stats["failing"]}
                if crpr:
                    step["path"] = found
            steps.append(step)
        # With no derate the path is the one pass 1 found, and removal changes nothing.
        assert abs(steps[0]["removed"]["slack"] - path["slack"]) < 1e-4, (design, name)
        assert abs(steps[0]["removed"]["slack"] - steps[0]["kept"]["slack"]) < 1e-4, (design, name)
        variation[name] = {"corner": cid, "start": path["start"], "end": path["end"], "steps": steps}

    return {
        "id": design,
        "designName": spec["designName"],
        "clock": clock_name,
        "periodNs": period,
        "scenes": scenes,
        "variation": variation,
    }


# --------------------------------------------------------------------------- #
# Files for the annotated viewer
# --------------------------------------------------------------------------- #


def gcd_report() -> Path:
    """The report the file viewer reads: gcd with the example margins, written by the timer."""
    script = "source /scripts/sta_margins.tcl\n"
    for i, corner in enumerate(CORNERS):
        script += (
            f"report_checks -path_delay max -scenes {scene(corner)} -path_group core_clock -format full -digits 3 "
            f"{'>' if i == 0 else '>>'} /out/scenes.rpt\n"
        )
    fast = next(c for c in CORNERS if c["id"] == "ff")
    script += f"report_checks -path_delay min -scenes {scene(fast)} -path_group core_clock -format full_clock_expanded -digits 3 >> /out/scenes.rpt\n"
    out = timer("gcd", script)
    target = WORK / "corners" / "gcd" / "scenes.rpt"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text((out / "scenes.rpt").read_text())
    return target


def margins_data(report: Path) -> dict:
    """The example margins as written in the script, and what the report says with them."""
    text = (SCRIPTS / "sta_margins.tcl").read_text()
    value = lambda pattern: float(re.search(pattern, text, re.M).group(1))
    paths = parse_paths(report.read_text())
    slow, hold = paths[0], paths[-1]
    assert slow["scene"] == scene(CORNERS[0]) and hold["scene"] == scene(CORNERS[2]) and len(paths) == len(CORNERS) + 1
    return {
        "early": value(r"^set_timing_derate -early ([\d.]+)"),
        "late": value(r"^set_timing_derate -late ([\d.]+)"),
        "setupUncertaintyNs": value(r"^set_clock_uncertainty -setup ([\d.]+)"),
        "holdUncertaintyNs": value(r"^set_clock_uncertainty -hold ([\d.]+)"),
        "setupSlowSlackNs": slow["slack"],
        "holdFastSlackNs": hold["slack"],
    }


def scenes_picks(l: list[str]) -> list[tuple[str, int, int]]:
    libs = find(l, r"^set lib_ss")
    read_lib = find(l, r"^# The same cells")
    layout = find(l, r"^# The finished layout")
    wires = find(l, r"^# The extracted wires")
    scenes = find(l, r"^# A scene is")
    return [
        ("sc-comment", 0, libs - 2),
        ("sc-libs", libs, read_lib - 2),
        ("sc-read", read_lib, layout - 2),
        ("sc-layout", layout, wires - 2),
        ("sc-wires", wires, scenes - 2),
        ("sc-scenes", scenes, len(l) - 1),
    ]


def margins_picks(l: list[str]) -> list[tuple[str, int, int]]:
    derate = find(l, r"^# Variation inside one chip")
    clock = find(l, r"^# The clock edge")
    return [("mg-comment", 0, derate - 2), ("mg-derate", derate, clock - 2), ("mg-uncertainty", clock, len(l) - 1)]


def liberty_picks(l: list[str]) -> list[tuple[str, int, int]]:
    name = find(l, r"^library \(")
    units = find(l, r"time_unit")
    cond = find(l, r"operating_conditions \(")
    nom = find(l, r"nom_process")
    cell = find(l, r'cell \("sky130_fd_sc_hd__inv_1"\)')
    timing = find(l, r"timing \(\) \{", find(l, r'pin \("Y"\)', cell))
    rise = find(l, r"cell_rise \(", timing)
    rise_end = find(l, r"^\s*\}", rise)
    assert find(l, r"default_operating_conditions") in (cond - 1, cond - 2)
    return [
        ("lb-name", name, name),
        ("lb-units", units, units + 4),
        ("lb-conditions", cond - 2 if "default_operating_conditions" in l[cond - 2] else cond - 1, cond + 5),
        ("lb-nominal", nom, nom + 2),
        ("lb-cell", cell, cell),
        ("lb-table", rise, rise_end),
    ]


def report_picks(l: list[str]) -> list[tuple[str, int, int]]:
    slow = find(l, r"^Startpoint:")
    slow_corner = find(l, r"^Corner: func_ss", slow)
    slow_slack = find(l, r"slack \(", slow_corner)
    typical = find(l, r"^Corner: func_tt", slow_slack)
    fast = find(l, r"^Corner: func_ff", typical)
    start = find(l, r"^Startpoint:", fast)
    assert "Path Type: min" in l[start : start + 8]
    corner = find(l, r"^Corner: func_ff", start)
    launch = find(l, r"clock core_clock \(rise edge\)", corner)
    arrival = find(l, r"data arrival time", launch)
    uncertainty = find(l, r"clock uncertainty", arrival)
    crpr = find(l, r"clock reconvergence pessimism", arrival)
    hold = find(l, r"library hold time", arrival)
    slack = find(l, r"slack \(", hold)
    assert uncertainty + 1 == crpr and crpr + 1 == hold
    return [
        ("rp-scene", slow, slow_corner),
        ("rp-setup", slow_slack - 4, slow_slack),
        ("rp-header", start, corner),
        ("rp-launch", launch - 2, arrival),
        ("rp-capture", arrival + 2, uncertainty - 1),
        ("rp-uncertainty", uncertainty, uncertainty),
        ("rp-crpr", crpr, crpr),
        ("rp-check", hold, hold + 1),
        ("rp-slack", hold + 2, slack),
    ]


def main() -> None:
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    print("Baking corner and variation data")
    corners, samples = library_data()
    designs = [design_data(spec) for spec in manifest["specimens"]]
    report = gcd_report()
    slow = next(c for c in CORNERS if c["id"] == "ss")
    data = {
        "source": {
            "tool": "OpenROAD (OpenSTA)",
            "image": ORFS_IMAGE,
            "pdk": "sky130hd",
            "mode": MODE,
            "derates": DERATES,
            "sampleEdgeNs": SAMPLE_EDGE_NS,
            "sampleLoadPf": SAMPLE_LOAD_PF,
        },
        "corners": corners,
        "samples": samples,
        "designs": designs,
        "margins": margins_data(report),
        "files": {
            "scenes": excerpt(SCRIPTS / "sta_scenes.tcl", "eda/scripts/sta_scenes.tcl", scenes_picks),
            "margins": excerpt(SCRIPTS / "sta_margins.tcl", "eda/scripts/sta_margins.tcl", margins_picks),
            "liberty": excerpt(lib_path(slow), f"{CELL_PREFIX}{slow['name']}.lib", liberty_picks),
            "report": excerpt(report, "scenes.rpt", report_picks),
        },
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"wrote {OUT_PATH.relative_to(PUBLIC_DATA.parent.parent)} ({OUT_PATH.stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
