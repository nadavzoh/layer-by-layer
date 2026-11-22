#!/usr/bin/env python3
"""
Bake the data behind the Logic Synthesis topic into public/data/synthesis/design.json.

What it produces, and where each part comes from:
  stages    micro_pipe at five checkpoints of synthesis: the cell inventory and the
            design written back out as Verilog. The checkpoints come from re-running
            the flow's own synthesis recipe (flow/scripts/synth.tcl) on the flow's own
            starting point (1_1_yosys_canonicalize.rtlil), pausing between passes.
            The last checkpoint is asserted equal, cell type by cell type, to the
            flow's synth_stat.txt.
  adders    The four implementations of gcd's 16-bit subtractor that the flow's
            synthesis wrote into 1_2_yosys.v: cells and area from synth_stat.txt,
            cell mix from the netlist, and the slowest path of each from OpenSTA
            (no wires). Also which one synthesis instantiated, which one the
            finished layout uses, and the log lines of the swap.
  mapping   Six separate runs that map the ALU of the riscv32i core with three sets
            of allowed cells and the flow's two ABC scripts, timed with OpenSTA.
  designs   Cell counts of the three course designs after synthesis and in the
            finished layout.
  files     Verbatim, line-numbered excerpts for the annotated file viewer.

Inputs:
  eda/work/<design>/{results,logs,reports}   outputs of eda/scripts/run_orfs.sh
  eda/work/riscv32i/src/alu.v                copied out of the flow image (see bake_rtl.py)
  public/data/manifest.json                  from bake_all.py

Tool, run through Docker from the host:
  openroad/orfs:26Q4-529-gf5504444e (Yosys, ABC, OpenROAD with OpenSTA)

Run from the repository root:
  python3 eda/scripts/bake_synthesis.py
"""

from __future__ import annotations

import json
import re
import tempfile
from collections import Counter
from pathlib import Path

from bake_rtl import ORFS_IMAGE, ORFS_LIB, ORFS_YOSYS, PUBLIC_DATA, REPO_ROOT, WORK, docker, excerpt, find

OUT_PATH = PUBLIC_DATA / "synthesis" / "design.json"

FLOW = "/OpenROAD-flow-scripts/flow"
PLATFORM = f"{FLOW}/platforms/sky130hd"
OPENROAD = "/OpenROAD-flow-scripts/tools/install/OpenROAD/bin/openroad"
CELL_PREFIX = "sky130_fd_sc_hd__"

# The same two lines the flow writes for ABC (flow/scripts/synth_preamble.tcl):
# inputs are driven by a small buffer, outputs carry 5 fF.
ABC_CONSTR = "set_driving_cell sky130_fd_sc_hd__buf_1\nset_load 5\n"

BUFFER_FAMILIES = {"buf", "clkbuf", "bufbuf", "bufinv", "clkdlybuf4s15", "clkdlybuf4s18", "clkdlybuf4s25", "clkdlybuf4s50"}


def family(cell: str) -> str:
    """sky130_fd_sc_hd__a21oi_2 -> a21oi"""
    return re.sub(r"_\d+$", "", cell.removeprefix(CELL_PREFIX).removeprefix("sky130_ef_sc_hd__"))


def flow_dont_use(design: str = "micro_pipe") -> list[str]:
    """The cells the flow forbids the mapper to use, read from the flow's own ABC command line."""
    log = (WORK / design / "logs" / "1_2_yosys.log").read_text()
    line = next(l for l in log.splitlines() if l.startswith("abc -script"))
    return re.findall(r"-dont_use (\S+)", line)


def stat_cells(text: str) -> dict[str, int]:
    """Cell types and counts from the first module block of a Yosys stat report."""
    head = text.split("=== design hierarchy ===")[0]
    out: dict[str, int] = {}
    for m in re.finditer(r"^\s+(\d+)\s+(?:[\d.E+-]+\s+)?((?:\$|sky130_)\S+)\s*$", head, re.M):
        out[m.group(2)] = out.get(m.group(2), 0) + int(m.group(1))
    return out


def flow_stat_cells(text: str) -> dict[str, int]:
    """Cell types and local counts from the flow's 'stat -hierarchy' report of a flat design."""
    out: dict[str, int] = {}
    for m in re.finditer(r"^\s+\d+\s+\S+\s+(\d+)\s+\S+\s+(sky130_\S+)\s*$", text, re.M):
        out[m.group(2)] = int(m.group(1))
    return out


