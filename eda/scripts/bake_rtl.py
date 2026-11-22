#!/usr/bin/env python3
"""
Bake the data behind the Specification & RTL topic into public/data/rtl/design.json.

What it produces, and where each part comes from:
  microPipe   Every value the logic between the two register stages of micro_pipe can
              take, from an exhaustive Icarus Verilog simulation of the unmodified RTL,
              plus the worst register-to-register path of the routed design (OpenSTA).
  core        A cycle-by-cycle trace of the unmodified riscv32i core running a short
              program (Euclid's greatest common divisor), again from Icarus Verilog,
              and a per-block cell count from a Yosys run that keeps module boundaries.
  files       Verbatim, line-numbered excerpts of the Verilog and SDC sources and of the
              flow's own log, for the annotated file viewer.
  constraints The clock, I/O budget, and resulting slack of the three course designs.

Inputs:
  eda/designs/micro_pipe/           authored for this course
  eda/work/riscv32i/src/*.v         the riscv32i RTL shipped with OpenROAD-flow-scripts
  eda/work/{gcd,riscv32i}/constraint.sdc
      copied out of the flow image with
        docker run --rm -v "$(pwd)/eda/work:/out" openroad/orfs:26Q4-529-gf5504444e bash -c \
          'cd /OpenROAD-flow-scripts/flow/designs && mkdir -p /out/riscv32i/src && \
           cp src/riscv32i/*.v /out/riscv32i/src/ && \
           cp sky130hd/riscv32i/constraint.sdc /out/riscv32i/ && \
           cp sky130hd/gcd/constraint.sdc /out/gcd/ && chmod -R a+rwX /out/riscv32i /out/gcd/constraint.sdc'
  eda/work/<design>/{results,logs}  outputs of eda/scripts/run_orfs.sh
  eda/work/gcd/rtl_source.v         the gcd RTL, as copied by run_orfs.sh
  public/data/                      manifest.json and <design>/timing.json from bake_all.py

Tools, both run through Docker from the host:
  layer-by-layer-iverilog           docker build -t layer-by-layer-iverilog -f eda/docker/Dockerfile.iverilog eda/docker
  openroad/orfs:26Q4-529-gf5504444e (Yosys)

Run from the repository root:
  python3 eda/scripts/bake_rtl.py
"""

from __future__ import annotations

import json
import re
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
EDA = REPO_ROOT / "eda"
WORK = EDA / "work"
PUBLIC_DATA = REPO_ROOT / "public" / "data"
OUT_PATH = PUBLIC_DATA / "rtl" / "design.json"

IVERILOG_IMAGE = "layer-by-layer-iverilog"
ORFS_IMAGE = "openroad/orfs:26Q4-529-gf5504444e"
ORFS_YOSYS = "/OpenROAD-flow-scripts/tools/install/yosys/bin/yosys"
ORFS_LIB = "/OpenROAD-flow-scripts/flow/platforms/sky130hd/lib/sky130_fd_sc_hd__tt_025C_1v80.lib"

MICRO_PIPE_V = EDA / "designs" / "micro_pipe" / "src" / "micro_pipe.v"
RISCV_SRC = WORK / "riscv32i" / "src"
# The flow builds module riscv. The wrapper with its memories (top, ROM, dmem) is not part of it.
CORE_EXCLUDE = {"top.v", "rom.v", "dmem.v"}


def docker(image: str, mounts: list[tuple[Path, str, str]], command: str) -> str:
    args = ["docker", "run", "--rm"]
    for host, guest, mode in mounts:
        args += ["-v", f"{host}:{guest}:{mode}"]
    args += [image, "bash", "-c", command]
    done = subprocess.run(args, capture_output=True, text=True)
    if done.returncode != 0:
        raise RuntimeError(f"{image} failed:\n{done.stdout}\n{done.stderr}")
    return done.stdout


# --------------------------------------------------------------------------- #
# micro_pipe: the logic between the registers, simulated exhaustively
# --------------------------------------------------------------------------- #


