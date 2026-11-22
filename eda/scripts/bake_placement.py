#!/usr/bin/env python3
"""
Bake the data behind the Placement & Optimization topic into public/data/placement/design.json.

  designs   For micro_pipe, gcd and riscv32i:
            snapshots    Where every cell is at four moments of placement. The last
                         two are read from the databases the flow wrote after global
                         placement (3_3_place_gp.odb) and after detailed placement
                         (3_5_place_dp.odb). The first two come from running the
                         flow's own global placement command again on the flow's own
                         input (3_2_place_iop.odb) and stopping it early: once after
                         the initial placement, once at a chosen overflow. A third,
                         unstopped re-run is compared with the flow's result, cell by
                         cell, to show that the re-runs follow the same course.
            convergence  Every row of the overflow and wirelength table that global
                         placement printed in the flow's log.
            repair       What the electrical and timing repair inside global placement
                         found and changed, from the same log.
            legalization The numbers detailed placement printed about itself.
            stages       Timing, area and cell count at the end of each step, from the
                         metrics files (logs/*.json) the flow writes next to each log.
  sizing    One gate driving 1 to 64 flip-flop inputs, repaired in six ways. Each
            circuit is written here and timed by OpenSTA with the SKY130 library and
            the wire capacitance per micrometre that the flow uses for placement.
  files     Verbatim, line-numbered excerpts for the annotated file viewer.

Inputs:
  eda/work/<design>/{results,logs}   outputs of eda/scripts/run_orfs.sh
  eda/work/pdk/*.lib                 the Liberty file, copied out of the flow image by run_orfs.sh
  public/data/manifest.json          from bake_all.py

Tool, run through Docker from the host:
  openroad/orfs:26Q4-529-gf5504444e (OpenROAD, OpenSTA)

Run from the repository root:
  python3 eda/scripts/bake_placement.py
"""

from __future__ import annotations

import json
import re
import tempfile
from pathlib import Path

from bake_rtl import ORFS_IMAGE, ORFS_LIB, PUBLIC_DATA, REPO_ROOT, WORK, docker, excerpt, find
from liberty_lite import cell_block, parse_group

OUT_PATH = PUBLIC_DATA / "placement" / "design.json"
OPENROAD = "/OpenROAD-flow-scripts/tools/install/OpenROAD/bin/openroad"
PLATFORM = "/OpenROAD-flow-scripts/flow/platforms/sky130hd"
CELL_PREFIX = "sky130_fd_sc_hd__"
HOST_LIB = WORK / "pdk" / "sky130_fd_sc_hd__tt_025C_1v80.lib"

# The steps of the flow whose metrics file is read, with the prefix the flow gives their keys.
STAGES = [
    ("2_1_floorplan", "floorplan", "Before placement"),
    ("3_3_place_gp", "globalplace", "Global placement"),
    ("3_5_place_dp", "detailedplace", "Detailed placement"),
    ("4_1_cts", "cts", "Clock tree"),
    ("5_1_grt", "globalroute", "Global routing"),
    ("6_report", "finish", "Finished"),
]

# --------------------------------------------------------------------------- #
# Snapshots of the placement
# --------------------------------------------------------------------------- #

SNAPSHOT_TCL = r"""
read_liberty %(lib)s
read_db $::env(ODB)
if { $::env(GPL_ARGS) ne "" } {
  read_sdc $::env(SDC)
  source %(platform)s/setRC.tcl
  set_dont_use $::env(DONT_USE)
  remove_buffers
  buffer_ports
  global_placement {*}$::env(GPL_ARGS)
}
set f [open $::env(OUT) w]
foreach inst [[ord::get_db_block] getInsts] {
  set bb [$inst getBBox]
  puts $f "[$inst getName] [[$inst getMaster] getName] [$bb xMin] [$bb yMin] [$bb xMax] [$bb yMax] [$inst getPlacementStatus]"
}
close $f
""" % {"lib": ORFS_LIB, "platform": PLATFORM}

ITERATION_ROW = re.compile(r"^\s+(\d+) \|\s+([\d.]+) \|\s+([\d.e+]+) \|", re.M)