# --------------------------------------------------------------------------- #
# micro_pipe, paused at five points of the flow's synthesis recipe
# --------------------------------------------------------------------------- #

STAGES = [
    ("elaborated", "s0"),
    ("word", "s1"),
    ("gates", "s2"),
    ("adders", "s3"),
    ("mapped", "s5"),
]


def staged_synthesis() -> tuple[list[dict], dict, str]:
    dont = " ".join(f"-dont_use {c}" for c in flow_dont_use())
    extra = f"-extra-map {FLOW}/platforms/common/lcu_kogge_stone.v"
    checkpoint = lambda tag, stat_args="": [f"tee -o /out/{tag}.txt stat {stat_args}".rstrip(), f"write_verilog -noattr -nohex -nodec /out/{tag}.v"]
    elaborate = ["read_rtlil /flow/1_1_yosys_canonicalize.rtlil", "hierarchy -check -top micro_pipe", "proc", "flatten", "opt_clean", *checkpoint("s0")]
    # From here on, the passes and their order are those of flow/scripts/synth.tcl for a flat design.
    recipe = [
        "read_rtlil /flow/1_1_yosys_canonicalize.rtlil",
        "hierarchy -check -top micro_pipe",
        f"synth -flatten -run :fine {extra}",
        *checkpoint("s1"),
        f"synth -top micro_pipe -run fine: -noabc {extra}",
        "chformal -remove",
        "delete t:$print",
        "rename -wire",
        "opt -purge",
        *checkpoint("s2"),
        "extract_fa",
        f"techmap -map {PLATFORM}/cells_adders_hd.v",
        "techmap",
        "opt -fast -purge",
        f"techmap -map {PLATFORM}/cells_latch_hd.v",
        f"dfflibmap -liberty {ORFS_LIB} {dont}",
        "opt",
        "setundef -zero",
        *checkpoint("s3"),
        f"abc -script {FLOW}/scripts/abc_speed.script -liberty {ORFS_LIB} {dont} -constr /out/abc.constr",
        "splitnets",
        "opt_clean -purge",
        "hilomap -singleton -hicell sky130_fd_sc_hd__conb_1 HI -locell sky130_fd_sc_hd__conb_1 LO",
        "insbuf -buf sky130_fd_sc_hd__buf_4 A X",
        *checkpoint("s5", f"-liberty {ORFS_LIB}"),
    ]
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        (out / "elab.ys").write_text("\n".join(elaborate) + "\n")
        (out / "recipe.ys").write_text("\n".join(recipe) + "\n")
        (out / "abc.constr").write_text(ABC_CONSTR)
        version = docker(
            ORFS_IMAGE,
            [(WORK / "micro_pipe" / "results", "/flow", "ro"), (out, "/out", "rw")],
            f"{ORFS_YOSYS} -q -s /out/elab.ys >/dev/null && {ORFS_YOSYS} -q -s /out/recipe.ys >/dev/null && "
            f"chmod a+rw /out/* && {ORFS_YOSYS} -V",
        ).strip()
        stages = []
        for stage_id, tag in STAGES:
            cells = stat_cells((out / f"{tag}.txt").read_text())
            verilog = (out / f"{tag}.v").read_text()
            verilog = re.sub(r"^/\* Generated by Yosys.*?\*/\n\n?", "", verilog)
            stages.append({
                "id": stage_id,
                "cells": [{"type": t, "count": n} for t, n in sorted(cells.items(), key=lambda kv: (-kv[1], kv[0]))],
                "total": sum(cells.values()),
                "verilog": verilog.rstrip() + "\n",
            })
        mapped_stat = (out / "s5.txt").read_text()

    flow_stat = (WORK / "micro_pipe" / "reports" / "synth_stat.txt").read_text()
    flow_cells = flow_stat_cells(flow_stat)
    ours = {c["type"]: c["count"] for c in stages[-1]["cells"]}
    assert ours == flow_cells, f"staged run differs from the flow's synthesis: {ours} vs {flow_cells}"
    area = float(re.search(r"Chip area for module '\\micro_pipe': ([\d.]+)", flow_stat).group(1))
    assert abs(area - float(re.search(r"Chip area for module '\\micro_pipe': ([\d.]+)", mapped_stat).group(1))) < 1e-6
    seq = re.search(r"sequential elements: ([\d.]+) \(([\d.]+)%\)", flow_stat)
    check = {"cells": sum(flow_cells.values()), "areaUm2": round(area, 3), "sequentialAreaUm2": round(float(seq.group(1)), 3), "sequentialSharePct": float(seq.group(2))}
    return stages, check, version.split(" (")[0]