def micro_pipe_logic() -> tuple[list[list[int]], str]:
    with tempfile.TemporaryDirectory() as tmp:
        out = docker(
            IVERILOG_IMAGE,
            [(REPO_ROOT, "/repo", "ro"), (Path(tmp), "/sim", "rw")],
            "cd /sim && iverilog -g2005 -o mp.vvp /repo/eda/sim/tb_micro_pipe.v "
            "/repo/eda/designs/micro_pipe/src/micro_pipe.v && vvp mp.vvp && iverilog -V | head -1",
        )
    table: list[list[int] | None] = [None] * 512
    version = ""
    pending: tuple[int, int] | None = None
    for line in out.splitlines():
        parts = line.split()
        if not parts:
            continue
        if parts[0] == "RESET":
            assert all(v == "0" for v in parts[1:]), "registers must clear on reset"
        elif parts[0] == "LOGIC":
            op_r, a_r, b_r, sum_ext, mix_val, next_res, next_cry = (int(v) for v in parts[1:])
            table[(op_r << 8) | (a_r << 4) | b_r] = [sum_ext, mix_val, next_res, next_cry]
            pending = (next_res, next_cry)
        elif parts[0] == "STAGE2":
            result, carry, valid = (int(v) for v in parts[1:])
            assert pending == (result, carry) and valid == 1, "stage 2 must capture what the logic computed"
        elif line.startswith("Icarus Verilog version"):
            version = "Icarus Verilog " + parts[3]
    assert all(row is not None for row in table), "every register value must be covered"
    return table, version  # type: ignore[return-value]


def micro_pipe_timing() -> dict:
    timing = json.loads((PUBLIC_DATA / "micro_pipe" / "timing.json").read_text())
    report = timing["rawReportSetup"]
    start = re.search(r"Startpoint: (\S+?)\$", report).group(1)
    end = re.search(r"Endpoint: (\S+?)\$", report).group(1)
    launch = float(re.search(rf"([\d.]+) \^ {re.escape(start)}\S*/CLK", report).group(1))
    arrival = float(re.search(r"([\d.]+)\s+data arrival time", report).group(1))
    setup = -float(re.search(r"(-[\d.]+)\s+[\d.]+\s+library setup time", report).group(1))
    slack = float(re.search(r"(-?[\d.]+)\s+slack", report).group(1))
    # Cells the signal passes through after leaving the launching flip-flop
    path_cells = [m.group(1) for m in re.finditer(r"_\d+_/(?:X|Y|COUT|SUM) \(sky130_fd_sc_hd__(\w+)\)", report)]
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    metrics = next(s for s in manifest["specimens"] if s["id"] == "micro_pipe")["metrics"]
    return {
        "clockPeriodNs": timing["clockPeriodNs"],
        "startpoint": start,
        "endpoint": end,
        "launchClockNs": launch,
        "arrivalNs": arrival,
        "setupNs": setup,
        "slackNs": slack,
        "pathCells": path_cells,
        "flopCount": metrics["sequentialCount"],
        "logicCellCount": metrics["combinationalCount"],
    }


# --------------------------------------------------------------------------- #
# riscv32i: a short program, assembled here and run on the real RTL
# --------------------------------------------------------------------------- #


def enc_r(rd: int, rs1: int, rs2: int, funct3: int, funct7: int) -> int:
    return (funct7 << 25) | (rs2 << 20) | (rs1 << 15) | (funct3 << 12) | (rd << 7) | 0x33


def enc_i(opcode: int, rd: int, rs1: int, funct3: int, imm: int) -> int:
    return ((imm & 0xFFF) << 20) | (rs1 << 15) | (funct3 << 12) | (rd << 7) | opcode


def enc_s(rs1: int, rs2: int, funct3: int, imm: int) -> int:
    imm &= 0xFFF
    return ((imm >> 5) << 25) | (rs2 << 20) | (rs1 << 15) | (funct3 << 12) | ((imm & 0x1F) << 7) | 0x23


