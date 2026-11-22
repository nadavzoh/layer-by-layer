// Exhaustive simulation of the logic between the two register stages of micro_pipe.
// For every value of the stage-1 registers (op_r, a_r, b_r) it prints what the
// combinational logic computes, then clocks once more and prints what stage 2 captured.
`timescale 1ns/1ps
module tb;
  reg        clk = 0, rst_n = 0, valid_in = 0, op = 0;
  reg  [3:0] a = 0, b = 0;
  wire       valid_out, carry_out;
  wire [3:0] result;
  integer    i;

  micro_pipe dut (.clk(clk), .rst_n(rst_n), .valid_in(valid_in), .op(op), .a(a), .b(b),
                  .valid_out(valid_out), .carry_out(carry_out), .result(result));

  initial begin
    #1 rst_n = 1;
    $display("RESET %0d %0d %0d %0d %0d %0d %0d", dut.valid_r, dut.op_r, dut.a_r, dut.b_r, valid_out, carry_out, result);
    for (i = 0; i < 512; i = i + 1) begin
      {op, a, b} = i[8:0];
      valid_in = 1;
      #1 clk = 1; #1;
      $display("LOGIC %0d %0d %0d %0d %0d %0d %0d", dut.op_r, dut.a_r, dut.b_r, dut.sum_ext, dut.mix_val, dut.next_res, dut.next_cry);
      clk = 0;
      #1 clk = 1; #1;
      $display("STAGE2 %0d %0d %0d", result, carry_out, valid_out);
      clk = 0;
    end
    $finish;
  end
endmodule