# --------------------------------------------------------------------------- #
# Timing a netlist without wires
# --------------------------------------------------------------------------- #


def sta_script(netlist: str, top: str, report: str, extra: list[str] | None = None) -> str:
    return "\n".join([
        f"read_lef {PLATFORM}/lef/sky130_fd_sc_hd.tlef",
        f"read_lef {PLATFORM}/lef/sky130_fd_sc_hd_merged.lef",
        f"read_liberty {ORFS_LIB}",
        f"read_verilog {netlist}",
        f"link_design {top}",
        "create_clock -name vclk -period 100",
        "set_input_delay 0 -clock vclk [all_inputs]",
        "set_output_delay 0 -clock vclk [all_outputs]",
        "set_driving_cell -lib_cell sky130_fd_sc_hd__buf_1 [all_inputs]",
        "set_load 0.005 [all_outputs]",
        *(extra or []),
        f"report_checks -path_delay max -group_path_count 1 -digits 4 -fields {{}} > {report}",
    ]) + "\n"


def parse_path(report: str) -> dict:
    cells = re.findall(r"\((sky130_fd_sc_hd__\w+)\)", report)
    arrival = float(re.search(r"([\d.]+)\s+data arrival time", report).group(1))
    return {
        "delayNs": round(arrival, 4),
        "depth": len(cells),
        "startpoint": re.search(r"Startpoint: (\S+)", report).group(1),
        "endpoint": re.search(r"Endpoint: (\S+)", report).group(1),
        "pathCells": [c.removeprefix(CELL_PREFIX) for c in cells],
    }


def mix(instances: list[str], limit: int = 8) -> list[dict]:
    counts = Counter(family(c) for c in instances)
    return [{"family": f, "count": n} for f, n in counts.most_common(limit)]


INSTANCE = re.compile(r"^\s*(sky130_\w+)\s+\S+\s+\(", re.M)


# --------------------------------------------------------------------------- #
# gcd: one subtraction, four circuits, all written by the flow's own synthesis
# --------------------------------------------------------------------------- #

ADDER_LABELS = {"BRENT_KUNG": "Brent-Kung", "SKLANSKY": "Sklansky", "HAN_CARLSON": "Han-Carlson", "KOGGE_STONE": "Kogge-Stone"}


def split_modules(netlist: str) -> dict[str, str]:
    """Module name (without the leading backslash) -> full module text."""
    out = {}
    for m in re.finditer(r"^module\s+(\S+?)\s*\(.*?^endmodule", netlist, re.M | re.S):
        out[m.group(1).lstrip("\\")] = m.group(0)
    return out