def enc_b(rs1: int, rs2: int, funct3: int, offset: int) -> int:
    o = offset & 0x1FFF
    return (
        (((o >> 12) & 1) << 31) | (((o >> 5) & 0x3F) << 25) | (rs2 << 20) | (rs1 << 15)
        | (funct3 << 12) | (((o >> 1) & 0xF) << 8) | (((o >> 11) & 1) << 7) | 0x63
    )


def enc_j(rd: int, offset: int) -> int:
    o = offset & 0x1FFFFF
    return (
        (((o >> 20) & 1) << 31) | (((o >> 1) & 0x3FF) << 21) | (((o >> 11) & 1) << 20)
        | (((o >> 12) & 0xFF) << 12) | (rd << 7) | 0x6F
    )


A_VALUE, B_VALUE = 12, 18
LOOP, LESS, DONE, HALT = 0x08, 0x18, 0x20, 0x28

# (address, mnemonic, assembly text, machine word, what the line is for)
PROGRAM: list[tuple[int, str, str, int, str]] = [
    (0x00, "addi", f"addi x1, x0, {A_VALUE}", enc_i(0x13, 1, 0, 0, A_VALUE), f"a = {A_VALUE}"),
    (0x04, "addi", f"addi x2, x0, {B_VALUE}", enc_i(0x13, 2, 0, 0, B_VALUE), f"b = {B_VALUE}"),
    (0x08, "beq", "beq  x1, x2, done", enc_b(1, 2, 0, DONE - 0x08), "if a == b, finished"),
    (0x0C, "blt", "blt  x1, x2, less", enc_b(1, 2, 4, LESS - 0x0C), "if a < b, go subtract the other way"),
    (0x10, "sub", "sub  x1, x1, x2", enc_r(1, 1, 2, 0, 0x20), "a = a - b"),
    (0x14, "jal", "jal  x0, loop", enc_j(0, LOOP - 0x14), "back to the comparison"),
    (0x18, "sub", "sub  x2, x2, x1", enc_r(2, 2, 1, 0, 0x20), "b = b - a"),
    (0x1C, "jal", "jal  x0, loop", enc_j(0, LOOP - 0x1C), "back to the comparison"),
    (0x20, "sw", "sw   x1, 0(x0)", enc_s(0, 1, 2, 0), "store the answer in memory"),
    (0x24, "lw", "lw   x3, 0(x0)", enc_i(0x03, 3, 0, 2, 0), "read it back into x3"),
    (0x28, "jal", "jal  x0, halt", enc_j(0, 0), "jump to itself: stop here"),
]
LABELS = {LOOP: "loop", LESS: "less", DONE: "done", HALT: "halt"}

TRACE_HEX = ["pc", "instr", "srca", "rs2val", "signimm", "pcextimm", "srcb", "aluout", "readdata", "wdata", "pcsum", "pcimmsum", "pcnext"]
TRACE_BITS = ["regwrite", "alusrc", "memwrite", "memread", "memtoreg", "branch", "pcsrc", "storepc", "alu2src", "eq", "lt", "gt", "suspend"]
TRACE_DEC = ["rs1", "rs2", "rd"]


def known(text: str, base: int) -> int | None:
    """A simulator value, or None when any bit of it is unknown (x)."""
    return None if re.search(r"[xXzZ]", text) else int(text, base)