def read_dump(path: Path) -> dict[str, tuple]:
    out = {}
    for line in path.read_text().splitlines():
        name, master, x0, y0, x1, y1, status = line.split()
        out[name] = (master, int(x0), int(y0), int(x1), int(y1), status)
    return out


def kind_of(name: str, master: str, base: set[str]) -> str:
    """t tap cell, p buffer on a port, b buffer added by repair, f flip-flop, c any other cell."""
    if "tapvpwrvgnd" in master:
        return "t"
    if re.fullmatch(r"(input|output)\d+", name):
        return "p"
    if name not in base:
        return "b"
    if re.search(r"__(s?df|edf|dl)", master):
        return "f"
    return "c"


def pack(dump: dict[str, tuple], base: set[str], row_height: int) -> dict:
    """Positions in hundredths of a micrometre, taps first, then by name."""
    order = sorted(dump, key=lambda n: (kind_of(n, dump[n][0], base) != "t", n))
    for name in order:
        assert dump[name][4] - dump[name][2] == row_height, f"{name} is not one row high"
    kinds = "".join(kind_of(n, dump[n][0], base) for n in order)
    return {
        "instances": len(order),
        "movable": sum(1 for k in kinds if k != "t"),
        "added": kinds.count("b"),
        "x": [round(dump[n][1] / 10) for n in order],
        "y": [round(dump[n][2] / 10) for n in order],
        "w": [round((dump[n][3] - dump[n][1]) / 10) for n in order],
        "kind": kinds,
    }


def check_legal(dump: dict[str, tuple], core: list[int], site: int, row: int) -> None:
    """Every cell on a site of a row, and no two cells of a row overlapping."""
    rows: dict[int, list[tuple[int, int]]] = {}
    for name, (_, x0, y0, x1, _, _) in dump.items():
        assert (y0 - core[1]) % row == 0 and (x0 - core[0]) % site == 0, f"{name} is off the grid"
        rows.setdefault(y0, []).append((x0, x1))
    for spans in rows.values():
        spans.sort()
        assert all(a[1] <= b[0] for a, b in zip(spans, spans[1:])), "two cells overlap"