def adder_variants() -> dict:
    synth = (WORK / "gcd" / "results" / "1_2_yosys.v").read_text()
    final = (WORK / "gcd" / "results" / "6_final.v").read_text()
    stat = (WORK / "gcd" / "reports" / "synth_stat.txt").read_text()
    modules = split_modules(synth)

    # synth_stat.txt lists, per module, a 'cells' line and then its 'Chip area' line.
    stat_of: dict[str, tuple[int, float]] = {}
    cells_line = None
    for line in stat.splitlines():
        m = re.match(r"^\s+\d+\s+\S+\s+(\d+)\s+\S+\s+cells$", line)
        if m:
            cells_line = int(m.group(1))
        m = re.match(r"^\s+Chip area for module '\\(.+)': ([\d.]+)", line)
        if m and cells_line is not None:
            stat_of[m.group(1)] = (cells_line, float(m.group(2)))

    def picked(netlist: str) -> str:
        return re.search(r"^\s*\\ALU_16\S*_X_([A-Z_]+)\s+\S+\s+\(", netlist, re.M).group(1)

    variants = []
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        names = []
        for name, text in modules.items():
            if "_X_" not in name:
                continue
            key = name.split("_X_")[1]
            instances = INSTANCE.findall(text)
            cells, area = stat_of[name]
            assert cells == len(instances), f"{name}: {cells} cells in the report, {len(instances)} in the netlist"
            # Time each implementation on its own, under a plain name the timing engine can link.
            plain = f"adder_{key.lower()}"
            body = re.sub(r"^module\s+\S+\s*\(", f"module {plain} (", text, count=1, flags=re.M)
            (out / f"{plain}.v").write_text(body + "\n")
            # gcd ties BI and CI to constant 1: the unit is used as a subtractor.
            (out / f"{plain}.tcl").write_text(sta_script(f"/out/{plain}.v", plain, f"/out/{plain}.rpt", ["set_case_analysis 1 [get_ports BI]", "set_case_analysis 1 [get_ports CI]"]))
            names.append(plain)
            variants.append({"id": key.lower(), "label": ADDER_LABELS[key], "cells": cells, "areaUm2": round(area, 3), "mix": mix(instances)})
        docker(
            ORFS_IMAGE,
            [(out, "/out", "rw")],
            " && ".join(f"{OPENROAD} -no_init -exit /out/{n}.tcl >/out/{n}.log 2>&1" for n in names) + " && chmod a+rw /out/*",
        )
        for variant in variants:
            variant.update(parse_path((out / f"adder_{variant['id']}.rpt").read_text()))

    tie = re.search(r"\.BI\((\S+?)\),\s*\.CI\((\S+?)\)", synth)
    assert tie and tie.group(1) == tie.group(2) and re.search(rf"conb_1 \S+ \(\s*\.HI\({re.escape(tie.group(1))}\)", synth), "BI and CI are expected to be tied high"
    variants.sort(key=lambda v: v["areaUm2"])
    return {
        "design": "gcd",
        "operatorWidth": 16,
        "variants": variants,
        "synthesisPick": picked(synth).lower(),
        "finalPick": picked(final).lower(),
    }


# --------------------------------------------------------------------------- #
# The ALU of the core, mapped six ways
# --------------------------------------------------------------------------- #

CELL_SETS = [
    ("nand", "NAND2 and inverters only", ["inv", "buf", "nand2"]),
    ("simple", "Simple gates of up to four inputs", ["inv", "buf", "nand2", "nor2", "and2", "or2", "nand3", "nor3", "and3", "or3", "nand4", "nor4", "and4", "or4"]),
    ("full", "The whole library", None),
]
GOALS = [("speed", "abc_speed.script"), ("area", "abc_area.script")]


def mapping_runs() -> dict:
    dont_flow = flow_dont_use()
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        out.chmod(0o777)
        (out / "abc.constr").write_text(ABC_CONSTR)
        all_cells = docker(ORFS_IMAGE, [], f"grep -o 'cell (\"{CELL_PREFIX}[a-z0-9_]*\")' {ORFS_LIB}").split()
        all_cells = sorted({re.search(r'"(.+)"', c).group(1) for c in all_cells if '"' in c})
        names = []
        for set_id, _, families in CELL_SETS:
            dont = set(dont_flow)
            if families is not None:
                dont |= {c for c in all_cells if family(c) not in families}
            for goal, script in GOALS:
                name = f"alu_{set_id}_{goal}"
                (out / f"{name}.ys").write_text("\n".join([
                    "read_verilog /src/alu.v",
                    "synth -flatten -top alu",
                    "opt",
                    "setundef -zero",
                    f"abc -script {FLOW}/scripts/{script} -liberty {ORFS_LIB} {' '.join(f'-dont_use {c}' for c in sorted(dont))} -constr /out/abc.constr",
                    "splitnets",
                    "opt_clean -purge",
                    f"tee -o /out/{name}.txt stat -liberty {ORFS_LIB}",
                    f"write_verilog -noattr -nohex -nodec /out/{name}.v",
                ]) + "\n")
                (out / f"{name}.tcl").write_text(sta_script(f"/out/{name}.v", "alu", f"/out/{name}.rpt"))
                names.append(name)
        docker(
            ORFS_IMAGE,
            [(WORK / "riscv32i" / "src", "/src", "ro"), (out, "/out", "rw")],
            " && ".join(f"{ORFS_YOSYS} -q -s /out/{n}.ys >/dev/null && {OPENROAD} -no_init -exit /out/{n}.tcl >/out/{n}.log 2>&1" for n in names)
            + " && chmod a+rw /out/*",
        )
        runs = []
        for set_id, _, _ in CELL_SETS:
            for goal, _ in GOALS:
                name = f"alu_{set_id}_{goal}"
                stat = (out / f"{name}.txt").read_text()
                instances = INSTANCE.findall((out / f"{name}.v").read_text())
                cells = stat_cells(stat)
                assert sum(cells.values()) == len(instances)
                run = {
                    "id": f"{set_id}-{goal}",
                    "cellSet": set_id,
                    "goal": goal,
                    "cells": len(instances),
                    "areaUm2": round(float(re.search(r"Chip area for module '\\alu': ([\d.]+)", stat).group(1)), 1),
                    "families": len({family(c) for c in instances}),
                    "mix": mix(instances),
                }
                run.update(parse_path((out / f"{name}.rpt").read_text()))
                runs.append(run)
    return {
        "design": "alu",
        "source": "flow/designs/src/riscv32i/alu.v",
        "cellSets": [{"id": i, "label": label, "families": fams} for i, label, fams in CELL_SETS],
        "libraryCellCount": len(all_cells),
        "libraryFamilyCount": len({family(c) for c in all_cells}),
        "dontUse": dont_flow,
        "runs": runs,
    }