def core_trace() -> list[dict]:
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "program.hex").write_text("".join(f"{word:08x}\n" for _, _, _, word, _ in PROGRAM))
        sources = " ".join(f"/repo/eda/work/riscv32i/src/{p.name}" for p in sorted(RISCV_SRC.glob("*.v")) if p.name not in CORE_EXCLUDE)
        out = docker(
            IVERILOG_IMAGE,
            [(REPO_ROOT, "/repo", "ro"), (Path(tmp), "/sim", "rw")],
            f"cd /sim && iverilog -g2005 -DCYCLES=40 -o rv.vvp /repo/eda/sim/tb_riscv.v {sources} && vvp rv.vvp",
        )
    trace: list[dict] = []
    for line in out.splitlines():
        if line.startswith("CYCLE "):
            fields = dict(item.split("=") for item in line.split()[2:])
            row: dict = {"cycle": int(line.split()[1])}
            for key in TRACE_HEX:
                row[key] = known(fields[key], 16)
            for key in TRACE_BITS:
                row[key] = known(fields[key], 2)
            for key in TRACE_DEC:
                row[key] = int(fields[key])
            row["alucontrol"] = fields["alucontrol"]
            row["imm"] = fields["imm"]
            trace.append(row)
        elif line.startswith("STATE "):
            fields = dict(item.split("=") for item in line.split()[2:])
            trace[-1]["after"] = {key: known(value, 16) for key, value in fields.items()}
    # Keep everything up to and including the first cycle of the closing jump-to-itself
    last = next(i for i, row in enumerate(trace) if row["pcnext"] == row["pc"])
    trace = trace[: last + 1]
    by_addr = {addr: (mnemonic, text) for addr, mnemonic, text, _, _ in PROGRAM}
    words = {addr: word for addr, _, _, word, _ in PROGRAM}
    for row in trace:
        assert row["instr"] == words[row["pc"]], "the core must fetch the words of the program"
        row["mnemonic"], row["asm"] = by_addr[row["pc"]]
    final = trace[-1]["after"]
    import math

    expected = math.gcd(A_VALUE, B_VALUE)
    assert final["x1"] == final["x3"] == final["mem0"] == expected, f"program must compute gcd = {expected}"
    return trace


BLOCKS: list[tuple[str, str, list[str]]] = [
    ("regfile", "Register file", ["dp.rf"]),
    ("alu", "ALU", ["dp.alu"]),
    ("shifter", "Shifter", ["dp.shift"]),
    ("compare", "Branch comparator", ["dp.compare"]),
    ("pc", "Program counter and next-address logic", ["dp.pcreg", "dp.pcadder", "dp.pcimm", "dp.pcmux", "dp.pcmux2", "dp.ISRmux", "dp.pcsrcmux", "dp.pcextmux"]),
    ("imm", "Immediate generator", ["dp.se"]),
    ("control", "Controller", ["c"]),
    ("muxes", "Other datapath selectors", ["dp.memsrcmux", "dp.srccmux", "dp.resmux", "dp.storepcmux", "dp.halfbytemux1", "dp.halfbytemux2", "dp.rs1mux", "dp"]),
    ("epc", "Saved-address register", ["dp.epc"]),
]