def placement_snapshots(spec: dict, out: Path) -> dict:
    base_dir = WORK / spec["id"]
    gp_log = (base_dir / "logs" / "3_3_place_gp.log").read_text()
    dp_log = (base_dir / "logs" / "3_5_place_dp.log").read_text()
    command = re.search(r"^global_placement (.+)$", gp_log, re.M).group(1)
    dont_use = re.search(r'^set_dont_use "(.+)"$', (base_dir / "logs" / "2_1_floorplan.log").read_text(), re.M).group(1)
    rows = [(int(i), float(o), float(h)) for i, o, h in ITERATION_ROW.findall(gp_log)]
    flow_iterations = int(re.search(r"GPL-1001\] Global placement finished at iteration (\d+)", gp_log).group(1))
    flow_hpwl = float(re.search(r"GPL-1018\] Final HPWL \(um\): ([\d.]+)", gp_log).group(1))
    mid_overflow = round(rows[0][1] * 0.6, 2)

    runs = [
        ("base", "3_2_place_iop", None),
        ("initial", "3_2_place_iop", f"{command} -skip_nesterov_place"),
        ("spreading", "3_2_place_iop", f"{command} -overflow {mid_overflow}"),
        ("replica", "3_2_place_iop", command),
        ("global", "3_3_place_gp", None),
        ("legal", "3_5_place_dp", None),
    ]
    (out / "snapshot.tcl").write_text(SNAPSHOT_TCL)
    (out / "dont_use.txt").write_text(dont_use)
    script = []
    for tag, odb, args in runs:
        script.append(
            f"ODB=/r/{odb}.odb SDC=/r/{odb}.sdc GPL_ARGS='{args or ''}' DONT_USE=\"$(cat /out/dont_use.txt)\" "
            f"OUT=/out/{spec['id']}_{tag}.txt {OPENROAD} -no_init -exit /out/snapshot.tcl > /out/{spec['id']}_{tag}.log 2>&1"
        )
    docker(ORFS_IMAGE, [(base_dir / "results", "/r", "ro"), (out, "/out", "rw")], " && ".join(script) + " && chmod a+rw /out/*")

    dumps = {tag: read_dump(out / f"{spec['id']}_{tag}.txt") for tag, _, _ in runs}
    logs = {tag: (out / f"{spec['id']}_{tag}.log").read_text() for tag, _, _ in runs}

    # The unstopped re-run has to arrive where the flow did.
    replica_log = logs["replica"]
    assert int(re.search(r"GPL-1001\].*iteration (\d+)", replica_log).group(1)) == flow_iterations
    assert float(re.search(r"GPL-1018\].*: ([\d.]+)", replica_log).group(1)) == flow_hpwl
    assert dumps["replica"] == dumps["global"], f"{spec['id']}: the re-run does not match the flow's placement"

    block = re.search(r"GPL-0004\] CoreBBox: \(\s*([\d.]+)\s+([\d.]+) \) \(\s*([\d.]+)\s+([\d.]+) \)", gp_log)
    core = [round(float(v) * 1000) for v in block.groups()]
    site = re.search(r"GPL-0003\] SiteSize: \(\s*([\d.]+)\s+([\d.]+) \)", gp_log)
    site_w, row_h = round(float(site.group(1)) * 1000), round(float(site.group(2)) * 1000)
    die = re.search(r"GPL-0012\] Die BBox:\s+\(\s*([\d.]+)\s+([\d.]+) \) \(\s*([\d.]+)\s+([\d.]+) \)", gp_log)
    check_legal(dumps["legal"], core, site_w, row_h)
    off_grid = sum(1 for (_, x0, y0, _, _, status) in dumps["global"].values() if status == "PLACED" and ((y0 - core[1]) % row_h or (x0 - core[0]) % site_w))

    base = set(dumps["base"])
    mid_log = logs["spreading"]
    mid_rows = ITERATION_ROW.findall(mid_log)
    hpwl_legal = float(re.search(r"DPL-0022\] HPWL after\s+([\d.]+)", dp_log).group(1))

    def snap(tag: str, iteration: int | None, overflow: float | None, hpwl: float) -> dict:
        return {"id": tag, "iteration": iteration, "overflow": overflow, "hpwlUm": round(hpwl, 1), **pack(dumps[tag], base, row_h)}

    snapshots = [
        snap("initial", rows[0][0], rows[0][1], rows[0][2]),
        snap(
            "spreading",
            int(re.search(r"GPL-1001\].*iteration (\d+)", mid_log).group(1)),
            float(mid_rows[-1][1]),
            float(re.search(r"GPL-1018\].*: ([\d.]+)", mid_log).group(1)),
        ),
        snap("global", flow_iterations, rows[-1][1], flow_hpwl),
        snap("legal", None, None, hpwl_legal),
    ]
    assert snapshots[0]["added"] == 0 and snapshots[1]["overflow"] <= mid_overflow

    bins = re.search(r"GPL-0028\] Bin count \(X, Y\):\s+(\d+) ,\s+(\d+)", gp_log)
    bin_size = re.search(r"GPL-0029\] Bin size \(W \* H\):\s+([\d.]+) \*\s+([\d.]+) um", gp_log)
    return {
        "die": [float(v) for v in die.groups()],
        "core": [v / 1000 for v in core],
        "rowHeightUm": row_h / 1000,
        "siteWidthUm": site_w / 1000,
        "command": f"global_placement {command}",
        "targetDensity": round(float(re.search(r"-density ([\d.]+)", command).group(1)), 3),
        "startUtilizationPct": float(re.search(r"GPL-0019\] Utilization:\s+([\d.]+) %", gp_log).group(1)),
        "bins": {"nx": int(bins.group(1)), "ny": int(bins.group(2)), "widthUm": float(bin_size.group(1)), "heightUm": float(bin_size.group(2))},
        "snapshots": snapshots,
        "offGridAfterGlobal": off_grid,
        "convergence": [{"iteration": i, "overflow": o, "hpwlUm": round(h, 1)} for i, o, h in rows],
    }


# --------------------------------------------------------------------------- #
# What the logs say
# --------------------------------------------------------------------------- #


def number(pattern: str, text: str, default: float | None = None) -> float | None:
    m = re.search(pattern, text, re.M)
    return float(m.group(1)) if m else default