# --------------------------------------------------------------------------- #
# The three course designs: after synthesis, and in the finished layout
# --------------------------------------------------------------------------- #


def used_instances(netlist: str, top: str) -> list[str]:
    """Library cell instances in the top module and in every module it instantiates."""
    modules = split_modules(netlist)
    seen, todo, out = set(), [top], []
    while todo:
        name = todo.pop()
        if name in seen or name not in modules:
            continue
        seen.add(name)
        body = modules[name]
        out += INSTANCE.findall(body)
        for other in modules:
            if other != name and re.search(rf"^\s*\\?{re.escape(other)}\s+\S+\s+\(", body, re.M):
                todo.append(other)
    return out


def design_summaries() -> list[dict]:
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    out = []
    for spec in manifest["specimens"]:
        base = WORK / spec["id"]
        top = spec["designName"]
        synth = used_instances((base / "results" / "1_2_yosys.v").read_text(), top)
        final = used_instances((base / "results" / "6_final.v").read_text(), top)
        stat = (base / "reports" / "synth_stat.txt").read_text()
        area = re.findall(r"Chip area for (?:top )?module '\\" + re.escape(top) + r"': ([\d.]+)", stat)[-1]
        seq = re.findall(r"sequential elements: ([\d.]+) \(([\d.]+)%\)", stat)[-1]
        buffers = lambda cells: sum(1 for c in cells if family(c) in BUFFER_FAMILIES)
        flops = lambda cells: sum(1 for c in cells if re.match(r"(s?e?df|dl)", family(c)))
        assert flops(synth) == flops(final) == spec["metrics"]["sequentialCount"], spec["id"]
        out.append({
            "id": spec["id"],
            "name": spec["name"],
            "designName": top,
            "synthCells": len(synth),
            "synthAreaUm2": round(float(area), 1),
            "sequentialSharePct": float(seq[1]),
            "flops": flops(synth),
            "synthBuffers": buffers(synth),
            "finalCells": len(final),
            "finalBuffers": buffers(final),
            "synthFamilies": len({family(c) for c in synth}),
        })
    return out


# --------------------------------------------------------------------------- #
# Verbatim excerpts for the annotated file viewer
# --------------------------------------------------------------------------- #


def netlist_picks(l: list[str]) -> list[tuple[str, int, int]]:
    module = find(l, r"^module micro_pipe")
    port = find(l, r"^\s+input clk;") - 1
    anon = find(l, r"^\s+wire _07_;")
    escaped = find(l, r"^\s+wire \\a_r\[0\] ;") - 1
    cell = find(l, r"sky130_fd_sc_hd__a21o_1 _22_")
    adder = find(l, r"sky130_fd_sc_hd__fa_1 _29_") - 2
    flop = find(l, r"sky130_fd_sc_hd__dfrtp_1 \\a_r\[0\]") - 1
    end = find(l, r"^endmodule")
    return [
        ("nl-header", 0, module), ("nl-port", port, port + 2), ("nl-anon", anon, anon + 2), ("nl-escaped", escaped, escaped + 1),
        ("nl-cell", cell, cell + 5), ("nl-adder", adder, adder + 8), ("nl-flop", flop, flop + 6), ("nl-end", end, end),
    ]