def core_blocks() -> dict:
    """Map the core to SKY130 cells with module boundaries kept, then count cells per block."""
    files = " ".join(p.name for p in sorted(RISCV_SRC.glob("*.v")) if p.name not in CORE_EXCLUDE)
    script = "\n".join([
        f"read_verilog {files}",
        "hierarchy -check -top riscv",
        "synth -top riscv",
        "dfflibmap -liberty /lib.lib",
        "abc -liberty /lib.lib",
        "opt_clean -purge",
        "flatten",
        "tee -o /out/stat.txt stat -liberty /lib.lib",
        "write_json /out/flat.json",
    ])
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "blocks.ys").write_text(script + "\n")
        version = docker(
            ORFS_IMAGE,
            [(RISCV_SRC, "/src", "ro"), (Path(tmp), "/out", "rw")],
            f"cp {ORFS_LIB} /lib.lib && cd /src && {ORFS_YOSYS} -q -s /out/blocks.ys >/dev/null && "
            f"chmod a+rw /out/* && {ORFS_YOSYS} -V",
        ).strip()
        stat = (Path(tmp) / "stat.txt").read_text()
        cells = json.loads((Path(tmp) / "flat.json").read_text())["modules"]["riscv"]["cells"]

    area_of: dict[str, float] = {}
    for m in re.finditer(r"^\s+(\d+)\s+([\d.E+]+)\s+(sky130_fd_sc_hd__\w+)\s*$", stat, re.M):
        area_of[m.group(3)] = float(m.group(2)) / int(m.group(1))

    def block_path(name: str) -> str:
        parts = name.replace("$flatten", "").replace("\\", "").split(".")
        path = []
        for part in parts:
            if part.startswith("$") or not part:
                break
            path.append(part)
        return ".".join(path[:2]) if path and path[0] == "dp" else (path[0] if path else "")

    totals = {block_id: {"cells": 0, "flops": 0, "areaUm2": 0.0} for block_id, _, _ in BLOCKS}
    prefix_to_block = {prefix: block_id for block_id, _, prefixes in BLOCKS for prefix in prefixes}
    unplaced = Counter()
    for name, cell in cells.items():
        ctype = cell["type"]
        if not ctype.startswith("sky130_fd_sc_hd__"):
            continue
        # A cell named after a block instance itself (not something inside it) is logic the
        # tool left at that level; "dp" and the bare top level fall into the selectors group.
        path = block_path(name)
        if "." not in name.replace("$flatten", "").replace("\\", "").rstrip(".") or path not in prefix_to_block:
            path = path if path in prefix_to_block else "dp"
            unplaced[path] += 0
        block = totals[prefix_to_block[path]]
        block["cells"] += 1
        block["areaUm2"] += area_of[ctype]
        if re.search(r"__(e?df|dl|sdf|sedf)", ctype):
            block["flops"] += 1

    blocks = [
        {"id": block_id, "label": label, "cells": totals[block_id]["cells"], "flops": totals[block_id]["flops"],
         "areaUm2": round(totals[block_id]["areaUm2"], 1)}
        for block_id, label, _ in BLOCKS
    ]
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    flow = next(s for s in manifest["specimens"] if s["id"] == "riscv32i")["metrics"]
    return {
        "tool": version.split(" (")[0],
        "blocks": blocks,
        "totalCells": sum(b["cells"] for b in blocks),
        "totalFlops": sum(b["flops"] for b in blocks),
        "totalAreaUm2": round(sum(b["areaUm2"] for b in blocks), 1),
        "flowCellCount": flow["cellCount"],
        "flowFlopCount": flow["sequentialCount"],
    }


# --------------------------------------------------------------------------- #
# Verbatim excerpts for the annotated file viewer
# --------------------------------------------------------------------------- #


def find(lines: list[str], pattern: str, start: int = 0) -> int:
    rx = re.compile(pattern)
    for i in range(start, len(lines)):
        if rx.search(lines[i]):
            return i
    raise ValueError(f"Pattern not found: {pattern}")


def segments(lines: list[str], picks: list[tuple[str, int, int]]) -> list[dict]:
    """Turn picked [start, end] line ranges (0-based, inclusive) into segments, marking every gap."""
    out: list[dict] = []
    cursor = 0
    for seg_id, a, b in picks:
        gap = [line for line in lines[cursor:a]]
        if any(line.strip() for line in gap):
            out.append({"id": "omitted", "omittedLines": a - cursor})
        elif gap and out:
            # Blank lines between two shown parts are part of the file: keep them with the part above.
            out[-1]["text"] += "\n" * len(gap)
        elif gap:
            a = cursor
        out.append({"id": seg_id, "startLine": a + 1, "text": "\n".join(line.expandtabs(8).rstrip() for line in lines[a : b + 1])})
        cursor = b + 1
    rest = lines[cursor:]
    if any(line.strip() for line in rest):
        out.append({"id": "omitted", "omittedLines": len(rest)})
    return out


def excerpt(path: Path, shown_as: str, picks_for) -> dict:
    text = path.read_text()
    lines = text.splitlines()
    return {"name": path.name, "path": shown_as, "lineCount": len(lines), "segments": segments(lines, picks_for(lines))}