def repair_summary(spec: dict) -> dict:
    log = (WORK / spec["id"] / "logs" / "3_3_place_gp.log").read_text()
    passes = []
    for chunk in log.split("[INFO GPL-0100]")[1:]:
        chunk = chunk.split("[INFO GPL-0111]")[0]
        head = re.search(r"GPL-0101\]\s+Iter: (\d+), overflow: ([\d.]+)", chunk)
        finals = re.findall(r"^\s+final \|\s+([+\-\d.]+)% \|\s+(\d+) \|\s+(\d+) \|\s+(\d+)", chunk, re.M)
        assert len(finals) == 2, f"{spec['id']}: expected two repair tables per pass"
        design, rebuffer = finals
        passes.append({
            "iteration": int(head.group(1)),
            "overflow": float(head.group(2)),
            "slewViolations": int(number(r"RSZ-0034\] Found (\d+) slew", chunk, 0)),
            "fanoutViolations": int(number(r"RSZ-0035\] Found (\d+) fanout", chunk, 0)),
            "capViolations": int(number(r"RSZ-0036\] Found (\d+) capacitance", chunk, 0)),
            "resized": int(design[1]),
            "buffersForLimits": int(design[2]),
            "netsRepaired": int(design[3]),
            "buffersRemoved": int(rebuffer[1]),
            "buffersForTiming": int(rebuffer[2]),
            "areaDeltaUm2": number(r"GPL-0107\].*delta area: ([\-\d.]+) um", chunk),
            "worstSlackNs": round(number(r"GPL-0106\].*worst slack ([\-\d.e+]+)", chunk) * 1e9, 4),
        })
    return {
        "synthesisBuffersRemoved": int(number(r"RSZ-0026\] Removed (\d+) buffers", log)),
        "inputBuffers": int(number(r"RSZ-0027\] Inserted (\d+) ", log)),
        "outputBuffers": int(number(r"RSZ-0028\] Inserted (\d+) ", log)),
        "instancesAtStart": int(number(r"GPL-0006\] Number of instances:\s+(\d+)", log)),
        "movableAtStart": int(number(r"GPL-0007\] Movable instances:\s+(\d+)", log)),
        "fixedAtStart": int(number(r"GPL-0008\] Fixed instances:\s+(\d+)", log)),
        "passes": passes,
        "originalAreaUm2": number(r"GPL-1011\] Original area \(um\^2\): ([\d.]+)", log),
        "timingAreaPct": number(r"GPL-1013\].*\(\+?([\-\d.]+)%\)", log),
        "routabilityInflationPct": number(r"GPL-1012\].*\(\+?([\-\d.]+)%\)", log),
        "routabilityPasses": len(re.findall(r"GPL-0040\] Routability pass", log)),
    }


def legalization_summary(spec: dict) -> dict:
    log = (WORK / spec["id"] / "logs" / "3_5_place_dp.log").read_text()
    first = re.search(r"^\s+0 \|\s+(\d+) \|\s+(\d+) \|\s+(\d+)\s*$", log, re.M)
    legal = log.split("Detailed Placement Analysis")[1].split("Place Optimization Analysis")[0]
    improve = log.split("Place Optimization Analysis")[1]
    for code in ("0313", "0315", "0314", "0311"):
        assert re.findall(rf"DPL-{code}\] Found (\d+) ", log)[-1] == "0", f"{spec['id']}: DPL-{code} is not clean"
    return {
        "violationsBefore": int(first.group(1)),
        "illegalCellsBefore": int(first.group(2)),
        "moves": int(number(r"total moves\s+(\d+)", legal)),
        "averageDisplacementUm": number(r"average displacement\s+([\d.]+)", legal),
        "maxDisplacementUm": number(r"max displacement\s+([\d.]+)", legal),
        "hpwlBeforeUm": number(r"original HPWL\s+([\d.]+)", legal),
        "hpwlLegalizedUm": number(r"legalized HPWL\s+([\d.]+)", legal),
        "relocated": int(number(r"relocated cells\s+(\d+)", improve)),
        "hpwlImprovedUm": number(r"improved HPWL\s+([\d.]+)", improve),
        "flips": int(number(r"DPL-0383\] Performed (\d+) cell flips", log)),
        "mirrored": int(number(r"DPL-0020\] Mirrored (\d+) instances", log)),
        "hpwlFinalUm": number(r"DPL-0022\] HPWL after\s+([\d.]+)", log),
    }