def stat_picks(l: list[str]) -> list[tuple[str, int, int]]:
    title = find(l, r"Printing statistics")
    module = find(l, r"^=== micro_pipe ===")
    legend = find(l, r"Count including submodules")
    wires = find(l, r"\swires$")
    cells = find(l, r"\scells$")
    area = find(l, r"Chip area for module")
    return [
        ("st-title", title, module), ("st-legend", legend, wires - 1), ("st-wires", wires, cells - 1), ("st-cells", cells, cells),
        ("st-types", cells + 1, area - 2), ("st-area", area, area + 1),
    ]


def final_picks(l: list[str]) -> list[tuple[str, int, int]]:
    ports = find(l, r"^ output carry_out;") - 1
    nets = find(l, r"^ wire net1;")
    flop = find(l, r"sky130_fd_sc_hd__dfrtp_1 \\a_r\[0\]")
    clock = find(l, r"clkbuf_0_clk")
    load = find(l, r"clkload0")
    inbuf = find(l, r"sky130_fd_sc_hd__buf_1 input1 ")
    outbuf = find(l, r"sky130_fd_sc_hd__buf_1 output12 ")
    return [
        ("fn-header", 0, ports), ("fn-nets", nets, nets + 3), ("fn-flop", flop, flop + 3), ("fn-clock", clock, load),
        ("fn-input", inbuf, inbuf + 1), ("fn-output", outbuf, outbuf + 1),
    ]


def swap_log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    cmd = find(l, r"^replace_arith_modules -path_count")
    done = find(l, r"arithmetic instances have swapped")
    return [("sw-command", cmd, cmd), ("sw-analysis", cmd + 1, done - 1), ("sw-result", done, done)]


def all_excerpts() -> dict:
    mp = WORK / "micro_pipe"
    return {
        "netlist": excerpt(mp / "results" / "1_2_yosys.v", "results/sky130hd/micro_pipe/base/1_2_yosys.v", netlist_picks),
        "stat": excerpt(mp / "reports" / "synth_stat.txt", "reports/sky130hd/micro_pipe/base/synth_stat.txt", stat_picks),
        "final": excerpt(mp / "results" / "6_final.v", "results/sky130hd/micro_pipe/base/6_final.v", final_picks),
        "swapLog": excerpt(WORK / "gcd" / "logs" / "2_1_floorplan.log", "logs/sky130hd/gcd/base/2_1_floorplan.log", swap_log_picks),
    }


def main() -> None:
    stages, check, tool = staged_synthesis()
    data = {
        "tool": tool,
        "stages": stages,
        "flowCheck": check,
        "adders": adder_variants(),
        "mapping": mapping_runs(),
        "designs": design_summaries(),
        "files": all_excerpts(),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")

    print(f"wrote {OUT_PATH.relative_to(REPO_ROOT)} ({OUT_PATH.stat().st_size / 1024:.0f} kB), {tool}")
    for stage in stages:
        print(f"  stage {stage['id']:<11} {stage['total']:>3} cells, {len(stage['verilog'].splitlines()):>3} lines: " + ", ".join(f"{c['count']} {c['type']}" for c in stage["cells"]))
    print(f"  flow check: {check}")
    a = data["adders"]
    for v in a["variants"]:
        print(f"  adder {v['label']:<12} {v['cells']:>4} cells {v['areaUm2']:>9} um2 {v['delayNs']:.3f} ns depth {v['depth']:>2} ({v['startpoint']} -> {v['endpoint']})")
    print(f"  synthesis instantiated {a['synthesisPick']}, the finished layout uses {a['finalPick']}")
    m = data["mapping"]
    print(f"  library: {m['libraryCellCount']} cells in {m['libraryFamilyCount']} families, {len(m['dontUse'])} on the flow's dont_use list")
    for r in m["runs"]:
        print(f"  alu {r['id']:<13} {r['cells']:>5} cells {r['areaUm2']:>8} um2 {r['delayNs']:.3f} ns depth {r['depth']:>2} families {r['families']:>3}: " + ", ".join(f"{x['count']} {x['family']}" for x in r["mix"][:5]))
    for d in data["designs"]:
        print(f"  {d['id']:<10} synth {d['synthCells']:>5} cells ({d['synthBuffers']} buffers, {d['flops']} flops, {d['synthAreaUm2']} um2, {d['sequentialSharePct']}% sequential) -> final {d['finalCells']} cells ({d['finalBuffers']} buffers)")
    for name, ex in data["files"].items():
        print(f"  excerpt {name}: {ex['lineCount']} lines, {[seg['id'] for seg in ex['segments']]}")


if __name__ == "__main__":
    main()
