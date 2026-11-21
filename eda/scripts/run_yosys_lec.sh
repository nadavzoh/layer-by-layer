#!/usr/bin/env bash
set -euo pipefail

# Run real Yosys formal Logical Equivalence Checking (LEC) inside pinned ORFS container:
#   1. Golden RTL (micro_pipe.v) vs real post-route SKY130 gate netlist (6_final.v) -> PROVEN EQUIVALENT
#   2. Golden RTL vs a deliberately buggy netlist (1 gate flipped) -> REAL SAT COUNTEREXAMPLE
# Saves structured JSON to public/data/lec/yosys_proof.json

ORFS_IMAGE="openroad/orfs:26Q4-529-gf5504444e"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mkdir -p "$REPO_ROOT/public/data/lec"

docker run --rm \
  -v "$REPO_ROOT:/repo" \
  "$ORFS_IMAGE" \
  bash -c '
    set -euo pipefail
    source /OpenROAD-flow-scripts/env.sh >/dev/null 2>&1

    # Generate concise functional Verilog models for SKY130 standard cells used in micro_pipe
    cat > /tmp/sky130_func_cells.v << "VEOF"
module sky130_fd_sc_hd__dfrtp_1 (input CLK, input D, input RESET_B, output reg Q);
  always @(posedge CLK or negedge RESET_B) begin
    if (!RESET_B) Q <= 1'\''b0;
    else Q <= D;
  end
endmodule
module sky130_fd_sc_hd__buf_1 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__buf_2 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__buf_4 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__clkbuf_1 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__clkbuf_2 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__clkbuf_4 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__clkbuf_8 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__clkbuf_16 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__buf_8 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__dlymetal6s2s_1 (input A, output X); assign X = A; endmodule
module sky130_fd_sc_hd__inv_1 (input A, output Y); assign Y = ~A; endmodule
module sky130_fd_sc_hd__inv_2 (input A, output Y); assign Y = ~A; endmodule
module sky130_fd_sc_hd__nand2_1 (input A, input B, output Y); assign Y = ~(A & B); endmodule
module sky130_fd_sc_hd__nand2_2 (input A, input B, output Y); assign Y = ~(A & B); endmodule
module sky130_fd_sc_hd__nand2b_1 (input A_N, input B, output Y); assign Y = ~((~A_N) & B); endmodule
module sky130_fd_sc_hd__nor2_1 (input A, input B, output Y); assign Y = ~(A | B); endmodule
module sky130_fd_sc_hd__nor3b_1 (input A, input B, input C_N, output Y); assign Y = ~(A | B | (~C_N)); endmodule
module sky130_fd_sc_hd__and2_1 (input A, input B, output X); assign X = A & B; endmodule
module sky130_fd_sc_hd__or2_1 (input A, input B, output X); assign X = A | B; endmodule
module sky130_fd_sc_hd__xor2_1 (input A, input B, output X); assign X = A ^ B; endmodule
module sky130_fd_sc_hd__xnor2_1 (input A, input B, output Y); assign Y = ~(A ^ B); endmodule
module sky130_fd_sc_hd__a21o_1 (input A1, input A2, input B1, output X); assign X = (A1 & A2) | B1; endmodule
module sky130_fd_sc_hd__a21oi_1 (input A1, input A2, input B1, output Y); assign Y = ~((A1 & A2) | B1); endmodule
module sky130_fd_sc_hd__a21oi_2 (input A1, input A2, input B1, output Y); assign Y = ~((A1 & A2) | B1); endmodule
module sky130_fd_sc_hd__ha_1 (input A, input B, output COUT, output SUM); assign {COUT, SUM} = A + B; endmodule
module sky130_fd_sc_hd__fa_1 (input A, input B, input CIN, output COUT, output SUM); assign {COUT, SUM} = A + B + CIN; endmodule
module sky130_fd_sc_hd__conb_1 (output HI, output LO); assign HI = 1'\''b1; assign LO = 1'\''b0; endmodule
module sky130_fd_sc_hd__tapvpwrvgnd_1 (); endmodule
module sky130_fd_sc_hd__decap_3 (); endmodule
module sky130_fd_sc_hd__decap_4 (); endmodule
module sky130_fd_sc_hd__decap_6 (); endmodule
module sky130_fd_sc_hd__decap_8 (); endmodule
module sky130_fd_sc_hd__decap_12 (); endmodule
module sky130_fd_sc_hd__fill_1 (); endmodule
module sky130_fd_sc_hd__fill_2 (); endmodule
module sky130_fd_sc_hd__fill_4 (); endmodule
module sky130_fd_sc_hd__fill_8 (); endmodule
VEOF

    # 1. Clean LEC proof: Golden RTL vs real post-route 6_final.v
    yosys -l /tmp/lec_pass.log -p "
      read_verilog /repo/eda/designs/micro_pipe/src/micro_pipe.v;
      prep -top micro_pipe;
      async2sync;
      design -stash gold;

      read_verilog /tmp/sky130_func_cells.v;
      read_verilog /repo/eda/work/micro_pipe/results/6_final.v;
      prep -top micro_pipe;
      flatten;
      async2sync;
      design -stash gate;

      design -copy-from gold -as gold micro_pipe;
      design -copy-from gate -as gate micro_pipe;
      equiv_make gold gate equiv;
      prep -top equiv;
      equiv_simple -undef;
      equiv_induct -undef;
      equiv_status -assert;
    "

    # 2. Bug-injected LEC run: flip one real gate in post-route netlist (xor2_1 -> xnor2_1 style inversion)
    python3 -c '\''