def stage_metrics(spec: dict) -> list[dict]:
    out = []
    for step, prefix, label in STAGES:
        m = json.loads((WORK / spec["id"] / "logs" / f"{step}.json").read_text())
        get = lambda key: m[f"{prefix}__{key}"]  # noqa: E731
        out.append({
            "id": step,
            "label": label,
            "wsNs": round(get("timing__setup__ws"), 4),
            "tnsNs": round(get("timing__setup__tns"), 3),
            "holdWsNs": round(get("timing__hold__ws"), 4),
            # The last step counts filler cells too, which says nothing about the logic.
            "instances": None if prefix == "finish" else int(get("design__instance__count")),
            "areaUm2": round(get("design__instance__area"), 1),
            "utilizationPct": round(100 * get("design__instance__utilization"), 1),
        })
    return out


# --------------------------------------------------------------------------- #
# One gate, many loads, six repairs (OpenSTA)
# --------------------------------------------------------------------------- #

FANOUTS = [1, 2, 4, 8, 16, 32, 64, 128]
WIRE_UM_PER_LOAD = 5.0
LOAD_CELL = "dfxtp_1"
PREVIOUS_CELL = "inv_1"
# (id, driver, buffers as (cell, how many), smallest fanout it is offered for)
OPTIONS = [
    ("x1", "nand2_1", None, 1),
    ("x2", "nand2_2", None, 1),
    ("x4", "nand2_4", None, 1),
    ("x8", "nand2_8", None, 1),
    ("buffer", "nand2_1", ("buf_8", 1), 4),
    ("tree", "nand2_1", ("buf_4", 4), 16),
]


def sizing_netlist(driver: str, buffers: tuple[str, int] | None, fanout: int) -> tuple[str, dict[str, int]]:
    """Returns the Verilog and, per net, how many inputs hang on it."""
    lines = [
        f"module sz (input clk, input d, input en, output [{fanout - 1}:0] q);",
        "  wire a, b, n0;",
        f"  {CELL_PREFIX}dfxtp_1 launch (.CLK(clk), .D(d), .Q(a));",
        f"  {CELL_PREFIX}{PREVIOUS_CELL} prev (.A(a), .Y(b));",
        f"  {CELL_PREFIX}{driver} drv (.A(b), .B(en), .Y(n0));",
    ]
    sinks: dict[str, int] = {}
    if buffers is None:
        nets = ["n0"]
    else:
        cell, count = buffers
        nets = [f"m{i}" for i in range(count)]
        sinks["n0"] = count
        for i, net in enumerate(nets):
            lines.append(f"  wire {net};")
            lines.append(f"  {CELL_PREFIX}{cell} buf{i} (.A(n0), .X({net}));")
    for i in range(fanout):
        net = nets[i % len(nets)]
        sinks[net] = sinks.get(net, 0) + 1
        lines.append(f"  {CELL_PREFIX}{LOAD_CELL} load{i} (.CLK(clk), .D({net}), .Q(q[{i}]));")
    lines.append("endmodule")
    return "\n".join(lines) + "\n", sinks


def sizing_script(netlist: str, sinks: dict[str, int], wire_pf_per_um: float, report: str) -> str:
    return "\n".join([
        f"read_lef {PLATFORM}/lef/sky130_fd_sc_hd.tlef",
        f"read_lef {PLATFORM}/lef/sky130_fd_sc_hd_merged.lef",
        f"read_liberty {ORFS_LIB}",
        f"read_verilog {netlist}",
        "link_design sz",
        "create_clock -name clk -period 100 [get_ports clk]",
        "set_input_delay 0 -clock clk [get_ports d]",
        "set_case_analysis 1 [get_ports en]",
        *(f"set_load {n * WIRE_UM_PER_LOAD * wire_pf_per_um:.6f} [get_nets {net}]" for net, n in sinks.items()),
        f"report_checks -path_delay max -group_path_count 1 -digits 4 -fields {{slew capacitance}} > {report}",
    ]) + "\n"