def micro_pipe_picks(l: list[str]) -> list[tuple[str, int, int]]:
    ports = find(l, r"^module micro_pipe")
    regs = find(l, r"reg\s+valid_r;")
    stage1 = find(l, r"Stage 1: input capture")
    logic = find(l, r"Combinational stage")
    stage2 = find(l, r"Stage 2: output registers")
    end = find(l, r"^endmodule")
    return [
        ("mp-comment", 0, ports - 2),
        ("mp-ports", ports, regs - 2),
        ("mp-regs", regs, stage1 - 2),
        ("mp-stage1", stage1, logic - 2),
        ("mp-logic", logic, stage2 - 2),
        ("mp-stage2", stage2, end - 2),
        ("mp-end", end, end),
    ]


def flopenr_picks(l: list[str]) -> list[tuple[str, int, int]]:
    head = find(l, r"^module flopenr")
    always = find(l, r"always @")
    end = find(l, r"^endmodule")
    return [("ff-timescale", 0, 0), ("ff-header", head, always - 2), ("ff-always", always, end - 2), ("ff-end", end, end)]


def regfile_picks(l: list[str]) -> list[tuple[str, int, int]]:
    array = find(l, r"reg \[31:0\]\s+rf\[31:0\]")
    comment = find(l, r"three ported")
    write = find(l, r"always @\(posedge clk\)")
    read = find(l, r"assign rd1")
    end = find(l, r"^endmodule")
    return [
        ("rf-ports", 0, array - 2), ("rf-array", array, array), ("rf-comment", comment, write - 2),
        ("rf-write", write, write + 1), ("rf-read", read, read + 1), ("rf-end", end, end),
    ]


def alu_picks(l: list[str]) -> list[tuple[str, int, int]]:
    wires = find(l, r"wire \[32:0\]")
    assigns = find(l, r"assign a2")
    case = find(l, r"always@\(\*\)")
    zero = find(l, r"assign zero")
    end = find(l, r"^endmodule")
    return [
        ("alu-ports", 0, wires - 2), ("alu-wires", wires, assigns - 2), ("alu-assign", assigns, case - 2),
        ("alu-case", case, zero - 2), ("alu-reduce", zero, zero), ("alu-end", end, end),
    ]


def datapath_picks(l: list[str]) -> list[tuple[str, int, int]]:
    epc = find(l, r"// SEPC")
    branch = find(l, r"// Branch Mux")
    pcreg = find(l, r"// next PC logic")
    adder_end = find(l, r"adder pcadder")
    regfile = find(l, r"// register file logic")
    return [
        ("dp-ports", 0, 3),
        ("dp-instance", epc, branch - 1),
        ("dp-mux", branch, pcreg - 1),
        ("dp-pc", pcreg, adder_end),
        ("dp-regfile", regfile, regfile + 4),
    ]


def sdc_written_picks(l: list[str]) -> list[tuple[str, int, int]]:
    vars_ = find(l, r"^set clk_name")
    port = find(l, r"^set clk_port ")
    clock = find(l, r"^create_clock -name \$clk_name")
    vclk = find(l, r"^set clk_io_name")
    latency = find(l, r"^set_clock_latency")
    inputs = find(l, r"^set non_clock_inputs")
    io = find(l, r"^set_input_delay")
    return [
        ("sdc-design", 0, 0), ("sdc-vars", vars_, vars_ + 3), ("sdc-port", port, port), ("sdc-clock", clock, clock),
        ("sdc-vclk", vclk, vclk + 1), ("sdc-latency", latency, latency + 1), ("sdc-inputs", inputs, inputs), ("sdc-io", io, io + 1),
    ]


def sdc_flow_picks(l: list[str]) -> list[tuple[str, int, int]]:
    clock = find(l, r"^create_clock -name core_clock")
    first_in = find(l, r"^set_input_delay")
    first_out = find(l, r"^set_output_delay")
    env = find(l, r"^# Environment") - 1
    return [
        ("out-header", 0, clock - 1), ("out-clock", clock, clock), ("out-propagated", clock + 1, clock + 1),
        ("out-vclk", clock + 2, clock + 3), ("out-input", first_in, first_in + 1), ("out-output", first_out, first_out + 1),
        ("out-empty", env, len(l) - 1),
    ]