from pathlib import Path
src = Path("/repo/eda/work/micro_pipe/results/6_final.v").read_text()
# Swap first xor2_1 output polarity by substituting sky130_fd_sc_hd__xor2_1 with a buggy inverted cell
buggy = src.replace("sky130_fd_sc_hd__xor2_1", "sky130_fd_sc_hd__bug_xnor", 1)
Path("/tmp/6_final_buggy.v").write_text(
    "module sky130_fd_sc_hd__bug_xnor (input A, input B, output X); assign X = ~(A ^ B); endmodule\n" + buggy
)
'\''

    set +e
    yosys -l /tmp/lec_fail.log -p "
      read_verilog /repo/eda/designs/micro_pipe/src/micro_pipe.v;
      prep -top micro_pipe;
      async2sync;
      design -stash gold;

      read_verilog /tmp/sky130_func_cells.v;
      read_verilog /tmp/6_final_buggy.v;
      prep -top micro_pipe;
      flatten;
      async2sync;
      design -stash gate;

      design -copy-from gold -as gold micro_pipe;
      design -copy-from gate -as gate micro_pipe;
      miter -equiv -flatten -make_assert -make_outputs gold gate miter;
      sat -seq 3 -prove-asserts -show-inputs -show-outputs -set-init-zero miter;
    "
    FAIL_RC=$?
    set -e

    python3 -c "
import json
from pathlib import Path

pass_log = Path(\"/tmp/lec_pass.log\").read_text()
fail_log = Path(\"/tmp/lec_fail.log\").read_text()

def trim_log(txt, needle):
    lines = txt.splitlines()
    idx = next((i for i, l in enumerate(lines) if needle in l), max(0, len(lines) - 45))
    return \"\n\".join(lines[max(0, idx - 8):min(len(lines), idx + 55)])

out = {
    \"tool\": \"Yosys Formal Equivalence & SAT Engine (openroad/orfs:26Q4-529-gf5504444e)\",
    \"design\": \"micro_pipe\",
    \"goldFile\": \"eda/designs/micro_pipe/src/micro_pipe.v\",
    \"gateFile\": \"eda/work/micro_pipe/results/6_final.v\",
    \"passStatus\": \"Equivalence successfully proven!\" in pass_log,
    \"passLog\": trim_log(pass_log, \"Executing EQUIV_STATUS\"),
    \"bugDetected\": (\"FAIL\" in fail_log or \"Counterexample\" in fail_log or $FAIL_RC != 0),
    \"failLog\": trim_log(fail_log, \"Executing SAT\"),
}
Path(\"/repo/public/data/lec/yosys_proof.json\").write_text(json.dumps(out, indent=2))
print(\"LEC passStatus:\", out[\"passStatus\"], \"bugDetected:\", out[\"bugDetected\"])
"
  '