PATH_LINE = re.compile(r"^\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+) [\^v] (\w+)/(\w+) \((\w+)\)", re.M)


def parse_sizing(report: str, max_slew: float, max_cap_ff: dict[str, float]) -> dict:
    """Stage delays along the worst path, and whether any stage is outside the limits the library states."""
    stages = []
    for cap, slew, delay, _, inst, _pin, cell in PATH_LINE.findall(report):
        if inst == "launch":
            continue
        stages.append({"cell": cell.removeprefix(CELL_PREFIX), "delayNs": float(delay), "slewNs": float(slew), "loadFf": round(float(cap) * 1000, 2)})
    return {
        "stages": stages,
        "delayNs": round(sum(s["delayNs"] for s in stages), 4),
        "slewAtLoadsNs": stages[-1]["slewNs"],
        "slewViolation": any(s["slewNs"] > max_slew for s in stages),
        "capViolation": any(s["loadFf"] > max_cap_ff[s["cell"]] for s in stages),
    }


def input_cap_ff(lib: str, cell: str, pin: str) -> float:
    """What a cell's input adds to the net that drives it, as the library states it."""
    match = next(p for p in lib_cell(lib, cell).find("pin") if p.args == [pin])
    return round(match.num("capacitance") * 1000, 2)


def output_max_cap_ff(lib: str, cell: str) -> float:
    pins = [p for p in lib_cell(lib, cell).find("pin") if p.attrs.get("direction") == "output"]
    assert len(pins) == 1, f"{cell}: expected one output pin"
    return round(pins[0].num("max_capacitance") * 1000, 2)


def lib_cell(text: str, cell: str):
    return parse_group(cell_block(text, f"{CELL_PREFIX}{cell}"))


def sizing_sweep() -> dict:
    lib = HOST_LIB.read_text()
    area = {c: lib_cell(lib, c).num("area") for c in {o[1] for o in OPTIONS} | {o[2][0] for o in OPTIONS if o[2]}}
    max_slew = float(re.search(r"default_max_transition : ([\d.]+)", lib).group(1))
    max_cap_ff = {c: output_max_cap_ff(lib, c) for c in [*area, PREVIOUS_CELL]}
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        wire = docker(ORFS_IMAGE, [], f"grep -E '^set_layer_rc -layer|^set_wire_rc -signal' {PLATFORM}/setRC.tcl")
        layer = re.search(r"set_wire_rc -signal -layer (\w+)", wire).group(1)
        wire_pf_per_um = float(re.search(rf"-layer {layer} -capacitance ([\d.eE+\-]+)", wire).group(1))
        names = []
        for fanout in FANOUTS:
            for opt_id, driver, buffers, min_fanout in OPTIONS:
                if fanout < min_fanout:
                    continue
                name = f"sz_{opt_id}_{fanout}"
                netlist, sinks = sizing_netlist(driver, buffers, fanout)
                (out / f"{name}.v").write_text(netlist)
                (out / f"{name}.tcl").write_text(sizing_script(f"/out/{name}.v", sinks, wire_pf_per_um, f"/out/{name}.rpt"))
                names.append((name, fanout, opt_id, driver, buffers))
        docker(ORFS_IMAGE, [(out, "/out", "rw")], " && ".join(f"{OPENROAD} -no_init -exit /out/{n[0]}.tcl > /out/{n[0]}.log 2>&1" for n in names) + " && chmod a+rw /out/*")
        cases = []
        for name, fanout, opt_id, driver, buffers in names:
            parsed = parse_sizing((out / f"{name}.rpt").read_text(), max_slew, max_cap_ff)
            added = area[driver] - area["nand2_1"] + (area[buffers[0]] * buffers[1] if buffers else 0)
            # The first stage is the gate before the driver: the load it sees is the driver's input.
            cases.append({
                "fanout": fanout,
                "option": opt_id,
                "driver": driver,
                "buffers": {"cell": buffers[0], "count": buffers[1]} if buffers else None,
                "addedAreaUm2": round(added, 3),
                "driverInputFf": input_cap_ff(lib, driver, "A"),
                **parsed,
            })
    return {
        "fanouts": FANOUTS,
        "loadCell": LOAD_CELL,
        "previousCell": PREVIOUS_CELL,
        "wireUmPerLoad": WIRE_UM_PER_LOAD,
        "wireLayer": layer,
        "wireFfPerUm": round(wire_pf_per_um * 1000, 4),
        "maxSlewNs": max_slew,
        "maxLoadFf": max_cap_ff,
        "baseAreaUm2": area["nand2_1"],
        "cases": cases,
    }