def sdc_slip_picks(l: list[str]) -> list[tuple[str, int, int]]:
    loop = find(l, r"^set non_clock_inputs \[list\]")
    io = find(l, r"^set_input_delay")
    return [("slip-head", 0, loop - 2), ("slip-loop", loop, io - 2), ("slip-io", io, io + 1)]


def log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    read = find(l, r"^read_sdc")
    check = find(l, r"^Floorplan check_setup") - 1
    warn = find(l, r"missing set_input_delay")
    return [("log-read", read, read), ("log-check", check, check + 2), ("log-warn", warn, warn + 1)]


def gcd_control_picks(l: list[str]) -> list[tuple[str, int, int]]:
    note = find(l, r"Originally Generated from PyMTL")
    decl = find(l, r"^\s*reg\s+\[\s*0:0\] do_sub;")
    block = find(l, r"^\s*// logic for state_outputs\(\)")
    idle = find(l, r"current_state__1 == STATE_IDLE", block)
    calc = find(l, r"current_state__1 == STATE_CALC", block)
    done = find(l, r"current_state__1 == STATE_DONE", block)
    return [
        ("gen-header", 0, note + 1), ("gen-decl", decl, decl + 1), ("gen-always", block, idle - 1),
        ("gen-idle", idle, calc - 2), ("gen-calc", calc - 1, done - 2),
    ]


def synth_log_picks(l: list[str]) -> list[tuple[str, int, int]]:
    dlatch = find(l, r"Executing PROC_DLATCH pass")
    warn = find(l, r"^Warning: Latch inferred for signal .*do_sub")
    return [("syn-pass", dlatch, dlatch), ("syn-warn", warn, warn + 1)]


def all_excerpts() -> dict:
    flow_src = "flow/designs/src/riscv32i"
    return {
        "microPipe": excerpt(MICRO_PIPE_V, "eda/designs/micro_pipe/src/micro_pipe.v", micro_pipe_picks),
        "flopenr": excerpt(RISCV_SRC / "flopenr.v", f"{flow_src}/flopenr.v", flopenr_picks),
        "regfile": excerpt(RISCV_SRC / "regfile.v", f"{flow_src}/regfile.v", regfile_picks),
        "alu": excerpt(RISCV_SRC / "alu.v", f"{flow_src}/alu.v", alu_picks),
        "datapath": excerpt(RISCV_SRC / "datapath.v", f"{flow_src}/datapath.v", datapath_picks),
        "sdcWritten": excerpt(WORK / "gcd" / "constraint.sdc", "flow/designs/sky130hd/gcd/constraint.sdc", sdc_written_picks),
        "sdcFlow": excerpt(WORK / "gcd" / "results" / "6_final.sdc", "results/sky130hd/gcd/base/6_final.sdc", sdc_flow_picks),
        "sdcSlip": excerpt(WORK / "riscv32i" / "constraint.sdc", "flow/designs/sky130hd/riscv32i/constraint.sdc", sdc_slip_picks),
        "gcdControl": excerpt(WORK / "gcd" / "rtl_source.v", "flow/designs/src/gcd/gcd.v", gcd_control_picks),
        "synthLog": excerpt(WORK / "gcd" / "logs" / "1_2_yosys.log", "logs/sky130hd/gcd/base/1_2_yosys.log", synth_log_picks),
        "flowLog": excerpt(WORK / "riscv32i" / "logs" / "2_1_floorplan.log", "logs/sky130hd/riscv32i/base/2_1_floorplan.log", log_picks),
    }


# --------------------------------------------------------------------------- #
# The constraints of the three course designs, and what came of them
# --------------------------------------------------------------------------- #


def constraint_summary() -> list[dict]:
    manifest = json.loads((PUBLIC_DATA / "manifest.json").read_text())
    out = []
    for spec in manifest["specimens"]:
        sdc = (WORK / spec["id"] / "results" / "6_final.sdc").read_text()
        netlist = (WORK / spec["id"] / "results" / "6_final.v").read_text()
        period = float(re.search(r"create_clock -name \S+ -period ([\d.]+) \[get_ports", sdc).group(1))
        in_delays = re.findall(r"^set_input_delay ([\d.]+)", sdc, re.M)
        out_delays = re.findall(r"^set_output_delay ([\d.]+)", sdc, re.M)
        latency = re.search(r"^set_clock_latency ([\d.]+)", sdc, re.M)
        header = netlist[netlist.index("module ") : netlist.index(");", netlist.index("module "))]
        ports = [p.strip() for p in header[header.index("(") + 1 :].split(",")]

        def bits(direction: str) -> int:
            total = 0
            for port in ports:
                m = re.search(rf"^\s*{direction}\s+(?:\[(\d+):(\d+)\]\s*)?{re.escape(port)}\s*;", netlist, re.M)
                if m:
                    total += abs(int(m.group(1)) - int(m.group(2))) + 1 if m.group(1) else 1
            return total

        metrics = spec["metrics"]
        out.append({
            "id": spec["id"],
            "name": spec["name"],
            "designName": spec["designName"],
            "clockPeriodNs": period,
            "inputDelayNs": float(in_delays[0]) if in_delays else None,
            "outputDelayNs": float(out_delays[0]) if out_delays else None,
            "virtualClockLatencyNs": float(latency.group(1)) if latency else None,
            "inputDelayCount": len(in_delays),
            "outputDelayCount": len(out_delays),
            "inputBits": bits("input") - 1,  # every design has exactly one clock input, which takes no input delay
            "outputBits": bits("output"),
            "wnsSetupNs": metrics["wnsSetupNs"],
            "wnsHoldNs": metrics["wnsHoldNs"],
        })
    return out


def main() -> None:
    logic, simulator = micro_pipe_logic()
    trace = core_trace()
    data = {
        "simulator": simulator,
        "microPipe": {"logic": logic, "timing": micro_pipe_timing()},
        "core": {
            "program": [
                {"addr": addr, "mnemonic": mnemonic, "asm": text, "word": word, "note": note, "label": LABELS.get(addr)}
                for addr, mnemonic, text, word, note in PROGRAM
            ],
            "inputs": {"a": A_VALUE, "b": B_VALUE},
            "trace": trace,
            "synthesis": core_blocks(),
        },
        "files": all_excerpts(),
        "constraints": constraint_summary(),
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(data, separators=(",", ":")) + "\n")

    print(f"wrote {OUT_PATH.relative_to(REPO_ROOT)} ({OUT_PATH.stat().st_size / 1024:.0f} kB), {simulator}")
    t = data["microPipe"]["timing"]
    print(f"  micro_pipe: {t['startpoint']} -> {t['endpoint']} through {t['pathCells']}, slack {t['slackNs']} ns at {t['clockPeriodNs']} ns")
    print(f"  core trace: {len(trace)} cycles, final x1={trace[-1]['after']['x1']} x3={trace[-1]['after']['x3']} mem0={trace[-1]['after']['mem0']}")
    s = data["core"]["synthesis"]
    print(f"  {s['tool']}: {s['totalCells']} cells, {s['totalFlops']} flip-flops, {s['totalAreaUm2']} um2 (flow: {s['flowCellCount']} cells, {s['flowFlopCount']} flip-flops)")
    for block in s["blocks"]:
        print(f"    {block['label']:<40} {block['cells']:>5} cells {block['flops']:>5} flops {block['areaUm2']:>9} um2")
    for name, ex in data["files"].items():
        print(f"  excerpt {name}: {ex['lineCount']} lines, {[seg['id'] for seg in ex['segments']]}")
    for c in data["constraints"]:
        print(f"  constraints {c['id']}: period {c['clockPeriodNs']} ns, {c['inputDelayCount']}/{c['inputBits']} inputs, {c['outputDelayCount']}/{c['outputBits']} outputs, wns {c['wnsSetupNs']}")


if __name__ == "__main__":
    main()