# --------------------------------------------------------------------------- #
# Excerpts
# --------------------------------------------------------------------------- #


def gp_log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    ports = find(l, r"Perform port buffering")
    command = find(l, r"^global_placement ")
    area = find(l, r"GPL-0016\] Core area")
    counts = find(l, r"GPL-0006\] Number of instances")
    util = find(l, r"GPL-0019\] Utilization")
    density = find(l, r"GPL-0023\] Placement target density")
    bins = find(l, r"GPL-0028\] Bin count")
    table = find(l, r"^Iteration \| Overflow")
    timing = find(l, r"GPL-0100\] Timing-driven iteration 1")
    rebuffer = find(l, r"^\s+Iter\s+\|\s+Area\s+\|\s+Removed", timing)
    rebuffer_end = find(l, r"^\s+final \|", rebuffer)
    slack = find(l, r"GPL-0106\]", timing)
    route = find(l, r"GPL-0040\] Routability pass 1")
    done = find(l, r"GPL-1001\]")
    final = find(l, r"GPL-1011\]")
    return [
        ("gp-ports", ports, ports + 2),
        ("gp-command", command, command),
        ("gp-area", area, area + 1),
        ("gp-counts", counts, counts + 2),
        ("gp-util", util, util),
        ("gp-density", density, density),
        ("gp-bins", bins, bins + 1),
        ("gp-table", table, table + 4),
        ("gp-timing", timing, timing + 1),
        ("gp-rebuffer", rebuffer, rebuffer + 3),
        ("gp-rebuffer-2", rebuffer_end, rebuffer_end),
        ("gp-slack", slack, slack + 1),
        ("gp-route", route, route),
        ("gp-done", done, done),
        ("gp-final", final, final + 4),
    ]


def dp_log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    command = find(l, r"^detailed_placement")
    table = find(l, r"Iteration \| Violations")
    analysis = find(l, r"^Detailed Placement Analysis")
    improve = find(l, r"^improve_placement")
    checks = find(l, r"DPL-0313\]", find(l, r"DPL-0380\]"))
    summary = find(l, r"^Place Optimization Analysis")
    mirror = find(l, r"^optimize_mirroring")
    return [
        ("dp-command", command, command),
        ("dp-table", table - 1, table + 3),
        ("dp-analysis", analysis, analysis + 9),
        ("dp-improve", improve, improve),
        ("dp-checks", checks, checks + 4),
        ("dp-summary", summary, summary + 8),
        ("dp-mirror", mirror, mirror + 4),
    ]


def metrics_picks(l: list[str]) -> list[tuple[str, int, int]]:
    gpl = find(l, r"gpl__convergence__iteration")
    timing = find(l, r"timing__setup__tns")
    fmax = find(l, r"timing__fmax\"")
    power = find(l, r"power__total")
    count = find(l, r"design__instance__count\"")
    util = find(l, r"design__instance__utilization\"")
    warn = find(l, r"flow__warnings__count\"")
    return [
        ("mt-gpl", gpl, gpl),
        ("mt-area", find(l, r"gpl__area__original"), find(l, r"gpl__area__final__percent")),
        ("mt-wire", find(l, r"route__wirelength__estimated"), find(l, r"route__wirelength__estimated")),
        ("mt-timing", timing, timing + 3),
        ("mt-fmax", fmax, fmax),
        ("mt-power", power, power),
        ("mt-count", count, count + 1),
        ("mt-util", util, util),
        ("mt-warn", warn, warn + 1),
    ]


def placed_def_picks(l: list[str]) -> list[tuple[str, int, int]]:
    components = find(l, r"^COMPONENTS ")
    port = find(l, r"^\s+- input\d+ ")
    added = find(l, r"^\s+- place\d+ ")
    flop = find(l, r"^\s+- dpath\.a_reg\.out\\\[0\\\]")
    logic = find(l, r"^\s+- _119_/_128_ ")
    return sorted([
        ("pd-count", components, components),
        ("pd-logic", logic, logic),
        ("pd-flop", flop, flop),
        ("pd-port", port, port),
        ("pd-added", added, added),
    ], key=lambda p: p[1])


def main() -> None:
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    designs = []
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        for spec in manifest["specimens"]:
            designs.append({
                "id": spec["id"],
                "name": spec["name"],
                "designName": spec["designName"],
                **placement_snapshots(spec, out),
                "repair": repair_summary(spec),
                "legalization": legalization_summary(spec),
                "stages": stage_metrics(spec),
                "routedWirelengthUm": json.loads((WORK / spec["id"] / "logs" / "5_2_route.json").read_text())["detailedroute__route__wirelength"],
            })
    sizing = sizing_sweep()
    gcd = WORK / "gcd"
    files = {
        "gpLog": excerpt(gcd / "logs" / "3_3_place_gp.log", "logs/sky130hd/gcd/base/3_3_place_gp.log", gp_log_picks),
        "dpLog": excerpt(gcd / "logs" / "3_5_place_dp.log", "logs/sky130hd/gcd/base/3_5_place_dp.log", dp_log_picks),
        "metrics": excerpt(gcd / "logs" / "3_3_place_gp.json", "logs/sky130hd/gcd/base/3_3_place_gp.json", metrics_picks),
        "placedDef": excerpt(gcd / "results" / "3_place.def", "results/sky130hd/gcd/base/3_place.def", placed_def_picks),
    }

    for d in designs:
        # The log and the metrics file have to agree on where global placement ended.
        gp = next(s for s in d["stages"] if s["id"] == "3_3_place_gp")
        assert gp["instances"] == d["snapshots"][2]["instances"], (d["id"], gp["instances"], d["snapshots"][2]["instances"])
        assert abs(d["legalization"]["hpwlBeforeUm"] - d["snapshots"][2]["hpwlUm"]) < 0.1

    data = {"designs": designs, "sizing": sizing, "files": files}
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")

    print(f"wrote {OUT_PATH.relative_to(REPO_ROOT)} ({OUT_PATH.stat().st_size / 1024:.0f} kB)")
    for d in designs:
        print(f"  {d['id']:<10} {d['command']}")
        print(f"             density {d['targetDensity']}, start utilization {d['startUtilizationPct']}%, bins {d['bins']}, off grid after global {d['offGridAfterGlobal']}")
        for s in d["snapshots"]:
            print(f"             {s['id']:<10} iter {s['iteration']} overflow {s['overflow']} hpwl {s['hpwlUm']} instances {s['instances']} movable {s['movable']} added {s['added']} kinds { {k: s['kind'].count(k) for k in 'tpbfc'} }")
        print(f"             convergence rows {len(d['convergence'])}")
        print(f"             repair {d['repair']}")
        print(f"             legalization {d['legalization']}")
        for s in d["stages"]:
            print(f"             {s['label']:<20} ws {s['wsNs']:>8} tns {s['tnsNs']:>9} hold {s['holdWsNs']:>7} inst {s['instances']} area {s['areaUm2']} util {s['utilizationPct']}")
    print(f"  sizing: wire {sizing['wireFfPerUm']} fF/um on {sizing['wireLayer']}, max slew {sizing['maxSlewNs']} ns, nand2_1 area {sizing['baseAreaUm2']}")
    for c in sizing["cases"]:
        print(f"    N={c['fanout']:<3} {c['option']:<7} delay {c['delayNs']:.4f} slew {c['slewAtLoadsNs']:.4f} in {c['driverInputFf']} fF area +{c['addedAreaUm2']} slewV {c['slewViolation']} capV {c['capViolation']}  " + " > ".join(f"{s['cell']} {s['delayNs']:.3f}" for s in c["stages"]))
    for name, ex in files.items():
        print(f"  excerpt {name}: {ex['lineCount']} lines, {[seg['id'] for seg in ex['segments']]}")


if __name__ == "__main__":
    main()
